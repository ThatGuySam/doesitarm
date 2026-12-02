import { hasIcon, SIZES, STATUSES, variantKey } from './schema.js'
import { CATALOG_URL } from './sources.js'

const RIGHTS_NOTE =
  'No artwork license is held; app artwork and trademarks remain the property of their respective owners.'
const APPROVAL_MEANING =
  'Approved means one clean automatic exact-bundle-ID icon match after collapsing identical images; it has not been reviewed by a person.'

export function buildManifest(at, plans, candidates, assets, input, inputCounts, oldApps) {
  const apps = plans.map((plan) => {
    let imageSha256 = null
    let provenance = null
    let size = null
    let variantKeys = null
    if (hasIcon(plan)) {
      const candidate = candidates.get(plan.selectedToken)
      const asset = assets[candidate.gitBlobSha1]
      if (!asset?.ready) throw new Error(`Missing ready asset for ${plan.slug}`)
      imageSha256 = asset.sha256
      const old = oldApps.get(plan.slug)
      const sameSource = old?.imageSha256 === imageSha256 &&
        old.provenance.caskFlowToken === plan.selectedToken
      provenance = {
        ...candidate.provenance,
        iconUrl: sameSource ? old.provenance.iconUrl : candidate.provenance.iconUrl,
        retrievalTime: sameSource ? old.provenance.retrievalTime : asset.retrievedAt,
      }
      size = { width: asset.width, height: asset.width, bytes: asset.bytes }
      variantKeys = Object.fromEntries(SIZES.map((px) => [px, variantKey(imageSha256, px)]))
    }
    return {
      slug: plan.slug, name: plan.name, matchedBundleId: plan.matchedBundleId,
      status: plan.status, reason: plan.reason, provenance, imageSha256, size, variantKeys,
      rightsNote: RIGHTS_NOTE,
    }
  })

  return {
    generatedAt: at,
    catalogAppCount: apps.length,
    approvalMeaning: APPROVAL_MEANING,
    source: {
      collectedAt: at,
      appListUrl: CATALOG_URL,
      caskFlowReleaseTag: input.release.tagName,
      caskFlowReleasePublishedAt: input.release.publishedAt,
      caskFlowIdentitiesUrl: input.release.identitiesUrl,
      caskFlowIconsBranchSha: input.commit,
      caskFlowIconsManifestUrl: `${input.raw}/icons.json`,
      caskFlowIconReportUrl: `${input.raw}/icon_report.json`,
      inputCounts,
    },
    apps,
  }
}

export function manifestChanged(manifest, oldApps) {
  return manifest.apps.length !== oldApps.size || manifest.apps.some((app) => {
    const old = oldApps.get(app.slug)
    if (!old) return true
    return Object.keys(app).some((key) => {
      const before = old[key]
      const after = app[key]
      if (before === null || after === null || typeof after !== 'object') return before !== after
      return !before || Object.keys(after).some((field) => before[field] !== after[field])
    })
  })
}

export function publicManifest(manifest, lastRun, source) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]))
  const apps = []
  for (const app of manifest.apps) {
    counts[app.status]++
    if (hasIcon(app)) {
      apps.push({ slug: app.slug, name: app.name, status: app.status, sha256: app.imageSha256, source })
    }
  }
  apps.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.slug.localeCompare(b.slug, 'en'))
  return {
    generatedAt: manifest.generatedAt,
    lastRun: lastRun ?? { at: manifest.generatedAt, status: 'ok', added: 0, changed: 0, notes: [] },
    counts,
    apps,
  }
}
