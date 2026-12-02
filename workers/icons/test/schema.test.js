import { describe, expect, it } from "vitest"
import {
  parseBlocklist,
  parseCaskFlowRelease,
  parseCatalog,
  parseIconReport,
  parseIconsManifest,
  parseIdentities,
} from "../src/schema.js"

describe("downloaded JSON boundaries", () => {
  it("accepts the catalog's nullable bundle ID entries and ignores unrelated fields", () => {
    const result = parseCatalog([
      { slug: "app", name: "App", bundleIds: ["COM.example.App", null], extra: true },
    ])
    expect(result).toEqual([
      { slug: "app", name: "App", aliases: [], bundleIds: ["COM.example.App", null] },
    ])
  })

  it("accepts an API listing without bundle IDs and rejects a malformed bundle ID field", () => {
    const app = { slug: "game-ios", name: "Game", platform: "ios" }
    expect(parseCatalog([app])[0].bundleIds).toEqual([])
    expect(() => parseCatalog([{ ...app, bundleIds: "com.example.game" }])).toThrow()
  })

  it("rejects duplicate catalog slugs", () => {
    const apps = [
      { slug: "same", name: "One", bundleIds: [] },
      { slug: "same", name: "Two", bundleIds: [] },
    ]
    expect(() => parseCatalog(apps)).toThrow("duplicate slug")
  })

  it("validates every CaskFlow token and Git blob hash", () => {
    expect(
      parseIconsManifest({ version: 1, hashes: { "valid-token@beta": "a".repeat(40) } }).hashes,
    ).toEqual({
      "valid-token@beta": "a".repeat(40),
    })
    expect(() =>
      parseIconsManifest({ version: 1, hashes: { "../escape": "a".repeat(40) } }),
    ).toThrow()
    expect(() => parseIconsManifest({ version: 1, hashes: { valid: "not-a-hash" } })).toThrow()
  })

  it("validates identity provenance and installed bundle IDs", () => {
    const value = {
      schemaVersion: 1,
      casks: {
        token: {
          caskVersion: "1.0",
          sourceURL: "https://vendor.example/app.zip",
          artifactSHA256: "a".repeat(64),
          apps: [{ bundleName: "App.app", bundleIdentifier: "com.example.app" }],
        },
      },
    }
    expect(parseIdentities(value).casks.token?.apps[0]?.bundleIdentifier).toBe("com.example.app")
    expect(() =>
      parseIdentities({
        casks: { token: { ...value.casks.token, artifactSHA256: "bad" } },
      }),
    ).toThrow()
  })

  it("accepts only documented extraction report statuses", () => {
    expect(
      parseIconReport({ token: { status: "curated", reason: "official asset" } }).token?.status,
    ).toBe("curated")
    expect(() => parseIconReport({ token: { status: "unknown", reason: "surprise" } })).toThrow()
  })

  it("finds the exact identity asset in the latest release", () => {
    const release = {
      tag_name: "caskflow-v1",
      published_at: "2026-11-28T21:00:47Z",
      assets: [
        {
          name: "app_identities.json",
          browser_download_url: "https://github.com/alielsokary/CaskFlow/releases/download/caskflow-v1/app_identities.json",
        },
      ],
    }
    expect(parseCaskFlowRelease(release)).toEqual({
      tagName: "caskflow-v1",
      publishedAt: "2026-11-28T21:00:47Z",
      identitiesUrl: "https://github.com/alielsokary/CaskFlow/releases/download/caskflow-v1/app_identities.json",
    })
    expect(() => parseCaskFlowRelease({ ...release, assets: [] })).toThrow("app_identities.json")
    expect(() => parseCaskFlowRelease({
      ...release,
      assets: [{ name: "app_identities.json", browser_download_url: "https://example.com/app_identities.json" }],
    })).toThrow("CaskFlow release")
  })

  it("validates blocklist image hashes", () => {
    expect(
      parseBlocklist({ slugs: ["app"], imageSha256: ["a".repeat(64)] }).imageSha256,
    ).toHaveLength(1)
    expect(() => parseBlocklist({ slugs: [], imageSha256: ["bad"] })).toThrow()
  })
})
