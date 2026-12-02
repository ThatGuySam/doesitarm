import blocklistJson from './blocklist.json' with { type: 'json' }
import { bootstrap, prepareAsset } from './assets.js'
import { buildManifest, manifestChanged } from './manifest.js'
import { applyImageBlocklist } from './matching.js'
import { hasIcon, parseBlocklist, parseLastRun, parseLedger, parseManifest } from './schema.js'
import { homebrewCask, loadCatalog } from './sources.js'
import { LAST_RUN, LATEST, LEDGER, putJson, readJson } from './storage.js'

const MAX_ICONS = 100
// The seed corpus used 3,160 apps, 4,204 identities, 4,647 icons and 448 report entries.
const MIN_INPUTS = { catalog: 2400, identities: 3000, icons: 3400, report: 250 }

function validateInputCounts(catalog, input, previous) {
  const counts = {
    catalog: catalog.length,
    identities: Object.keys(input.identities).length,
    icons: Object.keys(input.hashes).length,
    report: Object.keys(input.report).length,
  }
  const prior = previous?.source?.inputCounts ?? { catalog: previous?.catalogAppCount ?? 0 }
  for (const [key, count] of Object.entries(counts)) {
    const minimum = Math.max(MIN_INPUTS[key], Math.ceil((prior[key] ?? 0) * 0.8))
    if (count < minimum) throw new Error(`Unexpectedly small ${key} input: ${count}, expected at least ${minimum}`)
  }
  return counts
}

function checkApprovalLoss(oldApps, plans) {
  const approved = new Set(plans.filter((plan) => plan.status === 'approved').map((plan) => plan.slug))
  let previous = 0
  let lost = 0
  for (const app of oldApps.values()) {
    if (app.status !== 'approved') continue
    previous++
    if (!approved.has(app.slug)) lost++
  }
  if (lost * 20 > previous) {
    throw new Error(`Approval loss exceeds 5%: ${lost} of ${previous} previously approved apps would lose approval`)
  }
}

function countChanges(apps, oldApps) {
  let added = 0
  let changed = 0
  for (const app of apps) {
    if (!hasIcon(app)) continue
    const oldSha = oldApps.get(app.slug)?.imageSha256
    if (!oldSha) added++
    else if (oldSha !== app.imageSha256) changed++
  }
  return { added, changed }
}

async function recordRun(bucket, run) {
  const previous = await readJson(bucket, LAST_RUN, parseLastRun)
  if (previous.value && Date.parse(previous.value.at) > Date.parse(run.at)) {
    throw new Error('A newer icon sync has already recorded its result')
  }
  await putJson(bucket, LAST_RUN, run, previous.etag)
}

export async function sync(env, { fetcher = fetch, now = new Date() } = {}) {
  const bucket = env.BUCKET
  const at = now.toISOString()
  const run = { at, status: 'ok', added: 0, changed: 0, notes: [] }

  try {
    const blocklist = parseBlocklist(blocklistJson)
    const [catalog, input, previous, storedLedger] = await Promise.all([
      loadCatalog(fetcher),
      homebrewCask.load(fetcher),
      readJson(bucket, LATEST, parseManifest),
      readJson(bucket, LEDGER, parseLedger),
    ])
    const inputCounts = validateInputCounts(catalog, input, previous.value)
    const oldApps = new Map((previous.value?.apps ?? []).map((app) => [app.slug, app]))
    const plans = homebrewCask.plan(catalog, input, blocklist)
    checkApprovalLoss(oldApps, plans)

    const ledger = storedLedger.value ?? { version: 1, bootstrapComplete: false, byGitHash: {} }
    let ledgerEtag = storedLedger.etag
    const checkpoint = async () => {
      ledgerEtag = await putJson(bucket, LEDGER, ledger, ledgerEtag)
    }
    await bootstrap(bucket, ledger, previous.value, checkpoint)

    const tokens = [...new Set(plans.filter(hasIcon).map((plan) => plan.selectedToken))].sort()
    const candidates = new Map(tokens.map((token) => [token, homebrewCask.candidate(input, token)]))
    const blockedHashes = new Set(blocklist.imageSha256)
    const assets = ledger.byGitHash
    const currentPlans = () => {
      const byToken = Object.fromEntries([...candidates].map(([token, candidate]) =>
        [token, assets[candidate.gitBlobSha1]],
      ))
      return applyImageBlocklist(plans, byToken, blocklist)
    }
    checkApprovalLoss(oldApps, currentPlans())

    const needed = new Map()
    for (const candidate of candidates.values()) {
      const hash = candidate.gitBlobSha1
      const asset = assets[hash]
      if (!asset?.ready && !blockedHashes.has(asset?.sha256) && !needed.has(hash)) {
        needed.set(hash, candidate)
      }
    }
    for (const candidate of [...needed.values()].slice(0, MAX_ICONS)) {
      await prepareAsset(env, candidate, () => homebrewCask.download(fetcher, candidate), assets,
        blockedHashes, at, checkpoint)
    }

    const finalPlans = currentPlans()
    checkApprovalLoss(oldApps, finalPlans)
    if (needed.size > MAX_ICONS) {
      run.status = 'partial'
      run.notes.push(`Prepared ${MAX_ICONS} icons. ${needed.size - MAX_ICONS} remain; kept the previous manifest.`)
      await recordRun(bucket, run)
      return run
    }

    const manifest = buildManifest(at, finalPlans, candidates, assets, input, inputCounts, oldApps)
    if (manifestChanged(manifest, oldApps)) {
      Object.assign(run, countChanges(manifest.apps, oldApps))
      // The archive is immutable. The ETag guard keeps a stale run from replacing the live manifest.
      await putJson(bucket, `manifest/${at}.json`, manifest, null)
      await recordRun(bucket, run)
      await putJson(bucket, LATEST, manifest, previous.etag)
    } else {
      await recordRun(bucket, run)
    }
    return run
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    const aborted = { at, status: 'aborted', added: 0, changed: 0, notes: [reason] }
    await recordRun(bucket, aborted)
    return aborted
  }
}
