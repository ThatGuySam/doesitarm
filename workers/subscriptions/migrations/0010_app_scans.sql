CREATE TABLE app_scans (
    id TEXT PRIMARY KEY NOT NULL,
    bundle_id TEXT NOT NULL,
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    minimum_macos TEXT NOT NULL,
    architectures TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Historical submissions and non-app requests have no scan.
ALTER TABLE submissions ADD COLUMN scan_id TEXT REFERENCES app_scans(id);
CREATE INDEX submissions_scan ON submissions(scan_id) WHERE scan_id IS NOT NULL;
