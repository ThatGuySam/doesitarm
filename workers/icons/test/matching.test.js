import { describe, expect, it } from "vitest"
import { applyImageBlocklist, matchCatalog } from "../src/matching.js"

const emptyBlocklist = { slugs: [], imageSha256: [] }
const blob = (digit) => digit.repeat(40)
const sha = (digit) => digit.repeat(64)

function app(slug, bundleIds) {
  return { slug, name: slug.toUpperCase(), aliases: [], bundleIds }
}

function identity(bundleId, bundleName = "Clean.app") {
  return {
    caskVersion: "1.2.3",
    sourceURL: "https://vendor.example/app.zip",
    artifactSHA256: sha("a"),
    apps: [{ bundleName, bundleIdentifier: bundleId }],
  }
}

function match(
  catalog,
  identities,
  hashes,
  report = {},
  blocklist = emptyBlocklist,
) {
  return matchCatalog({ catalog, identities, iconHashes: hashes, iconReport: report, blocklist })
}

describe("matchCatalog", () => {
  it("joins exact bundle IDs case-insensitively and approves one clean image", () => {
    const [plan] = match(
      [app("clean", ["COM.Example.App"])],
      { clean: identity("com.example.app"), other: identity("com.example.other") },
      { clean: blob("1") },
    )

    expect(plan).toMatchObject({
      slug: "clean",
      status: "approved",
      reason: "clean_match",
      matchedBundleId: "com.example.app",
      matchedCaskTokens: ["clean"],
      selectedToken: "clean",
    })
  })

  it("distinguishes missing bundle IDs from unmatched bundle IDs", () => {
    const plans = match(
      [app("none", [null]), app("unmatched", ["com.example.none"])],
      { clean: identity("com.example.app") },
      { clean: blob("1") },
    )

    expect(plans.map(({ status, reason }) => ({ status, reason }))).toEqual([
      { status: "missing", reason: "no_bundle_id" },
      { status: "missing", reason: "no_caskflow_match" },
    ])
  })

  it("excludes Apple bundle IDs and blocklisted slugs before selecting an image", () => {
    const plans = match(
      [app("apple", ["com.apple.finder"]), app("blocked", ["com.example.app"])],
      { clean: identity("com.example.app") },
      { clean: blob("1") },
      {},
      { slugs: ["blocked"], imageSha256: [] },
    )

    expect(plans[0]).toMatchObject({
      status: "excluded",
      reason: "excluded_apple_bundle",
      selectedToken: null,
    })
    expect(plans[1]).toMatchObject({
      status: "excluded",
      reason: "excluded_slug_blocklist",
      matchedBundleId: "com.example.app",
      selectedToken: null,
    })
  })

  it("sends different images from several matching casks to review", () => {
    const [plan] = match(
      [app("ambiguous", ["com.example.app"])],
      { alpha: identity("com.example.app"), beta: identity("com.example.app") },
      { alpha: blob("1"), beta: blob("2") },
    )

    expect(plan).toMatchObject({
      status: "review",
      reason: "review_multiple_casks_different_images",
      selectedToken: "alpha",
      matchedCaskTokens: ["alpha", "beta"],
    })
  })

  it("collapses multiple casks only when they publish the identical image", () => {
    const [plan] = match(
      [app("same-image", ["com.example.app"])],
      {
        alpha: identity("com.example.app", "Same-Image.app"),
        beta: identity("com.example.app", "Same-Image.app"),
      },
      { alpha: blob("1"), beta: blob("1") },
    )

    expect(plan).toMatchObject({
      status: "approved",
      reason: "clean_match",
      selectedToken: "alpha",
    })
  })

  it("sends every catalog app sharing a cask to review", () => {
    const plans = match(
      [app("one", ["com.example.one"]), app("two", ["com.example.two"])],
      {
        shared: {
          ...identity("com.example.one"),
          apps: [
            { bundleName: "One.app", bundleIdentifier: "com.example.one" },
            { bundleName: "Two.app", bundleIdentifier: "com.example.two" },
          ],
        },
      },
      { shared: blob("1") },
    )

    expect(plans.map((plan) => plan.reason)).toEqual(["review_shared_cask", "review_shared_cask"])
    expect(plans.every((plan) => plan.status === "review")).toBe(true)
  })

  it("sends matched apps sharing any catalog bundle ID to review", () => {
    const plans = match(
      [
        app("one", ["com.example.shared", "com.example.one"]),
        app("two", ["com.example.shared", "com.example.two"]),
      ],
      { one: identity("com.example.one"), two: identity("com.example.two") },
      { one: blob("1"), two: blob("2") },
    )

    expect(plans.map((plan) => plan.reason)).toEqual([
      "review_shared_bundle_id",
      "review_shared_bundle_id",
    ])
  })

  it.each(["review", "failed", "no_icon"])("honors CaskFlow's %s flag", (flag) => {
    const [plan] = match(
      [app("flagged", ["com.example.app"])],
      { clean: identity("com.example.app") },
      { clean: blob("1") },
      { clean: { status: flag, reason: "needs attention" } },
    )

    expect(plan).toMatchObject({ status: "review", reason: `review_caskflow_${flag}` })
  })

  it("does not treat CaskFlow's curated status as a review flag", () => {
    const [plan] = match(
      [app("curated", ["com.example.app"])],
      { clean: identity("com.example.app", "Curated.app") },
      { clean: blob("1") },
      { clean: { status: "curated", reason: "official vendor asset" } },
    )

    expect(plan).toMatchObject({ status: "approved", reason: "clean_match" })
  })
})

describe("wrong-icon guards", () => {
  it("reviews a cask that installs several apps", () => {
    const suite = identity("com.example.app")
    suite.apps.push({ bundleName: "Admin.app", bundleIdentifier: "com.example.admin" })
    const [plan] = match(
      [app("clean", ["com.example.app"])],
      { clean: suite },
      { clean: blob("1") },
    )

    expect(plan).toMatchObject({ status: "review", reason: "review_multi_app_cask" })
  })

  it("reviews a framework default bundle ID that points at an unrelated app", () => {
    const [plan] = match(
      [app("undertale", ["io.nwjs.nw"])],
      { scout: identity("io.nwjs.nw", "Scout-App.app") },
      { scout: blob("1") },
    )

    expect(plan).toMatchObject({ status: "review", reason: "review_app_name_mismatch" })
  })

  it("accepts an alias that matches the app filename", () => {
    const [plan] = match(
      [{ ...app("code", ["com.example.app"]), aliases: ["Visual Studio Code"] }],
      { clean: identity("com.example.app", "Visual Studio Code.app") },
      { clean: blob("1") },
    )

    expect(plan).toMatchObject({ status: "approved", reason: "clean_match" })
  })
})

describe("applyImageBlocklist", () => {
  it("excludes a matched image by SHA-256 without changing other apps", () => {
    const plans = match(
      [app("one", ["com.example.one"]), app("two", ["com.example.two"])],
      { one: identity("com.example.one", "One.app"), two: identity("com.example.two", "Two.app") },
      { one: blob("1"), two: blob("2") },
    )
    const assets = {
      one: { sha256: sha("a") },
      two: { sha256: sha("b") },
    }

    const result = applyImageBlocklist(plans, assets, { slugs: [], imageSha256: [sha("a")] })

    expect(result[0]).toMatchObject({ status: "excluded", reason: "excluded_image_blocklist" })
    expect(result[1]).toMatchObject({ status: "approved", reason: "clean_match" })
  })
})
