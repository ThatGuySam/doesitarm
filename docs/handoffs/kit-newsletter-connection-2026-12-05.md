# Kit newsletter connection

This note is the place to start for the footer newsletter signup and its Kit (kit.com) account.

Parked: 2026-12-05

## Where things stand

The footer signup already forwarded to Kit in code ([`workers/subscriptions/src/kit.js`](../../workers/subscriptions/src/kit.js), called from [`src/index.js`](../../workers/subscriptions/src/index.js)); it only lacked credentials. On 2026-11-28 the Kit API key and form ID were set as Worker secrets `KIT_API_KEY` and `KIT_FORM_ID` on `doesitarm-subscriptions` (confirmed with `wrangler secret list`). The key was checked against Kit's API: account "Does It ARM" on a Creator trial ending 2026-12-12, with one form, "Newsletter site" (ID 10256618). No code changed, so there is no commit for this. On 2026-11-30 Kit listed 0 subscribers and the D1 table `email_subscriptions` had 0 rows; nothing has been re-checked since.

## Read next

- [`workers/subscriptions/src/kit.js`](../../workers/subscriptions/src/kit.js): creates the subscriber as inactive, then adds them to the form so Kit sends the double opt-in email. Read before changing the flow.
- [Rosetta handoff](rosetta-pages-and-name-collisions-2026-11-28.md): context for the Worker, and the open choice of Kit versus Cloudflare Email Sending for the Rosetta emails.

## Threads

- **Connect Kit** (Claude Code, `a256cab1-3b04-4051-925f-127c84b5c18f`; reopen with `claude --resume a256cab1-3b04-4051-925f-127c84b5c18f`): the key check, form lookup and the zero-subscriber checks.

## Not written down elsewhere

- The API key was pasted into a chat. Sam was offered rotation in Kit's developer settings; no answer. If rotated, re-run `wrangler secret put KIT_API_KEY` in `workers/subscriptions`.
- Kit's sending address `sam@sam.lc` was still pending verification and DMARC was not configured (as of 2026-11-28). Whether double opt-in is on for the form was not checked. Sam's account-email confirmation banner was still showing.
- **Not verified:** a real signup end to end (subscriber created in Kit, confirmation email delivered). Skipped because it creates a subscriber and sends an email.

## Next

1. Ask Sam to approve a test signup with their own address, then submit it from the footer and confirm the subscriber appears in Kit and the confirmation email arrives.
2. Before that: verify the sending address in Kit and confirm double opt-in is on for "Newsletter site".
3. Recheck subscriber counts: Kit `GET /v4/subscribers?include_total_count=true` and `select count(*) from email_subscriptions` in D1.
- Needs: Sam for the test-signup approval and the Kit dashboard steps.
