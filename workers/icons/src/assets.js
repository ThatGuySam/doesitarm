import { hasIcon, SIZES, sourceKey, variantKey } from './schema.js'
import { createOnly } from './storage.js'

const BOOTSTRAP_CONCURRENCY = 5
const BOOTSTRAP_CHECKPOINT = 100
const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]

async function digest(algorithm, bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest(algorithm, bytes))
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function gitBlobSha1(bytes) {
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`)
  const blob = new Uint8Array(header.length + bytes.length)
  blob.set(header)
  blob.set(bytes, header.length)
  return digest('SHA-1', blob)
}

function squarePngWidth(bytes) {
  if (bytes.length < 33 || !PNG_HEADER.every((byte, offset) => byte === bytes[offset])) {
    throw new Error('Invalid PNG signature or IHDR')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  if (width !== height || width < 1 || width > 4096) {
    throw new Error(`Expected a square PNG up to 4096 px, got ${width}x${height}`)
  }
  return width
}

async function webp(images, bytes, size, token) {
  try {
    const stream = new Blob([bytes]).stream()
    const output = await images.input(stream)
      .transform({ width: size, height: size, fit: 'cover' })
      .output({ format: 'image/webp', quality: 90 })
    const response = output.response()
    if (!response.ok || response.headers.get('Content-Type') !== 'image/webp') {
      throw new Error(`Unexpected output (HTTP ${response.status})`)
    }
    const result = await response.arrayBuffer()
    if (result.byteLength === 0) throw new Error('Empty WebP output')
    return result
  } catch (error) {
    throw new Error(`Cloudflare Images could not decode the PNG or generate the ${size} px WebP for ${token}: ${error.message}`, { cause: error })
  }
}

async function listVariants(bucket) {
  const keys = new Set()
  let cursor
  do {
    const page = await bucket.list({ prefix: 'icons/', cursor })
    for (const object of page.objects) keys.add(object.key)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return keys
}

async function adoptSource(bucket, app, variants) {
  const sha256 = app.imageSha256
  const source = await bucket.get(sourceKey(sha256))
  if (!source) return null
  const bytes = new Uint8Array(await source.arrayBuffer())
  if (await digest('SHA-256', bytes) !== sha256) {
    throw new Error(`Stored PNG does not match its SHA-256 for ${app.slug}`)
  }
  const asset = {
    sha256,
    width: squarePngWidth(bytes),
    bytes: bytes.length,
    retrievedAt: app.provenance.retrievalTime,
    ready: SIZES.every((size) => variants.has(variantKey(sha256, size))),
  }
  return [await gitBlobSha1(bytes), asset]
}

export async function bootstrap(bucket, ledger, manifest, checkpoint) {
  if (ledger.bootstrapComplete) return

  const known = new Set(Object.values(ledger.byGitHash).map((asset) => asset.sha256))
  const remaining = new Map()
  for (const app of manifest?.apps ?? []) {
    if (hasIcon(app) && !known.has(app.imageSha256)) remaining.set(app.imageSha256, app)
  }
  const apps = [...remaining.values()]
  if (apps.length) {
    const variants = await listVariants(bucket)
    for (let offset = 0; offset < apps.length; offset += BOOTSTRAP_CONCURRENCY) {
      const batch = apps.slice(offset, offset + BOOTSTRAP_CONCURRENCY)
      const adopted = await Promise.all(batch.map((app) => adoptSource(bucket, app, variants)))
      for (const entry of adopted) {
        if (entry) ledger.byGitHash[entry[0]] = entry[1]
      }
      if ((offset + BOOTSTRAP_CONCURRENCY) % BOOTSTRAP_CHECKPOINT === 0) await checkpoint()
    }
  }

  ledger.bootstrapComplete = true
  await checkpoint()
}

export async function prepareAsset(env, candidate, download, assets, blockedHashes, at, checkpoint) {
  const { BUCKET: bucket, IMAGES: images } = env
  const { gitBlobSha1: hash, provenance: { caskFlowToken: token } } = candidate
  const prior = assets[hash]
  try {
    const source = prior ? await bucket.get(sourceKey(prior.sha256)) : null
    const bytes = source ? new Uint8Array(await source.arrayBuffer()) : await download()
    if (await gitBlobSha1(bytes) !== hash) throw new Error('CaskFlow Git blob SHA-1 mismatch')
    const sha256 = await digest('SHA-256', bytes)
    const asset = {
      sha256,
      width: squarePngWidth(bytes),
      bytes: bytes.length,
      retrievedAt: prior?.retrievedAt ?? at,
      ready: false,
    }

    if (blockedHashes.has(sha256)) {
      assets[hash] = asset
      await checkpoint()
      return
    }

    const present = await Promise.all(SIZES.map((size) => bucket.head(variantKey(sha256, size))))
    const missing = SIZES.filter((_, index) => !present[index])
    const first = missing[0]
    // A successful transform decodes new PNGs before any source write.
    const firstWebp = first === undefined ? null : await webp(images, bytes, first, token)
    assets[hash] = asset
    await checkpoint()
    if (!source) {
      await bucket.put(sourceKey(sha256), bytes, {
        onlyIf: createOnly, httpMetadata: { contentType: 'image/png' },
      })
    }
    for (const size of missing) {
      const body = size === first ? firstWebp : await webp(images, bytes, size, token)
      await bucket.put(variantKey(sha256, size), body, {
        onlyIf: createOnly, httpMetadata: { contentType: 'image/webp' },
      })
    }
    asset.ready = true
    await checkpoint()
  } catch (error) {
    throw new Error(`Could not prepare CaskFlow icon ${token}: ${error.message}`, { cause: error })
  }
}
