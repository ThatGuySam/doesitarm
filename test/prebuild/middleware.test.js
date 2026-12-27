import { readFile } from 'node:fs/promises'

import { describe, expect, it, vi } from 'vitest'

import { catchRedirectResponse } from '../../helpers/astro/request.js'
import {
    getGoneResponse,
    getRedirectRule,
    isProductionHostname,
    legacyListingRedirects
} from '../../src/middleware-rules.js'

describe( 'site middleware', () => {
    it.each([
        [ '/categories', '/categories/' ],
        [ '/games', '/games/' ],
        [ '/app/node', '/app/nodejs' ],
        [ '/app/obs-studio', '/app/obs/' ],
        [ '/app/obs-studio/', '/app/obs/' ],
        [ '/app/visual-studio-code', '/app/vs-code/' ],
        [ '/app/visual-studio-code/', '/app/vs-code/' ],
        [ '/app/applepibaker', '/app/applepi-baker' ],
        [ '/app/ausweisapp2', '/app/ausweisapp' ],
        [ '/app/soapui-571', '/app/soapui' ],
        [ '/app/bitwig-studio/benchmarks', '/app/bitwig-studio' ],
        [ '/game/final-fantasy-xiv', '/app/final-fantasy-xiv-online' ],
        [ '/game/baldurs-gate-3/benchmarks', '/tv/baldurs-gate-3-on-apple-m1-performance-review-i-bzfj7ukg86k' ],
        [ '/plugin/dexed/', '/plugin/dexed' ],
        [ '/audio-plugins/', '/audio-plugins' ],
        [ '/audio-plugins/page/2/', '/audio-plugins/page/2' ],
        [ '/app/cheat-engine-73', '/app/cheat-engine' ],
        [ '/app/soapui-572', '/app/soapui' ],
        [ '/app/imazing-2', '/app/digidna-imazing' ]
    ])( 'redirects %s to %s', ( path, expectedLocation ) => {
        const rule = getRedirectRule( path )

        expect( rule.status ).toBe( 301 )
        expect( rule.to ).toBe( expectedLocation )
    } )

    it( 'keeps legacy aliases one hop from their destination, with either slash form', () => {
        for ( const [ path, target ] of legacyListingRedirects ) {
            expect( getRedirectRule( path ) ).toEqual( { to: target, status: 301 } )
            expect( getRedirectRule( `${ path }/` ) ).toEqual( { to: target, status: 301 } )
            expect( getRedirectRule( target ) ).toBeNull()
            expect( getGoneResponse( target ) ).toBeNull()
        }
    } )

    it.each([
        '/app/adobe-zii-2021-617',
        '/app/adobe-zii-2021-617/'
    ])( 'serves %s as gone without a redirect', path => {
        const response = getGoneResponse( path )

        expect( response.status ).toBe( 410 )
        expect( response.headers.get( 'location' ) ).toBeNull()
        expect( getRedirectRule( path ) ).toBeNull()
    } )

    it( 'leaves unmatched game paths to the listing route', () => {
        expect( getRedirectRule( '/game/kerbal-space-program' ) ).toBeNull()
    } )

    it( 'links the menu and the categories canonical straight to final addresses', async () => {
        const navbar = await readFile( './components/navbar.vue', 'utf8' )
        const categoriesPage = await readFile( './src/pages/categories.astro', 'utf8' )
        const menuPaths = [ ...navbar.matchAll( /\burl: '(\/[^']*)'/g ) ].map( match => match[1] )
        const canonicalPath = categoriesPage.match( /\bpathname: '([^']+)'/ )?.[1]

        expect( menuPaths ).toContain( '/categories/' )
        expect( menuPaths ).toContain( '/games/' )
        expect( canonicalPath ).toBe( '/categories/' )
        expect( [ ...menuPaths, canonicalPath ].filter( path => getRedirectRule( path ) !== null ) ).toEqual( [] )
    } )

    it( 'recognizes production hosts', () => {
        expect( isProductionHostname( 'doesitarm.com' ) ).toBe( true )
        expect( isProductionHostname( 'www.doesitarm.com' ) ).toBe( true )
    } )

    it( 'does not recognize preview hosts as production', () => {
        expect( isProductionHostname( 'cf.doesitarm.com' ) ).toBe( false )
        expect( isProductionHostname( 'doesitarm-preview.workers.dev' ) ).toBe( false )
    } )

    it( 'resolves redirects without reading Netlify runtime config', async () => {
        const redirect = vi.fn()

        const response = await catchRedirectResponse({
            request: {
                url: 'https://doesitarm.com/app/electron'
            },
            redirect
        })

        expect( response ).toBeUndefined()
        expect( redirect ).toHaveBeenCalledWith( '/app/electron-framework', 301 )
    } )
} )
