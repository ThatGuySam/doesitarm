import { beforeAll, describe, expect, it } from 'vitest'

import {
    getUrlsForAstroDefinedPages,
    normalizeAstroPageUrlPath
} from '~/helpers/api/sitemap/build.js'

describe( 'astro page sitemap URLs', () => {
    beforeAll( () => {
        process.env.PUBLIC_URL ||= 'https://doesitarm.com'
    })

    it( 'lists the audio plug-ins index without a trailing slash', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).toContain( '/audio-plugins' )
        expect( urls ).not.toContain( '/audio-plugins/' )
    })

    it( 'leaves other index routes unchanged', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).toContain( '/' )
        expect( urls ).toContain( '/services/' )
        expect( normalizeAstroPageUrlPath( '/games' ) ).toBe( '/games' )
    })
})
