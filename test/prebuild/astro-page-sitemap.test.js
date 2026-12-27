import { beforeAll, describe, expect, it } from 'vitest'

import {
    getUrlsForAstroDefinedPages
} from '~/helpers/api/sitemap/build.js'
import {
    normalizeAstroPageUrlPath,
    removeTrailingSlashesFromIndexUrls
} from '~/helpers/api/sitemap/slashless.js'
import { rosettaLaunchEnabled } from '~/helpers/rosetta-launch.js'
import { getRedirectRule } from '../../src/middleware-rules.js'

describe( 'astro page sitemap URLs', () => {
    beforeAll( () => {
        process.env.PUBLIC_URL ||= 'https://doesitarm.com'
    })

    it( 'lists the audio plug-ins index without a trailing slash', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).toContain( '/audio-plugins' )
        expect( urls ).not.toContain( '/audio-plugins/' )
    })

    it( 'lists the public plug-in scanner', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).toContain( '/plugin-scanner' )
    })

    it( 'omits the noindex submission form and private icon preview', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).not.toContain( '/submit' )
        expect( urls ).not.toContain( '/icon-preview' )
        expect( urls ).not.toContain( '/icon-preview/' )
    })

    it( 'lists final addresses instead of ones that redirect', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).toContain( '/categories/' )
        expect( urls ).toContain( '/games/' )
        expect( urls.filter( url => getRedirectRule( url ) !== null ) ).toEqual( [] )
    })

    it( 'lists the Rosetta pages only once they are launched', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls.includes( '/rosetta-at-risk' ) ).toBe( rosettaLaunchEnabled )
        expect( urls.includes( '/rosetta-checker' ) ).toBe( rosettaLaunchEnabled )
    })

    it( 'leaves other index routes unchanged', async () => {
        const urls = await getUrlsForAstroDefinedPages()

        expect( urls ).toContain( '/' )
        expect( urls ).toContain( '/services/' )
        expect( normalizeAstroPageUrlPath( '/games' ) ).toBe( '/games' )
    })

    it( 'strips the slash from downloaded sitemap entries for that route only', () => {
        const xml = [
            '<urlset>',
            '<url><loc>https://doesitarm.com/</loc></url>',
            '<url><loc>https://doesitarm.com/audio-plugins/</loc></url>',
            '<url><loc>https://doesitarm.com/services/</loc></url>',
            '<url><loc>https://doesitarm.com/app/vs-code/benchmarks</loc></url>',
            '</urlset>'
        ].join( '' )

        const result = removeTrailingSlashesFromIndexUrls( xml )

        expect( result ).toContain( '<loc>https://doesitarm.com/audio-plugins</loc>' )
        expect( result ).toContain( '<loc>https://doesitarm.com/</loc>' )
        expect( result ).toContain( '<loc>https://doesitarm.com/services/</loc>' )
        expect( result ).toContain( '/app/vs-code/benchmarks</loc>' )
    })
})
