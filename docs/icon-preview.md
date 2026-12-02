# App icon preview

`/icon-preview` opens with approved app icons in catalog name order. Use `?show=review` to include and label icons held for review. Search and status filters use the same catalog index as the home page. The header reports the last sync in UTC.

The frontend redeems `?key=` against its `ICON_PREVIEW_KEY` secret and redirects to the same path with the key removed. The `icon_preview` cookie lasts 30 days and is Secure, HttpOnly, and SameSite=Strict. Its path covers the preview page and image requests. The page is excluded from indexing and the sitemap. The frontend reads the manifest and WebP images through `ICONS`, the service binding to `doesitarm-icons`. HTML, redirects, and errors use `no-store`. Successful images can be cached in the browser for one day, varying by cookie. All preview responses disable Cloudflare CDN caching.

## Local checks with fake icons

From the repository root, run the Worker and Astro fixtures. They supply a fake `ICONS` binding and the Astro tests also stub the public catalog.

```sh
node --test test/icon-preview.node.mjs
pnpm test:astro test/astro/icon-preview-page.test.js test/astro/search-icons-render.test.js
pnpm exec vitest run test/prebuild/astro-page-sitemap.test.js
```

1. Make a temporary config for a fake Worker named `doesitarm-icons`. At `/manifest.json`, return `lastRun` and an approved record for a catalog slug such as `firefox`. Serve a fixture WebP at `/icon/<sha256>/<size>.webp` using the same hash.
2. Copy `astro.config.cloudflare.mjs` and `wrangler.jsonc` to temporary filenames at the repository root. In the Astro copy, pass the fake Worker config in `auxiliaryWorkers: [{ configPath: 'path/to/fake-icons.json' }]`, set `remoteBindings: false`, and point `configPath` to the local Wrangler copy. In the Wrangler copy, remove `routes` and the `SCANNER_V3` service entry, keep `ICONS`, and add a throwaway `ICON_PREVIEW_KEY` under `vars`. [Developing with multiple Workers](https://developers.cloudflare.com/workers/local-development/multi-workers/)
3. Run `pnpm exec astro dev --config <local-astro-config>` and request `/icon-preview?key=<local-key>` on loopback. Use a localhost cookie jar or pass the issued cookie explicitly with curl. Keep the temporary configs outside Git.

## Separate Worker verification

After `doesitarm-icons` is deployed, build the frontend. Make a sibling copy of `dist/server/wrangler.json` so the bundled paths still resolve. Give it a distinct Worker name, remove the production `routes`, and enable `workers_dev` or use an isolated preview hostname. Deploy that config and set `ICON_PREVIEW_KEY` for the isolated Worker name.

Check for a 404 on the page and an image before authenticating. Redeem the key and confirm it disappears from the URL while `show=review` is preserved. Check the sync time, review badge, catalog search for an app without an icon, and a preview image on a 375 px viewport. Inspect the page and image cache and robots headers. Check the home page, scanner, and sitemap on the same preview host before promoting the commits.
