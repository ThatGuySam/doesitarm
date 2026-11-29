import { expect, it } from 'vitest'

import { getAppEndpoint, getAppType } from '~/helpers/app-derived.js'
import { addIosListings } from '~/helpers/build-ios-listings.js'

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

it( 'keeps the two conflicted titles on canonical routes and builds the sourced pairs', async () => {
    const { readFile } = await import( 'node:fs/promises' )
    const { buildReadmeAppList, buildScanListMap } = await import( '~/helpers/build-app-list.js' )
    const { default: buildGameList } = await import( '~/helpers/build-game-list.js' )
    const { getRedirectRule } = await import( '~/src/middleware-rules.js' )

    const scans = buildScanListMap( [
        { aliases: ['The Sims 4'], bundleIdentifier: 'com.ea.mac.thesims4', Result: '✅ Native' },
        { aliases: ['Genshin Impact'], bundleIdentifier: 'com.parallels.winapp.genshin', Result: '✅ Native' }
    ] )
    expect( scans.size ).toBe( 0 )

    const readmeContent = await readFile( new URL( '../../README.md', import.meta.url ), 'utf8' )
    const macApps = buildReadmeAppList( { readmeContent, scanListMap: scans, commits: [] } )
    const macGames = await buildGameList( { listingDatesEnabled: false } )
    const { apps, games } = addIosListings( macApps, macGames )
    const listings = new Map( [...apps, ...games].map( listing => [listing.endpoint, listing] ) )

    expect( listings.get( '/game/the-sims-4' ) ).toMatchObject( {
        status: 'rosetta', iosVersions: [{ endpoint: '/app/the-sims-freeplay-ios', relatedTitle: true }]
    } )
    expect( listings.get( '/app/genshin-impact' ) ).toMatchObject( {
        status: 'no', iosVersions: [{ endpoint: '/app/genshin-impact-ios', status: 'ios-not-available' }]
    } )
    expect( apps.filter( listing => listing.status === 'ios-runs' ) ).toHaveLength( 4 )
    for ( const [alias, canonical] of [
        ['/app/the-sims-4', '/game/the-sims-4'],
        ['/game/genshin-impact', '/app/genshin-impact']
    ] ) {
        expect( listings.has( alias ) ).toBe( false )
        expect( getRedirectRule( alias ) ).toEqual( { to: canonical, status: 301 } )
        expect( getRedirectRule( alias + '/benchmarks' ) ).toEqual( { to: canonical + '/benchmarks', status: 301 } )
    }
} )
