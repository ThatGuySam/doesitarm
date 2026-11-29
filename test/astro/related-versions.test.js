import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { expect, it } from 'vitest'

import RelatedVersions from '../../src/components/listing-parts/related-versions.astro'
import { addIosListings } from '../../helpers/build-ios-listings.js'

it.each( ['rosetta', 'no'] )( 'shows a supported iPhone/iPad build alongside Mac status %s', async status => {
    const mac = { name: 'Example', status, endpoint: '/game/example', category: { slug: 'games' } }
    const { apps: [ios], games: [game] } = addIosListings( [], [mac], [{
        name: 'Example', slug: 'example-ios', macEndpoint: mac.endpoint, status: 'ios-runs',
        checkedAt: '2026-11-29', appStoreUrl: 'https://apps.apple.com/us/app/id123456', storeLabel: 'Designed for iPad'
    }] )

    const container = await AstroContainer.create()
    const macPage = parse( await container.renderToString( RelatedVersions, { props: { listing: game } } ) )
    expect( macPage.querySelector( 'h3' ).text ).toBe( 'Also runs on Mac' )
    expect( macPage.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( ios.endpoint )
    expect( macPage.text ).toContain( 'Works on Apple Silicon Macs as an iPhone/iPad app' )

    const iosPage = parse( await container.renderToString( RelatedVersions, { props: { listing: ios } } ) )
    expect( iosPage.querySelector( 'h3' ).text ).toBe( 'Mac version' )
    expect( iosPage.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( mac.endpoint )
    expect( iosPage.querySelectorAll( 'a' )[1].getAttribute( 'href' ) ).toBe( ios.iosAvailability.appStoreUrl )
    expect( iosPage.text ).toContain( 'Designed for iPad' )
} )
