import { expect, it } from 'vitest'

import { getAppEndpoint, getAppType } from '~/helpers/app-derived.js'
import { addIosListings } from '~/helpers/build-ios-listings.js'
import { makeApiPathFromEndpoint } from '~/helpers/listing-page.js'

const mac = {
    name: 'Example',
    endpoint: '/game/example',
    category: { slug: 'games' },
    status: 'rosetta'
}
const entry = {
    name: 'Example',
    slug: 'example-ios',
    macEndpoint: mac.endpoint,
    status: 'ios-runs',
    appStoreUrl: 'https://apps.apple.com/us/app/id123456',
    checkedAt: '2026-11-29'
}

it( 'uses the app API and route for mobile builds, with reciprocal links and independent statuses', () => {
    const { apps: [ios], games: [game] } = addIosListings( [], [mac], [entry] )

    expect( getAppType( ios ) ).toBe( 'app' )
    expect( getAppEndpoint( ios ) ).toBe( '/app/example-ios' )
    expect( makeApiPathFromEndpoint( ios.endpoint ) ).toBe( '/api/app/example-ios.json' )
    expect( ios ).toMatchObject( {
        platform: 'ios',
        status: 'ios-runs',
        macVersion: { endpoint: mac.endpoint }
    } )
    expect( game ).toMatchObject( {
        status: 'rosetta',
        iosVersions: [{ name: 'Example', endpoint: ios.endpoint, status: ios.status }]
    } )
    expect( mac ).not.toHaveProperty( 'iosVersions' )
} )

it( 'rejects missing counterparts, duplicate routes and unrecognized statuses', () => {
    expect( () => addIosListings( [], [], [entry] ) ).toThrow( 'Missing Mac listing' )
    expect( () => addIosListings( [], [mac], [entry, entry] ) ).toThrow( 'duplicate iPhone/iPad listing' )
    expect( () => addIosListings( [], [mac], [{ ...entry, status: 'native' }] ) ).toThrow( 'Invalid iPhone/iPad status' )
} )
