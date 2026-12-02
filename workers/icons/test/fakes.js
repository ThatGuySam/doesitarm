import { createHash } from 'node:crypto'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { sourceKey, SIZES, variantKey } from '../src/schema.js'
import { CATALOG_URL } from '../src/sources.js'

const commit = 'c'.repeat(40)
const api = 'https://api.github.com/repos/alielsokary/CaskFlow'
const releasedAt = '2026-11-28T22:00:00.000Z'
const tag = 'caskflow-v1'
const identitiesUrl = `https://github.com/alielsokary/CaskFlow/releases/download/${tag}/app_identities.json`
const raw = `https://raw.githubusercontent.com/alielsokary/CaskFlow/${commit}`
const installerSha256 = 'a'.repeat(64)
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex')
export const sha256 = (bytes) => hash('sha256', bytes)

function chunk(type, bytes) {
  const contents = Buffer.concat([Buffer.from(type), bytes])
  const result = Buffer.alloc(contents.length + 8)
  result.writeUInt32BE(bytes.length)
  contents.copy(result, 4)
  result.writeUInt32BE(crc32(contents), result.length - 4)
  return result
}

export function png(id, width = 1, height = 1) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const row = Buffer.alloc(1 + width * 4)
  row.writeUInt32BE(id, 1)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export function fakeWebp(bytes, size) {
  return `fake-webp/${size}/${sha256(bytes)}`
}

export class FakeBucket {
  objects = new Map()
  reads = []
  writes = []
  listings = []
  version = 0
  beforePut = () => {}

  head(key) {
    const entry = this.objects.get(key)
    return entry ? { key, etag: entry.etag } : null
  }

  get(key) {
    this.reads.push(key)
    const entry = this.objects.get(key)
    if (!entry) return null
    const response = new Response(entry.bytes)
    return {
      key, etag: entry.etag, body: response.body,
      json: () => response.json(),
      arrayBuffer: () => response.arrayBuffer(),
    }
  }

  async put(key, body, options) {
    const bytes = Buffer.from(await new Response(body).arrayBuffer())
    this.beforePut(key)
    const entry = this.objects.get(key)
    const conditional = options?.onlyIf
    if (conditional?.etagMatches && conditional.etagMatches !== entry?.etag) return null
    if (conditional?.etagDoesNotMatch === '*' && entry) return null
    const etag = String(++this.version)
    this.objects.set(key, { bytes, etag })
    this.writes.push(key)
    return { key, etag }
  }

  list({ prefix, cursor }) {
    const keys = [...this.objects.keys()].filter((key) => key.startsWith(prefix)).sort()
    const start = Number(cursor ?? 0)
    const end = start + 1000
    this.listings.push(cursor)
    return {
      objects: keys.slice(start, end).map((key) => ({ key })),
      truncated: keys.length > end,
      cursor: String(end),
    }
  }

  json(key) {
    return JSON.parse(this.objects.get(key).bytes)
  }
}

export function fakeImages() {
  const calls = []
  const control = { failSize: null }
  return {
    calls,
    control,
    input(stream) {
      return {
        transform({ width, height, fit }) {
          if (width !== height || fit !== 'cover') throw new Error('unexpected resize')
          return {
            async output({ format }) {
              if (format !== 'image/webp') throw new Error('unexpected format')
              const bytes = Buffer.from(await new Response(stream).arrayBuffer())
              calls.push({ size: width, sha256: sha256(bytes) })
              if (control.failSize === width) throw new Error('simulated Images interruption')
              if (bytes.toString('ascii', 37, 41) !== 'IDAT') throw new Error('invalid PNG')
              const pixels = inflateSync(bytes.subarray(41, 41 + bytes.readUInt32BE(33)))
              if (pixels.length !== (1 + bytes.readUInt32BE(16) * 4) * bytes.readUInt32BE(20)) {
                throw new Error('invalid PNG rows')
              }
              return { response: () => new Response(fakeWebp(bytes, width), {
                headers: { 'Content-Type': format },
              }) }
            },
          }
        },
      }
    },
  }
}

