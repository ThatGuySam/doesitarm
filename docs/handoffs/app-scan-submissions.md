# App scan submissions

December 30, 2026. Connect the default browser scanner to /submit. Only a selected app is saved.
Migration 0010 links submissions.scan_id to app_scans.id. Scan data comes from the browser
and is evidence for review, not independent proof of runtime support. The ID stays out of public issues.
Next check the Worker tests, scanner handoff and form. Deploy through the frontend and subscriptions workflows.

Before release, 150 Worker tests and nine form tests passed. A headless browser scanned stored.zip
and opened the preview form with the expected name, version, architectures and minimum OS using
a mock save endpoint. Layout checks passed at 390px and 1280px. Pushing master deploys both Workers.
Verify the live handoff without posting a submission and check rejection of missing IDs.

The first release (4d007dd) passed the live ZIP handoff and rejected missing or unknown IDs.
Folder discovery can emit helpers first, pushing the main bundle onto a later page.
The follow-up groups finished runs before pagination, keeps individual rows in diagnostics
and status/architecture filters, and opens /submit?kind=app&scanId=... with the saved ID.
The frontend serves the shared results list for the default scanner. The scanner service
still supplies the scan engine and base card renderer. Use node scripts/verify-app-scan.mjs
for a local override test. The --live-save flag writes a single fixture scan without submitting.
Verify this after the production frontend workflow completes.
