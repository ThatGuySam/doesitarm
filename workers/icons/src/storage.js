export const LATEST = 'manifest/latest.json'
export const LAST_RUN = 'state/last-run.json'
export const LEDGER = 'state/assets.json'

export async function readJson(bucket, key, parse) {
  const object = await bucket.get(key)
  if (object === null) return { value: null, etag: null }
  let json
  try {
    json = await object.json()
  } catch (error) {
    throw new Error(`Invalid JSON at ${key}`, { cause: error })
  }
  return { value: parse(json), etag: object.etag }
}

export const createOnly = { etagDoesNotMatch: '*' }

export async function putJson(bucket, key, value, etag) {
  const put = await bucket.put(key, JSON.stringify(value), {
    onlyIf: etag === null ? createOnly : { etagMatches: etag },
    httpMetadata: { contentType: 'application/json' },
  })
  if (!put) throw new Error(`Concurrent write to ${key}; retry the sync`)
  return put.etag
}
