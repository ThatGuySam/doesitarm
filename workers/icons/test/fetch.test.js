import { describe, expect, it } from 'vitest'
import worker from '../src/worker.js'
import { LATEST, LAST_RUN } from '../src/storage.js'
import { FakeBucket, fakeWebp, fixture, png, sha256 } from './fakes.js'

const request = (path, init) => new Request(`https://icons.internal${path}`, init)

describe('service binding', () => {
  it('projects a legacy manifest, sorts names and omits excluded and missing apps', async () => {
    const BUCKET = new FakeBucket()
    const f = fixture()
    const zed = png(1)
    const alpha = png(2)
    f.add('zed', zed, 'Zed')
    f.add('alpha', alpha, 'alpha')
    f.catalog.push({ slug: 'excluded', name: 'Excluded', bundleIds: [] })
    const legacy = await f.legacy(BUCKET, new Map([['zed', zed], ['alpha', alpha]]))
    legacy.apps.find((app) => app.slug === 'alpha').status = 'review'
    legacy.apps.find((app) => app.slug === 'excluded').status = 'excluded'
    await BUCKET.put(LATEST, JSON.stringify(legacy))
    const lastRun = { at: '2026-12-02T22:41:00Z', status: 'partial', added: 0, changed: 0, notes: ['cap'] }
    await BUCKET.put(LAST_RUN, JSON.stringify({ ...lastRun, private: true }))

    const response = await worker.fetch(request('/manifest.json'), { BUCKET })
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('application/json')
    expect(await response.json()).toEqual({
      generatedAt: legacy.generatedAt, lastRun,
      counts: { approved: 1, review: 1, excluded: 1, missing: 2600 },
      apps: [
        { slug: 'alpha', name: 'alpha', status: 'review', sha256: sha256(alpha), source: 'homebrew-cask' },
        { slug: 'zed', name: 'Zed', status: 'approved', sha256: sha256(zed), source: 'homebrew-cask' },
      ],
    })
  })

  it('serves the seed manifest before the first scheduled run and returns 404 for an empty bucket', async () => {
    const BUCKET = new FakeBucket()
    expect((await worker.fetch(request('/manifest.json'), { BUCKET })).status).toBe(404)
    const legacy = await fixture().legacy(BUCKET, new Map())
    const response = await worker.fetch(request('/manifest.json'), { BUCKET })
    expect((await response.json()).lastRun).toEqual({
      at: legacy.generatedAt, status: 'ok', added: 0, changed: 0, notes: [],
    })
  })

  it.each([32, 64, 128])('streams an existing %s px object with the private cache header', async (size) => {
    const BUCKET = new FakeBucket()
    const f = fixture()
    const bytes = png(1)
    f.add('app', bytes)
    await f.legacy(BUCKET, new Map([['app', bytes]]))
    const response = await worker.fetch(request(`/icon/${sha256(bytes)}/${size}.webp`), { BUCKET })
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/webp')
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=86400, immutable')
    expect(await response.text()).toBe(fakeWebp(bytes, size))
  })

  it.each([
    '/', '/manifest/latest.json', '/__scheduled', '/icon/not-a-hash/32.webp',
    `/icon/${'a'.repeat(64)}/32.webp`, `/icon/${'a'.repeat(64)}/256.webp`,
  ])('returns 404 for %s', async (path) => {
    expect((await worker.fetch(request(path), { BUCKET: new FakeBucket() })).status).toBe(404)
  })

  it.each(['POST', 'HEAD', 'DELETE'])('returns 405 for %s and advertises GET', async (method) => {
    const BUCKET = new FakeBucket()
    const response = await worker.fetch(request('/manifest.json', { method }), { BUCKET })
    expect(response.status).toBe(405)
    expect(response.headers.get('Allow')).toBe('GET')
    expect(BUCKET.reads).toEqual([])
  })
})
