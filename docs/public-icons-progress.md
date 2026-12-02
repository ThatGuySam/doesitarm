# Public app icons progress

- Added an approved-only service manifest and image route. Both use the same approval snapshot with blocklist checks and a two-minute refresh. The private preview keeps its existing routes.
- Added guarded public image and search-map routes with unit coverage. Server rendering can select the hashes for the current list using the same cached manifest.
- Next, wire up server-rendered listings, the app heading, and client search. Then run the local suites and document the handoff.
- Keep commits local in the detached worktree. The parent owns live verification and deployment.
