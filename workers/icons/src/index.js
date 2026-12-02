import { publicManifest } from './manifest.js'
import { parseLastRun, parseManifest, variantKey } from './schema.js'
import { homebrewCask } from './sources.js'
import { LAST_RUN, LATEST, readJson } from './storage.js'

const IMAGE_PATH = /^\/icon\/([0-9a-f]{64})\/(32|64|128)\.webp$/
const notFound = () => new Response('Not found', { status: 404 })

export async function serve(request, { BUCKET }) {
  if (request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET' } })
  }
  const path = new URL(request.url).pathname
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
  const match = IMAGE_PATH.exec(path)
  if (!match) return notFound()
  const object = await BUCKET.get(variantKey(match[1], Number(match[2])))
  if (!object) return notFound()
  return new Response(object.body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=86400, immutable',
    },
  })
}
