import { matchCatalog } from './matching.js'
import {
  parseCatalog,
  parseCaskFlowRelease,
  parseIconReport,
  parseIconsCommit,
  parseIconsManifest,
  parseIdentities,
} from './schema.js'

export const CATALOG_URL = 'https://api.doesitarm.com/app-list.json'
const CASKFLOW_API = 'https://api.github.com/repos/alielsokary/CaskFlow'
const CASKFLOW_RAW = 'https://raw.githubusercontent.com/alielsokary/CaskFlow'
const JSON_LIMIT = 8 * 1024 * 1024
const PNG_LIMIT = 5 * 1024 * 1024

// The only trusted source is exact Homebrew cask bundle identity with hash-listed,
// installer-extracted CaskFlow artwork. Other sources are intentionally excluded:
// Raw GitHub repositories: files lack verified Homebrew installer provenance.
// Website favicons: artwork identifies a website and may differ from the app.
// App Store artwork: Apple's API terms restrict reuse.
// Third-party icon sets: artwork and bundle mappings have separate provenance and rights.

async function fetchBytes(fetcher, url, limit) {
  const response = await fetcher(url, {
    headers: { 'User-Agent': 'doesitarm-icons/1.0' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`No readable response from ${url} (HTTP ${response.status})`)
  }
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body.cancel()
    throw new Error(`Response from ${url} exceeds ${limit} bytes`)
  }
  const reader = response.body.getReader()
  const chunks = []
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > limit) {
      await reader.cancel()
      throw new Error(`Response from ${url} exceeds ${limit} bytes`)
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

async function fetchJson(fetcher, url) {
  const bytes = await fetchBytes(fetcher, url, JSON_LIMIT)
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
  } catch (error) {
    throw new Error(`Invalid JSON from ${url}`, { cause: error })
  }
}

export async function loadCatalog(fetcher) {
  return parseCatalog(await fetchJson(fetcher, CATALOG_URL))
}

export const homebrewCask = {
  id: 'homebrew-cask',

  async load(fetcher) {
    const [release, commit] = await Promise.all([
      fetchJson(fetcher, `${CASKFLOW_API}/releases/latest`).then(parseCaskFlowRelease),
      fetchJson(fetcher, `${CASKFLOW_API}/commits/icons`).then(parseIconsCommit),
    ])
    const raw = `${CASKFLOW_RAW}/${commit}`
    const [identities, icons, report] = await Promise.all([
      fetchJson(fetcher, release.identitiesUrl).then(parseIdentities),
      fetchJson(fetcher, `${raw}/icons.json`).then(parseIconsManifest),
      fetchJson(fetcher, `${raw}/icon_report.json`).then(parseIconReport),
    ])
    return { release, commit, raw, identities: identities.casks, hashes: icons.hashes, report }
  },

  plan(catalog, { identities, hashes, report }, blocklist) {
    return matchCatalog({ catalog, identities, iconHashes: hashes, iconReport: report, blocklist })
  },

  candidate(input, token) {
    const identity = input.identities[token]
    const report = Object.hasOwn(input.report, token) ? input.report[token] : null
    return {
      gitBlobSha1: input.hashes[token],
      provenance: {
        caskFlowToken: token,
        iconUrl: `${input.raw}/${encodeURIComponent(token)}.png`,
        caskVersion: identity.caskVersion,
        installerUrl: identity.sourceURL,
        installerSha256: identity.artifactSHA256,
        caskFlowReportStatus: report?.status ?? null,
        caskFlowReportReason: report?.reason ?? null,
      },
    }
  },

  async download(fetcher, candidate) {
    return fetchBytes(fetcher, candidate.provenance.iconUrl, PNG_LIMIT)
  },
}
