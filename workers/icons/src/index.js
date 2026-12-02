import blocklistJson from './blocklist.json' with { type: 'json' }
import { publicManifest } from './manifest.js'
import { parseBlocklist, parseLastRun, parseManifest, variantKey } from './schema.js'
import { homebrewCask } from './sources.js'
import { LAST_RUN, LATEST, readJson } from './storage.js'

const IMAGE_PATH = /^\/icon\/([0-9a-f]{64})\/(32|64|128)\.webp$/
const APPROVED_IMAGE_PATH = /^\/approved-icon\/([0-9a-f]{64})\/(32|64|128)\.webp$/
const APPROVED_MANIFEST_PATH = '/approved-manifest.json'
const { slugs, imageSha256 } = parseBlocklist(blocklistJson)
const blockedSlugs = new Set(slugs)
const blockedHashes = new Set(imageSha256)
const approvedCache = new WeakMap()
const approvedTtl = 2 * 60 * 1000
const notFound = () => new Response('Not found', { status: 404 })

async function loadApproved(bucket) {
  const { value } = await readJson(bucket, LATEST, parseManifest)
  if (!value) return null
  const apps = value.apps.filter((app) => app.status === 'approved' &&
    !blockedSlugs.has(app.slug) && !blockedHashes.has(app.imageSha256))
    .map((app) => ({ slug: app.slug, sha256: app.imageSha256 }))
  return { apps, hashes: new Set(apps.map((app) => app.sha256)) }
}

async function getApproved(bucket) {
  const cached = approvedCache.get(bucket)
  if (cached?.expires > Date.now()) return cached.result

  const entry = { expires: Date.now() + approvedTtl, result: loadApproved(bucket) }
  approvedCache.set(bucket, entry)
  try {
    return await entry.result
  } catch (error) {
    if (approvedCache.get(bucket) === entry) approvedCache.delete(bucket)
    throw error
  }
}

export async function serve(request, { BUCKET }) {
  const path = new URL(request.url).pathname
  const approvedImage = APPROVED_IMAGE_PATH.exec(path)
  const head = request.method === 'HEAD'
  if (request.method !== 'GET' && !(head && approvedImage)) {
    const allow = approvedImage ? 'GET, HEAD' : 'GET'
    return new Response('Method not allowed', { status: 405, headers: { Allow: allow } })
  }
  if (approvedImage || path === APPROVED_MANIFEST_PATH) {
    const approved = await getApproved(BUCKET)
    if (!approved) return notFound()
    if (path === APPROVED_MANIFEST_PATH) {
      return Response.json({ apps: approved.apps }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    if (!approved.hashes.has(approvedImage[1])) return notFound()
  }
  if (path === '/manifest.json') {
    const [manifest, run] = await Promise.all([
      readJson(BUCKET, LATEST, parseManifest),
      readJson(BUCKET, LAST_RUN, parseLastRun),
    ])
    if (!manifest.value) return notFound()
    return Response.json(publicManifest(manifest.value, run.value, homebrewCask.id), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  }
  const match = approvedImage || IMAGE_PATH.exec(path)
  if (!match) return notFound()
  const key = variantKey(match[1], Number(match[2]))
  const object = head ? await BUCKET.head(key) : await BUCKET.get(key)
  if (!object) return notFound()
  return new Response(head ? null : object.body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=86400, immutable',
    },
  })
}
