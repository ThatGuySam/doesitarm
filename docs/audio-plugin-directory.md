# Audio plug-in directory

The directory and product routes render from the checked-in snapshot. A format verdict describes an inspected macOS bundle. Exact host matches use their own evidence.

## Refresh the publisher scan snapshot

Run this from the site root, using the private scan corpus and host matrix as inputs.

```sh
python3 -B scripts/import-plugin-corpus.py \
  /path/to/plugin-corpus-2026-11-27 \
  /path/to/plugin-host-matrix.csv \
  --checked-on 2026-11-27
python3 -B -m unittest discover -s test -p plugin_corpus_test.py
node --test test/plugin-sort.node.mjs
node --test test/plugin-hosts.node.mjs
```

The importer keeps exact vendor and observed product names as separate identities. Review alternate names, distinct editions and companion apps in [the identity crosswalk](../data/plugins/identity.json). The nested LoudMax module stays attached as supporting evidence. An app bundle with an unreviewed role stays out of the standalone and architecture summaries. The script uses the package ledger, when present, to check that each archive belongs to the corpus. Popularity entries can supply exact-name aliases and the repository catalogue can confirm repository URLs. Neither creates a scan result or a product page.

Keep existing identifiers and slugs stable across refreshes. The data retains the publisher tag separately from each bundle version and stores SHA-256 for the publisher archive. Product pages link to release or download pages and show the archive digest and filename. Member paths are retained for reconciliation in the JSON. Executable hashes remain null until those exact files are hashed.

The importer reads cached date evidence from [plugin-release-dates.json](../data/plugin-release-dates.json). Each entry is keyed by the scanned archive's SHA-256 and matched to its release URL. A new archive from a reused download URL needs its own evidence. Publisher entries store `releasedOn` and the evidence page as `sourceUrl`. Use GitHub's `published_at` for the matching release or a dated publisher announcement for the exact package version. A publisher date applies when all scanned plug-in archives for the release agree.

For a fallback, record the exact `assetUrl` and `assetAddedOn` from the release asset's metadata or a timestamp inside the publisher archive. Record the member path in `assetAddedMember` when using archive metadata. Record `sourceObtainedOn` from the first matching download or check in the scan corpus. For the November 2026 corpus, `sources.md` logs that day against the asset URL and SHA-256. Regeneration reads the sidecar offline.

Each product's `releasedOn` and `releasedOnBasis` take the newest supported date at the first available tier: `publisher-release`, `asset-added`, then `source-obtained`. If at least three products would use the same asset day, those with an acquisition date use it instead. Publisher dates stay eligible even when many products share a release. A date without evidence stays `null`. The directory and product page label file timestamps **File dated** and acquisition dates **Added**.

Pass `--published-on YYYY-MM-DD` when recording a known date of substantive public changes. An identical recheck preserves a stored modification date. Launch entries without a known publication date omit sitemap `lastmod`. The frontend prebuild generates the plug-in child sitemap alongside the other sitemaps. The Pagefind build adds local records to the base catalogue.

## Add an exact host result

The imported capability rows supply the host format documentation shown on product pages. Add a loader path to [host-loader-paths.json](../data/plugins/host-loader-paths.json) only when the relevant matrix sources cover it. Add the reviewed exact host profile to [host-profiles.json](../data/plugins/host-profiles.json). The gate in [host-compatibility.mjs](../helpers/plugins/host-compatibility.mjs) and its [fixtures](../test/plugin-hosts.node.mjs) show the required IDs, version, edition, role, insert context, loader, process CPU, supported OS range, hardware and requirements.

Put the result in [host-outcomes.json](../data/plugins/host-outcomes.json), tied to the exact build, component, profile, and tested macOS build. Use a shareable source for reproduced discovery, instantiation and processing, or an explicit vendor qualification for the same build and setup. Record session recall separately. A reviewed blocking failure for the same configuration suppresses the match. The initial corpus has no qualified results.

## Directory search

`/audio-plugins` uses the same list layout as the `/kind/` pages. The input, chips and results run in `components/plugin-search.vue` over the compact records from `pluginRecords` in [catalog.mjs](../helpers/plugins/catalog.mjs). The grammar is in [search.mjs](../helpers/plugins/search.mjs).

- Free words match product name, aliases and vendor name.
- `format:vst3` (also `fmt:`), `vendor:distrho` (also `by:`, quote multi-word names) and `status:intel-only` (also `arch:`) become removable chips. Format chips are `au`, `auv2`, `auv3`, `vst`, `vst2`, `vst3`, `clap`, `aax` and `standalone`. Status chips are `native`, `universal`, `apple-silicon`, `intel-only` and `mixed`.
- A finished bare word that spells a format, a status, or a vendor name becomes a chip. Quote a word to keep it as text. Suggestions offer formats, statuses and vendors while typing.
- Several formats must all be present. Several vendors or statuses are alternatives. Status applies to the highlighted release, limited to the chosen formats when there are format chips.
- Browse defaults to recently updated using the product date cascade above. Vendors alternate within the same day in stable alphabetical order, and undated entries follow alphabetically. A–Z adds `sort=az` to the URL. Free-text searches keep relevance order.
- Search and filters live in `?q=`. Filtered and A–Z URLs are `noindex,follow` with the hub as canonical. The old `?format=&arch=&vendor=` links redirect with a 301.
- Plug-in URLs have no trailing slash. Middleware redirects `/plugin/<slug>/`, `/audio-plugins/` and `/audio-plugins/page/N/`.
