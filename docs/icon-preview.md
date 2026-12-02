# App icons on Does It ARM

## Public catalog

The home, kind, category and device app lists show approved icons for their listed apps. Search loads `/app-icons.json` the first time a visitor runs a catalog query. The compact map contains only approved app slugs and hashes. App detail headings show a 64 px icon with a 128 px source for high-density displays. Video and benchmark app lists and Mac host links on plug-in detail pages also show approved icons. The Rosetta pages show icons when their launch flag is enabled.

The frontend reads an approved manifest through the private `ICONS` service binding. Both Workers refresh their in-memory manifest data after two minutes. HTML uses only the icon hashes for the rendered listings, and a missing or unavailable binding leaves the page usable. The searchable list's emoji stays in the same slot when an icon is unavailable or cannot load. Images are lazy loaded. The 200 ms opacity transition respects reduced motion, and an image already complete when discovered is shown immediately.

`GET` and `HEAD /app-icon/<sha256>/<32|64|128>.webp` ask the icons Worker to confirm approval before reading the requested variant. Image responses are immutable for one year in browser caches. The map is cacheable for two minutes. Both routes bypass Cloudflare's shared CDN cache, set `Cross-Origin-Resource-Policy: same-origin` and `X-Robots-Tag: noindex`, and reject cross-site fetch metadata or a foreign referring host. A missing referrer is allowed. The `APP_ICON_RATE_LIMIT` binding limits the two routes together to 240 requests per minute per client IP at each Cloudflare location. Requests over the limit receive `429`.

Owners can request removal at the address on `/terms`. Block an app slug or image hash in `workers/icons/src/blocklist.json` and deploy the icons Worker. Blocking a hash revokes it across all matching apps. Blocking a slug removes the association for that app. A copy already in a visitor's browser cache can remain there until its cache entry expires.

## Gated preview

`/icon-preview` opens with approved app icons in catalog name order. Use `?show=review` to include and label icons held for review. Search and status filters use the same catalog index as the home page. The header reports the last sync in UTC.

The frontend redeems `?key=` against its `ICON_PREVIEW_KEY` secret and redirects to the same path with the key removed. The `icon_preview` cookie lasts 30 days and is Secure, HttpOnly, and SameSite=Strict. Its path covers the preview page and image requests. The page is excluded from indexing and the sitemap. The frontend reads the manifest and WebP images through `ICONS`, the service binding to `doesitarm-icons`. HTML, redirects, and errors use `no-store`. Successful images can be cached in the browser for one day, varying by cookie. All preview responses disable Cloudflare CDN caching.

## Local checks with fake icons

From the repository root, run the Worker and Astro fixtures. They supply a fake `ICONS` binding and the Astro tests also stub the public catalog.

```sh
node --test test/icon-preview.node.mjs
node --test test/public-app-icons.node.mjs
pnpm test:astro --pool threads --maxWorkers 1
pnpm exec vitest run test/prebuild/astro-page-sitemap.test.js
```

1. Make a temporary config for a fake Worker named `doesitarm-icons`. At `/manifest.json`, return `lastRun` and an approved record for a catalog slug such as `firefox`. Serve a fixture WebP at `/icon/<sha256>/<size>.webp` using the same hash.
2. Copy `astro.config.cloudflare.mjs` and `wrangler.jsonc` to temporary filenames at the repository root. In the Astro copy, pass the fake Worker config in `auxiliaryWorkers: [{ configPath: 'path/to/fake-icons.json' }]`, set `remoteBindings: false`, and point `configPath` to the local Wrangler copy. In the Wrangler copy, remove `routes` and the `SCANNER_V3` service entry, keep `ICONS`, and add a throwaway `ICON_PREVIEW_KEY` under `vars`. [Developing with multiple Workers](https://developers.cloudflare.com/workers/local-development/multi-workers/)
3. Run `pnpm exec astro dev --config <local-astro-config>` and request `/icon-preview?key=<local-key>` on loopback. Use a localhost cookie jar or pass the issued cookie explicitly with curl. Keep the temporary configs outside Git.

## Separate Worker verification

After `doesitarm-icons` is deployed, build the frontend. Make a sibling copy of `dist/server/wrangler.json` so the bundled paths still resolve. Give it a distinct Worker name, remove the production `routes`, and enable `workers_dev` or use an isolated preview hostname. Deploy that config and set `ICON_PREVIEW_KEY` for the isolated Worker name.

Check for a 404 on the page and an image before authenticating. Redeem the key and confirm it disappears from the URL while `show=review` is preserved. Check the sync time, review badge, catalog search for an app without an icon, and a preview image on a 375 px viewport. Inspect the page and image cache and robots headers. Check the home page, scanner, and sitemap on the same preview host before promoting the commits.

Check the public home list, a category, a device and an app detail page for lazy icons, fallback and ad placement on desktop and mobile. Search for an app from a different page of the catalog. Test a failed image and reduced motion. Check `HEAD` on a public icon and verify that a review-only hash returns `404` and a foreign referrer returns `403`. Confirm that the rate limit binding is present in the generated frontend Worker configuration before deployment.
