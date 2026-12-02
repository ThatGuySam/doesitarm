# Public app icons progress

- Added an approved-only service manifest and image route. Both use the same approval snapshot with blocklist checks and a two-minute refresh. The private preview keeps its existing routes.
- Added guarded public image and search-map routes with unit coverage. Server rendering can select the hashes for the current list using the same cached manifest.
- Added icons and an emoji fallback to the home, kind/category, and device lists and their search results. The app heading reserves a 64 px icon slot when an approved image exists.
- Added icons to the Rosetta catalog and checker, video and benchmark app lists, and Mac host lists on plug-in detail pages. Added DOM fixtures for loading, cached images, broken images and reduced motion.
- Added the ownership and takedown notice and rate limiting. Public and private route tests and sitemap tests passed. Corrected the Astro fixtures after the first full run. The Astro and Worker reruns are queued.
- Next, check the queued test results and record the final verification before handoff.
- Keep commits local in the detached worktree. The parent owns live verification and deployment.
