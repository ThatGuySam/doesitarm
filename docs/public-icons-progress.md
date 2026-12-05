# Public app icons progress

- Added an approved-only service manifest and image route. Both use the same approval snapshot with blocklist checks and a two-minute refresh. The private preview keeps its existing routes.
- Added guarded public image and search-map routes with unit coverage. Server rendering can select the hashes for the current list using the same cached manifest.
- Added icons and an emoji fallback to the home, kind/category, and device lists and their search results. The app heading reserves a 64 px icon slot when an approved image exists.
- Added icons to the Rosetta catalog and checker, video and benchmark app lists, and Mac host lists on plug-in detail pages. Added DOM fixtures for loading, cached images, broken images and reduced motion.
- Added the ownership and takedown notice and rate limiting. The operations and verification steps are in [App icons on Does It ARM](icon-preview.md) and the [icons Worker README](../workers/icons/README.md).
- Local verification through `mq2` passed. The icons Worker suite passed 57 tests, Astro passed 44, the public and gated route regressions passed 15, and the sitemap suite passed 5.
- All commits are local to the detached worktree. The next step is the parent's isolated browser verification, including animation and ad placement, followed by deployment of the icons Worker before the frontend.
