import { afterEach, describe, expect, it, vi } from 'vitest'
import { serve } from '../src/index.js'
import { variantKey } from '../src/schema.js'
import { LATEST } from '../src/storage.js'
import { FakeBucket, fakeWebp, fixture, png, sha256 } from './fakes.js'

async function setup() {
  const bucket = new FakeBucket()
  const data = fixture()
  data.catalog.length = 0
  const entries = new Map([
    ['approved-app', png(1)],
    ['review-app', png(2)],
    ['mindstorms-home', png(3)],
  ])
  for (const [slug, bytes] of entries) data.add(slug, bytes)
  const manifest = await data.legacy(bucket, entries)
  manifest.apps.find((app) => app.slug === 'review-app').status = 'review'
  await bucket.put(LATEST, JSON.stringify(manifest))
  return {
    bucket,
    manifest,
    approved: sha256(entries.get('approved-app')),
    review: sha256(entries.get('review-app')),
    blocked: sha256(entries.get('mindstorms-home')),
    webp: fakeWebp(entries.get('approved-app'), 64),
    request: (path, method = 'GET') => serve(new Request('https://icons.internal' + path, { method }), { BUCKET: bucket }),
  }
}

afterEach(() => vi.useRealTimers())

describe('approved icon service', () => {
  it('serves approved variants with GET and HEAD and leaves the preview routes intact', async () => {
    const { approved, review, webp, bucket, request } = await setup()
    const url = `/approved-icon/${approved}/64.webp`
    const image = await request(url)
    expect(image.status).toBe(200)
    expect(image.headers.get('Content-Type')).toBe('image/webp')
    expect(await image.text()).toBe(webp)
    const head = await request(url, 'HEAD')
    expect(head.status).toBe(200)
    expect(head.headers.get('Content-Type')).toBe('image/webp')
    expect(head.body).toBeNull()
    expect(bucket.reads.filter((key) => key === variantKey(approved, 64))).toHaveLength(1)
    expect((await request(url, 'POST')).headers.get('Allow')).toBe('GET, HEAD')
    expect((await request(`/icon/${review}/64.webp`)).status).toBe(200)
    expect((await request(`/icon/${review}/64.webp`, 'HEAD')).status).toBe(405)
    expect((await (await request('/manifest.json')).json()).apps.map((app) => app.status)).toContain('review')
  })

  it('omits review, removed, and blocklisted records, even if their variants exist', async () => {
    const { approved, review, blocked, bucket, request } = await setup()
    const unknown = 'a'.repeat(64)
    await bucket.put(variantKey(unknown, 64), 'old variant')
    expect(await (await request('/approved-manifest.json')).json()).toEqual({
      apps: [{ slug: 'approved-app', sha256: approved }],
    })
    for (const hash of [review, blocked, unknown]) {
      expect((await request(`/approved-icon/${hash}/64.webp`)).status).toBe(404)
      expect(bucket.reads).not.toContain(variantKey(hash, 64))
    }
    expect((await request(`/approved-icon/${approved}/16.webp`)).status).toBe(404)
  })

  it('rechecks the current manifest after two minutes and declines removed variants', async () => {
    vi.useFakeTimers()
    const { approved, bucket, manifest, request } = await setup()
    const url = `/approved-icon/${approved}/64.webp`
    const [image, map] = await Promise.all([request(url), request('/approved-manifest.json')])
    expect(image.status).toBe(200)
    expect(map.status).toBe(200)
    expect(bucket.reads.filter((key) => key === LATEST)).toHaveLength(1)

    manifest.apps = manifest.apps.filter((app) => app.slug !== 'approved-app')
    manifest.catalogAppCount = manifest.apps.length
    await bucket.put(LATEST, JSON.stringify(manifest))
    vi.setSystemTime(Date.now() + 120_001)

    expect((await request(url)).status).toBe(404)
    expect(await (await request('/approved-manifest.json')).json()).toEqual({ apps: [] })
    expect(bucket.reads.filter((key) => key === LATEST)).toHaveLength(2)
  })
})
