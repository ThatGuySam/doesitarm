export const SHA256 = /^[0-9a-f]{64}$/
const GIT_SHA1 = /^[0-9a-f]{40}$/
const TOKEN = /^[a-z0-9][a-z0-9+@._-]*$/

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const nonempty = (value) => typeof value === 'string' && value.length > 0
const matches = (pattern, value) => typeof value === 'string' && pattern.test(value)
const arrayOf = (value, check) => Array.isArray(value) && value.every(check)
const unique = (values) => new Set(values).size === values.length
const date = (value) => nonempty(value) && Number.isFinite(Date.parse(value))

function validate(condition, label, detail = 'unexpected shape') {
  if (!condition) throw new Error(`Invalid ${label}: ${detail}`)
}

function tokenMap(value, label, check) {
  validate(object(value), label)
  for (const [token, entry] of Object.entries(value)) {
    validate(TOKEN.test(token) && check(entry), label, `invalid entry ${JSON.stringify(token)}`)
  }
}

export function parseCatalog(value) {
  const label = 'Does It ARM app list'
  validate(arrayOf(value, (app) =>
    object(app) && nonempty(app.slug) && nonempty(app.name) &&
    (app.bundleIds === undefined || arrayOf(app.bundleIds, (id) => id === null || typeof id === 'string')) &&
    (app.aliases == null || arrayOf(app.aliases, (alias) => typeof alias === 'string')),
  ), label)
  validate(unique(value.map((app) => app.slug)), label, 'duplicate slug')
  return value.map(({ slug, name, aliases, bundleIds }) => ({
    slug, name, aliases: aliases ?? [], bundleIds: bundleIds ?? [],
  }))
}

export function parseIconsManifest(value) {
  const label = 'CaskFlow icons manifest'
  validate(object(value) && value.version === 1, label)
  tokenMap(value.hashes, label, (hash) => matches(GIT_SHA1, hash))
  return value
}

export function parseIdentities(value) {
  const label = 'CaskFlow app identities'
  validate(object(value), label)
  tokenMap(value.casks, label, (cask) =>
    object(cask) && nonempty(cask.caskVersion) && matches(/^https?:\/\//, cask.sourceURL) &&
    matches(SHA256, cask.artifactSHA256) && arrayOf(cask.apps, (app) =>
      object(app) && nonempty(app.bundleName) && nonempty(app.bundleIdentifier),
    ),
  )
  return value
}

export function parseIconReport(value) {
  tokenMap(value, 'CaskFlow icon report', (entry) =>
    object(entry) && ['curated', 'review', 'failed', 'no_icon'].includes(entry.status) &&
    typeof entry.reason === 'string',
  )
  return value
}

export function parseCaskFlowRelease(value) {
  const label = 'CaskFlow latest release'
  validate(object(value) && nonempty(value.tag_name) && date(value.published_at) &&
    arrayOf(value.assets, (asset) =>
      object(asset) && nonempty(asset.name) && matches(/^https:\/\//, asset.browser_download_url),
    ), label)
  const assets = value.assets.filter((asset) => asset.name === 'app_identities.json')
  const prefix = 'https://github.com/alielsokary/CaskFlow/releases/download/'
  const expected = `${prefix}${encodeURIComponent(value.tag_name)}/app_identities.json`
  validate(assets.length === 1 && assets[0].browser_download_url === expected, label,
    'expected one app_identities.json asset from the CaskFlow release')
  return { tagName: value.tag_name, publishedAt: value.published_at, identitiesUrl: expected }
}

export function parseIconsCommit(value) {
  validate(object(value) && matches(GIT_SHA1, value.sha), 'CaskFlow icons branch commit')
  return value.sha
}

export function parseBlocklist(value) {
  validate(object(value) && Object.keys(value).length === 2 &&
    arrayOf(value.slugs, nonempty) && unique(value.slugs) &&
    arrayOf(value.imageSha256, (hash) => matches(SHA256, hash)) && unique(value.imageSha256),
  'icon blocklist')
  return value
}

export const STATUSES = ['approved', 'review', 'excluded', 'missing']
export const SIZES = [32, 64, 128]
export const variantKey = (sha256, size) => `icons/${size}/${sha256}.webp`
export const sourceKey = (sha256) => `sources/${sha256}.png`

const count = (value) => Number.isSafeInteger(value) && value >= 0
const dimension = (value) => count(value) && value > 0 && value <= 4096

export function hasIcon(app) {
  return app.status === 'approved' || app.status === 'review'
}

export function parseManifest(value) {
  const label = 'bucket manifest'
  validate(object(value) && date(value.generatedAt) &&
    arrayOf(value.apps, (app) => {
      if (!object(app) || !nonempty(app.slug) || !nonempty(app.name) ||
          !STATUSES.includes(app.status) || !nonempty(app.reason)) return false
      if (!hasIcon(app)) return app.imageSha256 === null && app.variantKeys === null
      return matches(SHA256, app.imageSha256) && object(app.provenance) &&
        matches(TOKEN, app.provenance.caskFlowToken) && date(app.provenance.retrievalTime) &&
        object(app.size) && dimension(app.size.width) && app.size.width === app.size.height &&
        count(app.size.bytes) && app.size.bytes > 0 && object(app.variantKeys) &&
        SIZES.every((size) => app.variantKeys[size] === variantKey(app.imageSha256, size))
    }), label)
  validate(value.catalogAppCount === value.apps.length &&
    unique(value.apps.map((app) => app.slug)), label, 'inconsistent catalog count or duplicate slug')
  const inputCounts = value.source?.inputCounts
  validate(inputCounts === undefined || (object(inputCounts) &&
    ['catalog', 'identities', 'icons', 'report'].every((key) => count(inputCounts[key]))), label,
  'invalid input counts')
  return value
}

export function parseLastRun(value) {
  const label = 'last sync run'
  validate(object(value) && date(value.at) && ['ok', 'partial', 'aborted'].includes(value.status) &&
    count(value.added) && count(value.changed) &&
    arrayOf(value.notes, (note) => typeof note === 'string'), label)
  const { at, status, added, changed, notes } = value
  return { at, status, added, changed, notes }
}

export function parseLedger(value) {
  const label = 'asset ledger'
  validate(object(value) && value.version === 1 &&
    typeof value.bootstrapComplete === 'boolean' && object(value.byGitHash), label)
  for (const [hash, asset] of Object.entries(value.byGitHash)) {
    validate(matches(GIT_SHA1, hash) && object(asset) && matches(SHA256, asset.sha256) &&
      dimension(asset.width) && count(asset.bytes) && asset.bytes > 0 &&
      date(asset.retrievedAt) && typeof asset.ready === 'boolean', label, `invalid entry ${hash}`)
  }
  return value
}
