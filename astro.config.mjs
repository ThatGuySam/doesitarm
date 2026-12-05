import { defineConfig } from 'astro/config'
import netlify from '@astrojs/netlify'
import { fileURLToPath } from 'node:url'

import { makeSharedAstroConfig } from './astro.config.shared.mjs'

const shared = makeSharedAstroConfig()

export default defineConfig({
    ...shared,
    vite: {
        ...shared.vite,
        resolve: {
            ...shared.vite.resolve,
            alias: {
                ...shared.vite.resolve.alias,
                'cloudflare:workers': fileURLToPath( new URL( './helpers/no-cloudflare-bindings.js', import.meta.url ) )
            }
        }
    },
    adapter: netlify({
        dist: new URL('./dist/', import.meta.url)
    })
})
