import { describe, expect, it, vi } from 'vitest'
import worker from '../src/worker.js'
import { sync } from '../src/sync.js'
import { CATALOG_URL } from '../src/sources.js'
import { LAST_RUN, LATEST, LEDGER } from '../src/storage.js'
import { FakeBucket, fakeImages, fixture, png, sha256 } from './fakes.js'
import { sourceKey, variantKey } from '../src/schema.js'

function setup() {
  const upstream = fixture()
  const BUCKET = new FakeBucket()
  const IMAGES = fakeImages()
  const env = { BUCKET, IMAGES }
  const run = (day = 2) => sync(env, {
    fetcher: upstream.fetcher, now: new Date(Date.UTC(2026, 11, day, 22, 41)),
  })
  const downloads = () => upstream.requests.filter((url) => url.endsWith('.png'))
  return { ...upstream, BUCKET, IMAGES, env, run, downloads }
}

describe('icon sync', () => {
  it('adopts all 780 existing sources in one run without downloads, resize work or manifest churn', async () => {
    const f = setup()
    const entries = new Map()
    for (let index = 0; index < 780; index++) {
      const slug = `app-${index}`
      const bytes = png(index)
      f.add(slug, bytes)
      entries.set(slug, bytes)
    }
    const legacy = await f.legacy(f.BUCKET, entries)
    expect(await f.run()).toMatchObject({ status: 'ok', added: 0, changed: 0 })
    expect(f.downloads()).toEqual([])
    expect(f.IMAGES.calls).toEqual([])
    expect(f.BUCKET.reads.filter((key) => key.startsWith('sources/'))).toHaveLength(780)
    expect(f.BUCKET.listings).toHaveLength(3)
    expect(f.BUCKET.writes.filter((key) => key === LEDGER)).toHaveLength(8)
    expect(f.BUCKET.json(LEDGER).bootstrapComplete).toBe(true)
    expect(Object.keys(f.BUCKET.json(LEDGER).byGitHash)).toHaveLength(780)
    expect(f.BUCKET.json(LATEST)).toEqual(legacy)
    f.BUCKET.reads.length = 0
    f.BUCKET.writes.length = 0
    expect(await f.run(3)).toMatchObject({ status: 'ok', added: 0, changed: 0 })
    expect(f.BUCKET.reads.some((key) => key.startsWith('sources/'))).toBe(false)
    expect(f.BUCKET.writes).toEqual([LAST_RUN])
  })

  it('downloads only new and changed images, then publishes the legacy format with latest written last', async () => {
    const f = setup()
    const old = png(1)
    const stable = png(2)
    f.add('change', old)
    f.add('stable', stable)
    await f.legacy(f.BUCKET, new Map([['change', old], ['stable', stable]]))
    const changed = png(3)
    const added = png(4)
    const newUrl = f.add('new', added)
    const changedUrl = f.add('change', changed)
    expect(await f.run()).toMatchObject({ status: 'ok', added: 1, changed: 1 })
    expect(f.downloads()).toEqual([changedUrl, newUrl])
    expect(f.BUCKET.writes.at(-1)).toBe(LATEST)
    const manifest = f.BUCKET.json(LATEST)
    expect(f.BUCKET.json(`manifest/${manifest.generatedAt}.json`)).toEqual(manifest)
    expect(manifest.apps.find((app) => app.slug === 'change')).toMatchObject({
      imageSha256: sha256(changed), status: 'approved', provenance: { iconUrl: changedUrl },
      variantKeys: { 32: variantKey(sha256(changed), 32) },
    })
    expect(await f.BUCKET.get(sourceKey(sha256(old))).arrayBuffer()).toEqual(old.buffer.slice(
      old.byteOffset, old.byteOffset + old.byteLength,
    ))
    expect(f.BUCKET.head(variantKey(sha256(old), 32))).toBeTruthy()
    f.BUCKET.writes.length = 0
    const requestCount = f.downloads().length
    expect(await f.run(3)).toMatchObject({ status: 'ok', added: 0, changed: 0 })
    expect(f.downloads()).toHaveLength(requestCount)
    expect(f.BUCKET.writes).toEqual([LAST_RUN])
  })

  it('reuses an adopted image for a new cask and repairs missing variants from R2', async () => {
    const f = setup()
    const bytes = png(3)
    f.add('old', bytes)
    await f.legacy(f.BUCKET, new Map([['old', bytes]]))
    f.add('new', bytes)
    f.BUCKET.objects.delete(variantKey(sha256(bytes), 64))
    expect(await f.run()).toMatchObject({ status: 'ok', added: 1, changed: 0 })
    expect(f.downloads()).toEqual([])
    expect(f.IMAGES.calls.map(({ size }) => size)).toEqual([64])
  })

  it('resumes from the stored source and skips variants written before an Images failure', async () => {
    const f = setup()
    const old = png(1)
    f.add('old', old)
    await f.legacy(f.BUCKET, new Map([['old', old]]))
    const bytes = png(2)
    f.add('new', bytes)
    f.IMAGES.control.failSize = 64
    const aborted = await f.run()
    expect(aborted.status).toBe('aborted')
    expect(aborted.notes[0]).toContain('Cloudflare Images could not decode the PNG or generate the 64 px WebP for new')
    expect(f.BUCKET.json(LAST_RUN)).toEqual(aborted)
    expect(f.BUCKET.writes).not.toContain(LATEST)
    expect(f.BUCKET.head(sourceKey(sha256(bytes)))).toBeTruthy()
    expect(f.BUCKET.head(variantKey(sha256(bytes), 32))).toBeTruthy()
    f.IMAGES.control.failSize = null
    f.IMAGES.calls.length = 0
    expect(await f.run(3)).toMatchObject({ status: 'ok', added: 1 })
    expect(f.downloads()).toHaveLength(1)
    expect(f.IMAGES.calls.map(({ size }) => size)).toEqual([64, 128])
    expect(f.BUCKET.writes.at(-1)).toBe(LATEST)
  })

  it('holds the previous manifest at the 100-icon cap and finishes from checkpoints next run', async () => {
    const f = setup()
    await f.legacy(f.BUCKET, new Map())
    for (let index = 0; index < 101; index++) f.add(`new-${index}`, png(index))
    expect(await f.run()).toMatchObject({ status: 'partial', added: 0, changed: 0 })
    expect(f.downloads()).toHaveLength(100)
    expect(f.BUCKET.writes).not.toContain(LATEST)
    expect(await f.run(3)).toMatchObject({ status: 'ok', added: 101, changed: 0 })
    expect(f.downloads()).toHaveLength(101)
    expect(f.IMAGES.calls).toHaveLength(101 * 3)
  })

  it('fails a stale conditional manifest write without overwriting the winner', async () => {
    const f = setup()
    const before = await f.legacy(f.BUCKET, new Map())
    f.add('new', png(1))
    f.BUCKET.beforePut = (key) => {
      if (key === LATEST) {
        f.BUCKET.objects.set(key, { bytes: Buffer.from(JSON.stringify(before)), etag: 'winner' })
      }
    }
    expect(await f.run()).toMatchObject({ status: 'aborted', notes: [expect.stringContaining('Concurrent write')] })
    expect(f.BUCKET.head(LATEST).etag).toBe('winner')
  })

  it('runs through the scheduled entry point with fake bindings', async () => {
    const f = setup()
    const globalFetch = vi.spyOn(globalThis, 'fetch').mockImplementation(f.fetcher)
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    try {
      f.add('new', png(1))
      await worker.scheduled({ cron: '41 22 * * *' }, f.env)
      expect(f.BUCKET.json(LAST_RUN).status).toBe('ok')
      expect(f.BUCKET.writes.at(-1)).toBe(LATEST)
      expect(log).toHaveBeenCalledWith(expect.stringContaining('icons-sync'))
    } finally {
      globalFetch.mockRestore()
      log.mockRestore()
    }
  })
})

