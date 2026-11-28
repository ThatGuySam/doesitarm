# Rosetta pages, name collisions and the two listing PRs

This note is the place to start for the November 2026 work on scan/README name collisions, the Rosetta at-risk pages with email signups, and the two open app-listing pull requests.

Parked: 2026-11-28

## Where things stand

As of 2026-11-28, both code changes are on `master` and deployed. The collision matching landed in commit `daac3d9`. The Rosetta pages and signups landed in `a1cc261` and are switched off: `rosettaLaunchEnabled` in `helpers/rosetta-launch.js` is `false`, so `/rosetta-at-risk` and `/rosetta-checker` return 404 on the live site and the signup endpoint answers "Signups are not open yet". The merge `23cd9ff` kept another session's Kit forwarding for footer signups next to the new Rosetta routes. All three workflows passed on `23cd9ff`, the subscriptions workflow applied D1 migrations 0002–0006, and the Worker runs a dry-run status check daily at 14:00 UTC.

Two listing pull requests are open and waiting for Sam's review:

- [#1163](https://github.com/ThatGuySam/doesitarm/pull/1163), head `7d5549c`: 428 new entries from the audit of unreported scans (320 native, 97 Rosetta, 11 unsupported), with 51 renames to unversioned names and 42 redirects.
- [#1168](https://github.com/ThatGuySam/doesitarm/pull/1168), head `9f50067`, stacked on #1163: 87 entries from the GitHub notification backlog (27 status changes, 2 refreshes, 2 stale fixes, 56 new apps).

## Read next

- [App name collision rules](../app-name-collisions.md): when a README name absorbs a scan listing and how to check a name before adding it. Read before touching any listing name.
- [`helpers/readme-scan-match.js`](../../helpers/readme-scan-match.js) and [`helpers/build-app-list.js`](../../helpers/build-app-list.js): the matching code. The tests are [`test/prebuild/readme-scan-collisions.test.js`](../../test/prebuild/readme-scan-collisions.test.js).
- [`scripts/check-name-collisions.mjs`](../../scripts/check-name-collisions.mjs): run `bun scripts/check-name-collisions.mjs "App Name"` before adding or renaming an entry.
- [Subscriptions Worker README](../../workers/subscriptions/README.md): the launch runbook for the Rosetta emails, including the review endpoints, the mass-change guard and the checks to make before turning the switch on.
- [`helpers/rosetta-launch.js`](../../helpers/rosetta-launch.js): the single launch switch.
- Research memos, in the private `notes-search` repository (commit `0de048337`), under `docs/research/`:
  - `rosetta-sunset-product-opportunities-2026-11-26.md`: ten product recommendations with waitlist ideas.
  - `plugin-data-sources-free-plugins-2026-11-26.md`: plug-in data sources and a list of 224 free plug-ins.
  - `automated-app-verification-video-rig-2026-11-26.md`: how to verify apps on video with automated machines.
  - `rosetta-replacement-translation-layer-feasibility-2026-11-26.md`: whether a translation layer of our own is feasible.
- The evidence file for #1168 is `docs/research/github-notification-backlog-2026-11-27.md` on that PR's branch.

## Threads

- **Rosetta build, collisions and listing PRs** (Claude Code, `ca189298-95b6-49e6-a591-18c943ea5fa9`; reopen with `claude --resume ca189298-95b6-49e6-a591-18c943ea5fa9`): the five review rounds on the signup Worker, the four rounds on slug ranking, and the reasoning behind each rename in #1163.

## Not written down elsewhere

- **Result of the collision change against commit `ed7b952`:** 65 scans separated into their own listings, 11 moved to a better entry, none newly merged. Eight slugs changed winner: discord, wireshark, 1password, plex, nwjs, mplayerx, instagram, chitubox.
- **37 names in #1163 kept their run-together scan name** (for example `SpringToolSuite4`-style names) because the clean name would not absorb the scan. A matching rule that treats names as equal after removing spaces and punctuation would let them be renamed. Not built.
- **11 renames in #1163 use a parenthesised form** such as `Tuta Mail (Tutanota Desktop)`. Sam has not said whether to keep them.
- **Same vendor, different product:** Steam Link, TweetDeck, MongoDB Compass, Opera GX and AutoCAD LT still share a listing with their sibling product. Open question whether they get a second URL.
- **Kit now sends the footer newsletter.** The Rosetta emails were built for Cloudflare Email Sending. Sending them through Kit instead would avoid a second sender; undecided.
- **Not verified on the live site:** a real footer signup after the merge (skipped so no real subscriber was created), real email sending, rate limits, and the redirects from #1163 (not merged yet). The first dry-run check should have recorded a baseline of about 3,084 listings; the database was not queried to confirm.
- **`ROSETTA_CHECK_TOKEN`:** the post-deploy check step succeeded, but whether the secret is set in both the Worker and GitHub was not confirmed.
- **Cloudflare Pages and Vercel `doesitarm-api` checks fail on pull requests** and on recent `master`. This work did not cause it.
- **Not done:** per-version pages (Office, CS6), a recheck of about 650 closed issues, and closing issues #395, #401, #816, #948 and #955 (74 issues become closable once #1168 merges).

## Next

1. Review and merge #1163. `master` has moved since its last merge, so merge `master` into `audit/unreported-scans-2026-11` first and rerun `bun scripts/check-name-collisions.mjs` on a sample of its names.
2. Retarget #1168 to `master` after #1163 merges; its `build (24.x)` check only runs then.
3. Remove the worktrees `~/.cache/dia-audit-worktree` and `~/.cache/dia-backlog-worktree` on Tiki once both pull requests are merged or closed.
4. Before launching the Rosetta pages: confirm the baseline snapshot size, confirm `ROSETTA_CHECK_TOKEN`, choose Kit or Cloudflare Email Sending, set the sender address and postal address, then follow the Worker README.
- Needs: Sam for the PR reviews, the open naming decisions and the email-sender choice. The worktrees are on Tiki.
