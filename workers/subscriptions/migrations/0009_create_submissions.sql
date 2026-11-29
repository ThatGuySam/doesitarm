CREATE TABLE submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('app', 'plugin', 'game', 'correction')),
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    product_url TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT '',
    compatibility TEXT NOT NULL DEFAULT '',
    evidence TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    listing_slug TEXT NOT NULL DEFAULT '',
    ip_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    email_sent_at TEXT,
    issue_attempted_at TEXT,
    issue_status TEXT NOT NULL DEFAULT 'issue_pending'
        CHECK (issue_status IN ('issue_pending', 'issue_created')),
    issue_url TEXT
);

CREATE INDEX submissions_dedupe ON submissions (kind, name_key, ip_hash, created_at);
CREATE INDEX submissions_issue_attempts ON submissions (issue_attempted_at)
    WHERE issue_attempted_at IS NOT NULL;
