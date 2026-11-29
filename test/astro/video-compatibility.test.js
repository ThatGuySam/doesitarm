import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { expect, it } from 'vitest'

import CompatibilityToday from '../../src/components/video/compatibility-today.astro'
import VideoRow from '../../src/components/video/row.astro'
import rows from '../prebuild/fixtures/video-qa-catalog.json'

const listings = new Map( rows.map( ([endpoint, name, , status]) => [endpoint, { endpoint, name, status }] ) )

const video = {
    id: 'fixture',
    name: 'App tested on Apple Silicon',
    endpoint: '/tv/fixture',
    lastUpdated: { raw: '2025-03-01T12:00:00Z' },
    tags: [],
    thumbnail: {
        src: 'https://example.com/poster.jpg',
        srcset: 'https://example.com/poster.jpg 480w',
        sizes: '100vw'
    },
    appLinks: [
        { ...listings.get( '/app/vs-code' ), listingUpdated: '2021-03-05T19:29:37Z' },
        { ...listings.get( '/app/logic-pro' ), lastUpdated: '2026-11-28T03:04:01Z' },
        listings.get( '/app/genshin-impact' ),
        listings.get( '/game/genshin-impact' ),
        listings.get( '/game/the-sims-4' ),
        listings.get( '/app/the-sims-4' ),
        { name: 'Subnautica', endpoint: '/game/subnautica' }
    ]
}

it( 'renders current status and dates of listing updates on a watch page panel', async () => {
    const container = await AstroContainer.create()
    const html = await container.renderToString( CompatibilityToday, { props: { video } } )
    const panel = parse( html ).querySelector( '[data-video-compatibility]' )
    const [vsCode, logic, genshin, sims] = panel.querySelectorAll( 'li' )

    expect( panel.querySelector( 'h2' ).text ).toBe( 'What’s true today' )
    expect( panel.querySelectorAll( 'a' ).map( link => link.getAttribute( 'href' ) ) ).toEqual(
        ['/app/vs-code', '/app/logic-pro', '/game/genshin-impact', '/game/the-sims-4']
    )
    expect( vsCode.text ).toContain( 'Native Apple Silicon support' )
    expect( vsCode.querySelector( 'time' ).getAttribute( 'datetime' ) ).toBe( '2021-03-05' )
    expect( vsCode.querySelector( 'time' ).parentNode.text.trim() ).toBe( 'Listing updated Mar 5, 2021' )
    expect( logic.querySelector( 'time' ) ).toBeNull()
    expect( genshin.text ).toContain( 'Unsupported' )
    expect( genshin.querySelector( 'time' ) ).toBeNull()
    expect( sims.text ).toContain( 'Runs via Rosetta 2' )
} )

it( 'renders one compatibility heading for multiple benchmark cards', async () => {
    const container = await AstroContainer.create()
    const html = await container.renderToString( VideoRow, {
        props: { videos: [video, { ...video, id: 'another', endpoint: '/tv/another' }], showCompatibility: true }
    } )
    const row = parse( html )
    const cards = row.querySelectorAll( '.video-card' )
    expect( row.querySelectorAll( 'h3' ).map( heading => heading.text ) ).toEqual( ['What’s true today'] )
    expect( cards ).toHaveLength( 2 )
    for ( const card of cards ) {
        const panel = card.querySelector( '[data-video-compatibility]' )
        expect( panel.parentNode ).toBe( card )
        expect( panel.querySelector( 'h3' ) ).toBeNull()
        expect( panel.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( '/app/vs-code' )
    }
    expect( cards[0].querySelector( 'a' ).getAttribute( 'href' ) ).toBe( '/tv/fixture' )
} )

it( 'distinguishes explicit Mac and iPhone/iPad links for the same product', async () => {
    const container = await AstroContainer.create()
    const html = await container.renderToString( CompatibilityToday, { props: { video: {
        appLinks: [
            { name: 'Example', endpoint: '/game/example', status: 'rosetta' },
            { name: 'Example', endpoint: '/app/example-ios', platform: 'ios', status: 'ios-runs' }
        ]
    } } } )
    const [mac, ios] = parse( html ).querySelectorAll( 'li' )
    expect( mac.text ).toContain( 'Runs via Rosetta 2' )
    expect( ios.text ).toContain( 'Works on Apple Silicon Macs as an iPhone/iPad app' )
    expect( ios.querySelector( 'a' ).text ).toBe( 'Example for iPhone/iPad' )
    expect( ios.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( '/app/example-ios' )
} )