describe('safety brakes', () => {
  it('aborts even when new approvals would offset the loss of a previous approval', async () => {
    const f = setup()
    const bytes = png(1)
    f.add('old', bytes)
    await f.legacy(f.BUCKET, new Map([['old', bytes]]))
    f.report.old = { status: 'review', reason: 'new flag' }
    f.add('replacement', png(2))
    const result = await f.run()
    expect(result).toMatchObject({ status: 'aborted', notes: [expect.stringContaining('1 of 1')] })
    expect(f.BUCKET.json(LAST_RUN)).toEqual(result)
    expect(f.BUCKET.writes).toEqual([LAST_RUN])
    expect(f.downloads()).toEqual([])
  })

  it('allows exactly 5% approval loss', async () => {
    const f = setup()
    const entries = new Map()
    for (let index = 0; index < 20; index++) {
      const bytes = png(index)
      f.add(`app-${index}`, bytes)
      entries.set(`app-${index}`, bytes)
    }
    await f.legacy(f.BUCKET, entries)
    f.report['app-0'] = { status: 'review', reason: 'needs review' }
    expect(await f.run()).toMatchObject({ status: 'ok' })
    expect(f.BUCKET.json(LATEST).apps.find((app) => app.slug === 'app-0').status).toBe('review')
  })

  it.each([
    ['invalid catalog', () => Response.json([{ slug: 'bad' }]), 'Invalid Does It ARM app list'],
    ['short catalog', () => Response.json([]), 'Unexpectedly small catalog input'],
    ['request error', () => new Response(null, { status: 503 }), 'HTTP 503'],
  ])('records a failed input (%s) without publishing', async (_, response, message) => {
    const f = setup()
    await f.legacy(f.BUCKET, new Map())
    f.overrides.set(CATALOG_URL, response)
    expect(await f.run()).toMatchObject({ status: 'aborted', notes: [expect.stringContaining(message)] })
    expect(f.BUCKET.writes).toEqual([LAST_RUN])
  })

  it('rejects a truncated report before downloading any PNG', async () => {
    const f = setup()
    f.overrides.set(`${f.raw}/icon_report.json`, () => Response.json({}))
    expect(await f.run()).toMatchObject({
      status: 'aborted', notes: [expect.stringContaining('Unexpectedly small report input')],
    })
    expect(f.BUCKET.writes).toEqual([LAST_RUN])
  })

  it.each([
    ['wrong hash', png(1), png(2), 'SHA-1 mismatch'],
    ['not PNG', Buffer.from('garbage'), null, 'Invalid PNG signature'],
    ['non-square PNG', png(1, 2, 1), null, 'Expected a square PNG'],
    ['invalid PNG pixels', png(1).subarray(0, 33), null, 'Cloudflare Images could not decode'],
  ])('aborts without writing any source or manifest for %s', async (_, registered, wire, message) => {
    const f = setup()
    const url = f.add('new', registered)
    if (wire) f.overrides.set(url, () => new Response(wire))
    expect(await f.run()).toMatchObject({ status: 'aborted', notes: [expect.stringContaining(message)] })
    expect(f.BUCKET.writes.some((key) => key.startsWith('sources/') || key.startsWith('manifest/'))).toBe(false)
  })
})
