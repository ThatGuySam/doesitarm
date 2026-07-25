import { defineConfig } from 'astro/config'
import netlify from '@astrojs/netlify'

import { makeSharedAstroConfig } from './astro.config.shared.mjs'

export default defineConfig({
    ...makeSharedAstroConfig(),
    adapter: netlify({
        dist: new URL('./dist/', import.meta.url)
    })
})
