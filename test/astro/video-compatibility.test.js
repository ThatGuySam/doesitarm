import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { expect, it } from 'vitest'

import CompatibilityToday from '../../src/components/video/compatibility-today.astro'
import VideoRow from '../../src/components/video/row.astro'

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
        { name: 'Newer', endpoint: '/app/newer', status: 'native', lastUpdated: '2026-11-28T03:04:01Z' },
        { name: 'Older', endpoint: '/app/older', status: 'rosetta', lastUpdated: '2025-01-10T01:00:00Z' },
        { name: 'Undated', endpoint: '/app/undated', status: 'no' },
        { name: 'Fallback match', endpoint: '/app/fallback' }
    ]
}

it( 'renders current status and dates of listing updates on a watch page panel', async () => {
    const container = await AstroContainer.create()
    const html = await container.renderToString( CompatibilityToday, { props: { video } } )
    const panel = parse( html ).querySelector( '[data-video-compatibility]' )
    const [newer, older, undated] = panel.querySelectorAll( 'li' )

    expect( panel.querySelector( 'h2' ).text ).toBe( 'What’s true today' )
    expect( panel.querySelectorAll( 'a' ).map( link => link.getAttribute( 'href' ) ) ).toEqual(
        ['/app/newer', '/app/older', '/app/undated']
    )
    expect( newer.text ).toContain( 'Native Apple Silicon support' )
    expect( newer.querySelector( 'time' ).getAttribute( 'datetime' ) ).toBe( '2026-11-28' )
    expect( newer.querySelector( 'time' ).parentNode.text.trim() ).toBe( 'Listing updated Nov 28, 2026' )
    expect( older.text ).toContain( 'Runs via Rosetta 2' )
    expect( older.text ).toContain( 'Listing updated Jan 10, 2025' )
    expect( panel.text ).not.toContain( 'Changed since this video' )
    expect( undated.text ).toContain( 'Unsupported' )
    expect( undated.querySelector( 'time' ) ).toBeNull()
    expect( undated.text ).not.toContain( 'Update date unavailable' )
} )

it( 'renders compact panels within benchmark cards with independent listing links', async () => {
    const container = await AstroContainer.create()
    const html = await container.renderToString( VideoRow, {
        props: { videos: [video], showCompatibility: true }
    } )
    const card = parse( html ).querySelector( '.video-card' )
    const panel = card.querySelector( '[data-video-compatibility]' )
    expect( panel.querySelector( 'h3' ).text ).toBe( 'What’s true today' )
    expect( panel.parentNode ).toBe( card )
    expect( card.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( '/tv/fixture' )
} )
