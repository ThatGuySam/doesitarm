function normalizedBundleIds(app) {
  return [
    ...new Set(
      app.bundleIds
        .filter((id) => typeof id === "string" && id.length > 0)
        .map((id) => id.toLowerCase()),
    ),
  ].sort()
}

function normalizedName(name) {
  return name
    .toLowerCase()
    .replace(/\.app$/, "")
    .replace(/[^a-z0-9]/g, "")
}

/** True when a matched .app filename resembles the listing's name, slug or an alias. */
function appNameResembles(app, identity, bundleIds) {
  const listingNames = [app.name, app.slug, ...app.aliases].map(normalizedName).filter(Boolean)
  return identity.apps
    .filter((installed) => bundleIds.includes(installed.bundleIdentifier.toLowerCase()))
    .map((installed) => normalizedName(installed.bundleName))
    .filter(Boolean)
    .some((bundle) => listingNames.some((name) => name.includes(bundle) || bundle.includes(name)))
}

export function matchCatalog({
  catalog,
  identities,
  iconHashes,
  iconReport,
  blocklist,
}) {
  const byBundle = new Map()
  for (const [token, identity] of Object.entries(identities)) {
    if (!Object.hasOwn(iconHashes, token)) continue
    for (const installedApp of identity.apps) {
      const bundleId = installedApp.bundleIdentifier.toLowerCase()
      const tokens = byBundle.get(bundleId) ?? new Set()
      tokens.add(token)
      byBundle.set(bundleId, tokens)
    }
  }

  const bundleUse = new Map()
  for (const app of catalog) {
    for (const bundleId of normalizedBundleIds(app)) {
      bundleUse.set(bundleId, (bundleUse.get(bundleId) ?? 0) + 1)
    }
  }

  const matches = catalog.map((app) => {
    const bundleIds = normalizedBundleIds(app)
    const tokens = new Set()
    for (const bundleId of bundleIds) {
      for (const token of byBundle.get(bundleId) ?? []) tokens.add(token)
    }
    return { app, bundleIds, tokens: [...tokens].sort() }
  })

  const tokenUse = new Map()
  for (const match of matches) {
    for (const token of match.tokens) tokenUse.set(token, (tokenUse.get(token) ?? 0) + 1)
  }

  const blockedSlugs = new Set(blocklist.slugs)
  return matches.map(({ app, bundleIds, tokens }) => {
    const selectedToken = tokens.at(0) ?? null
    const matchedBundleId =
      selectedToken === null
        ? null
        : (bundleIds.find((bundleId) => byBundle.get(bundleId)?.has(selectedToken)) ?? null)

    let status
    let reason
    if (bundleIds.some((bundleId) => bundleId.startsWith("com.apple."))) {
      status = "excluded"
      reason = "excluded_apple_bundle"
    } else if (blockedSlugs.has(app.slug)) {
      status = "excluded"
      reason = "excluded_slug_blocklist"
    } else if (bundleIds.length === 0) {
      status = "missing"
      reason = "no_bundle_id"
    } else if (tokens.length === 0) {
      status = "missing"
      reason = "no_caskflow_match"
    } else if (new Set(tokens.map((token) => iconHashes[token])).size > 1) {
      status = "review"
      reason = "review_multiple_casks_different_images"
    } else if (tokens.some((token) => (tokenUse.get(token) ?? 0) > 1)) {
      status = "review"
      reason = "review_shared_cask"
    } else if (bundleIds.some((bundleId) => (bundleUse.get(bundleId) ?? 0) > 1)) {
      status = "review"
      reason = "review_shared_bundle_id"
    } else {
      const flaggedStatus = ["review", "failed", "no_icon"].find((flag) =>
        tokens.some((token) => iconReport[token]?.status === flag),
      )
      if (flaggedStatus === undefined) {
        const matched = tokens.map((token) => identities[token])
        if (matched.some((identity) => identity.apps.length > 1)) {
          // CaskFlow keeps one icon per cask, which may belong to a sibling app.
          status = "review"
          reason = "review_multi_app_cask"
        } else if (!matched.some((identity) => appNameResembles(app, identity, bundleIds))) {
          // Framework default bundle IDs and renamed products land here.
          status = "review"
          reason = "review_app_name_mismatch"
        } else {
          status = "approved"
          reason = "clean_match"
        }
      } else {
        status = "review"
        reason = `review_caskflow_${flaggedStatus}`
      }
    }

    return {
      slug: app.slug,
      name: app.name,
      bundleIds,
      matchedBundleId,
      matchedCaskTokens: tokens,
      selectedToken: status === "approved" || status === "review" ? selectedToken : null,
      status,
      reason,
    }
  })
}

export function applyImageBlocklist(
  plans,
  assets,
  blocklist,
) {
  const blockedHashes = new Set(blocklist.imageSha256)
  return plans.map((plan) => {
    if (plan.selectedToken === null || (plan.status !== "approved" && plan.status !== "review"))
      return plan
    const asset = assets[plan.selectedToken]
    if (asset === undefined || !blockedHashes.has(asset.sha256)) return plan
    return { ...plan, status: "excluded", reason: "excluded_image_blocklist" }
  })
}
