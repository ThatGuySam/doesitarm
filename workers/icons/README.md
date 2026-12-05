# Does It ARM icons Worker

`doesitarm-icons` refreshes the private R2 bucket of the same name daily at
22:41 UTC. The frontend reaches it through the `ICONS` service binding.
`GET /manifest.json` returns the last published snapshot and latest run status,
with counts for all catalog apps and name-sorted records for approved and review
matches. `GET /icon/<sha256>/<32|64|128>.webp` streams the immutable R2 variant
with private caching. Both Workers hostname types are disabled and the Worker
has no routes.

The public catalog uses two additional service-binding routes. `GET /approved-manifest.json`
returns `{ apps: [{ slug, sha256 }] }` for approved, unblocked matches. `GET` and
`HEAD /approved-icon/<sha256>/<32|64|128>.webp` serve only stored variants
referenced by those matches. A review-only, excluded, removed, or blocklisted
hash returns `404`. The Worker builds both results from the same approval
snapshot and refreshes it after two minutes. The existing manifest and image
routes still support the gated preview, including review records.

The public routes enforce `src/blocklist.json` as soon as the updated Worker
runs, even if the last successful sync predates the block. Use `slugs` to remove
an app's association with artwork, and `imageSha256` to block artwork for every
app that shares the hash. The next successful sync applies the same blocklist
to the stored manifest.

## Trusted source

CaskFlow supplies icons extracted from SHA-256-checked Homebrew cask installers.
An app's bundle ID must exactly match an installed app's bundle ID, ignoring
case. The Worker pins the icon list, extraction report and PNG URLs to the
same CaskFlow commit. The asset list supplies the expected Git blob SHA-1.
`approved` means a clean automatic match. Shared identities, differing
candidate images, multi-app casks, dissimilar names and CaskFlow extraction
flags can send a match to review. Apple bundle IDs and entries in
`src/blocklist.json` are excluded.

- Raw GitHub repositories lack verified Homebrew installer provenance.
- Website favicons identify websites and may differ from app artwork.
- App Store artwork is subject to Apple's API reuse terms.
- Third-party icon sets have separate provenance, mappings and rights.

To add an approved source, start in `src/sources.js`. The adapter has an
identifier and methods to validate and load its inputs, plan matches, describe a
candidate's expected digest and provenance, and download its bytes. Define how
the sync selects between adapters and update manifest provenance, input safety
checks and fake-fetch tests before enabling a new source.

## Sync and recovery

The Worker adopts the legacy manifest's sources by hashing their stored bytes
in batches of five. A source can satisfy a current CaskFlow candidate when its
Git blob SHA-1 matches. The Worker checkpoints adoption and reuses the existing
variants when all three are present.

The sync processes at most 100 distinct unresolved icon hashes per run.
For new artwork it verifies the Git blob SHA-1 and square PNG header, then uses
the Images binding to decode and generate WebP variants. The ledger at
`state/assets.json` records verified sources and completed variants. An
interrupted run can reuse its saved PNG and finished sizes. Source and variant
writes preserve the original content-addressed keys, and objects are never deleted.

Malformed inputs, small inputs and loss of more than 5% of previously approved
slugs block publication. Input counts must meet floors of 2,400 catalog apps,
3,000 cask identities, 3,400 icon hashes and 250 report entries. A count must
also be at least 80% of its previous published count when available. When the
100-icon cap leaves work pending, the prior manifest stays current while the
next run continues from the ledger. A changed manifest is archived before
`manifest/latest.json` is replaced. Existing storage consumers can still read
the corpus manifest format.

## Tests and manual sync

From `workers/icons`, install the locked development dependencies with
`npm ci`, then run `npm test`. The tests use fake fetch, R2 and deterministic
Images bindings and require no Cloudflare credentials.

For an operator-run manual sync, use a copy of `wrangler.jsonc` with
`r2_buckets[0].preview_bucket_name` set to an existing private test bucket.
`--remote` writes to that bucket. Run these from `workers/icons`:

```sh
wrangler dev --config wrangler.preview.jsonc --remote --test-scheduled
```

```sh
curl --fail 'http://127.0.0.1:8787/__scheduled?cron=41+22+*+*+*'
```

The scheduled endpoint belongs to Wrangler's development session. Use
`GET /manifest.json` on the same session to inspect the result after the sync.
[Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/#r2-buckets), [Wrangler scheduled testing](https://developers.cloudflare.com/workers/wrangler/commands/workers/#dev)

## Deployment and first live run

1. In the Cloudflare account that owns the bucket, confirm Workers Paid and the
   Images binding are available. The bootstrap reads hundreds of R2 objects in
   one invocation and a busy run can exceed the Free external subrequest
   allowance. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/#subrequests)
2. From `workers/icons`, deploy with `wrangler deploy --config wrangler.jsonc`.
   The production config uses the existing private `doesitarm-icons` bucket.
3. After the first 22:41 UTC cron, inspect the `icons-sync` log and the R2 run
   record. Confirm that the ledger has bootstrapped and the manifest remains
   readable. For a newly fetched icon, check that its three WebPs have the
   expected dimensions and preserve transparency. If every icon was adopted,
   use the manual preview sync against a private test bucket to exercise a live
   transform.
4. Verify the preview frontend through its `ICONS` binding by requesting the
   manifest and at least one variant before enabling the frontend in production.

The run record is overwritten each time a sync reports a result. Read it with
the dashboard's R2 object browser or from the Worker directory:

```sh
wrangler r2 object get doesitarm-icons/state/last-run.json --remote --pipe --config wrangler.jsonc
```

`at` is the UTC start time. `status` is `ok` for a complete sync, `partial`
when the cap kept publication pending, or `aborted` when a check or operation
failed. `added` counts newly published app records with icons, and `changed`
counts published app records whose image hash changed. `notes` gives the
reason for a partial or aborted run.