function missingApp(index) {
  return { slug: `catalog-${index}`, name: `Catalog ${index}`, bundleIds: [] }
}

function identity(apps = []) {
  return {
    caskVersion: '1.0',
    sourceURL: 'https://vendor.example/installer.dmg',
    artifactSHA256: installerSha256,
    apps,
  }
}

export function fixture() {
  const catalog = Array.from({ length: 2600 }, (_, index) => missingApp(index))
  const casks = Object.fromEntries(Array.from({ length: 3000 }, (_, index) =>
    [`unmatched-${index}`, identity()],
  ))
  const hashes = Object.fromEntries(Array.from({ length: 3400 }, (_, index) =>
    [`unmatched-${index}`, 'a'.repeat(40)],
  ))
  const report = Object.fromEntries(Array.from({ length: 250 }, (_, index) =>
    [`unmatched-${index}`, { status: 'curated', reason: 'seed' }],
  ))
  const images = new Map()
  const requests = []
  const overrides = new Map()

  const inputs = new Map([
    [CATALOG_URL, () => catalog],
    [`${api}/releases/latest`, () => ({
      tag_name: tag, published_at: releasedAt,
      assets: [{ name: 'app_identities.json', browser_download_url: identitiesUrl }],
    })],
    [`${api}/commits/icons`, () => ({ sha: commit })],
    [identitiesUrl, () => ({ casks })],
    [`${raw}/icons.json`, () => ({ version: 1, hashes })],
    [`${raw}/icon_report.json`, () => report],
  ])

  function add(slug, bytes, name = slug) {
    const bundle = `com.example.${slug}`
    if (!catalog.some((app) => app.slug === slug)) catalog.push({ slug, name, bundleIds: [bundle] })
    casks[slug] = identity([{ bundleName: `${name}.app`, bundleIdentifier: bundle }])
    const url = `${raw}/${encodeURIComponent(slug)}.png`
    hashes[slug] = hash('sha1', Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]))
    images.set(url, bytes)
    return url
  }

  async function fetcher(url) {
    requests.push(url)
    if (overrides.has(url)) return overrides.get(url)()
    if (inputs.has(url)) return Response.json(inputs.get(url)())
    if (images.has(url)) return new Response(images.get(url))
    return new Response('unknown fake URL', { status: 404 })
  }

  async function legacy(bucket, entries) {
    const apps = catalog.map(({ slug, name, bundleIds }) => {
      const bytes = entries.get(slug)
      const imageSha256 = bytes ? sha256(bytes) : null
      return {
        slug, name, matchedBundleId: bytes ? bundleIds[0] : null,
        status: bytes ? 'approved' : 'missing',
        reason: bytes ? 'clean_match' : 'no_bundle_id',
        provenance: bytes ? {
          caskFlowToken: slug,
          iconUrl: `https://raw.githubusercontent.com/alielsokary/CaskFlow/icons/${slug}.png`,
          caskVersion: '1.0', installerUrl: casks[slug].sourceURL, installerSha256,
          retrievalTime: releasedAt, caskFlowReportStatus: null, caskFlowReportReason: null,
        } : null,
        imageSha256,
        size: bytes ? { width: 1, height: 1, bytes: bytes.length } : null,
        variantKeys: bytes ? Object.fromEntries(SIZES.map((size) => [size, variantKey(imageSha256, size)])) : null,
        rightsNote: 'No artwork license is held; app artwork and trademarks remain the property of their respective owners.',
      }
    })
    for (const bytes of entries.values()) {
      const sha = sha256(bytes)
      await bucket.put(sourceKey(sha), bytes)
      for (const size of SIZES) await bucket.put(variantKey(sha, size), fakeWebp(bytes, size))
    }
    const manifest = { generatedAt: releasedAt, catalogAppCount: apps.length, apps }
    await bucket.put('manifest/latest.json', JSON.stringify(manifest))
    bucket.writes.length = 0
    return manifest
  }

  return { add, fetcher, legacy, requests, overrides, catalog, casks, hashes, report, raw }
}
