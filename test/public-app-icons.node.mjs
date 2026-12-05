import assert from 'node:assert/strict'
import { test } from 'node:test'

import { appIconsForListings, handlePublicAppIcon, isPublicAppIconRequest } from '../helpers/public-app-icons.js'

const origin = 'https://doesitarm.com'
const hash = 'a'.repeat( 64 )
const other = 'b'.repeat( 64 )
const imagePath = `/app-icon/${ hash }/64.webp`
const mapPath = '/app-icons.json'
const image = () => new Response( 'fake WebP', { headers: { 'Content-Type': 'image/webp' } } )

function route ( path, env, init = {} ) {
    const url = new URL( path, origin )
    return handlePublicAppIcon( new Request( url, init ), url, env )
}

test( 'only matches the public icon routes', () => {
    for ( const path of [imagePath, mapPath, '/app-icon'] ) assert.equal( isPublicAppIconRequest( path ), true )
    for ( const path of ['/app/firefox', '/icon-preview/img/a/64.webp', '/app-icons.json/', '/app-icon-other/image.webp', '/api/resolve'] ) {
        assert.equal( isPublicAppIconRequest( path ), false )
    }
} )

test( 'streams an approved image and proxies a bodyless HEAD', async () => {
    const calls = []
    const env = { ICONS: { fetch ( url, init ) {
        calls.push( [url, init.method] )
        return image()
    } } }
    const response = await route( imagePath, env, { headers: { Referer: `${ origin }/app/firefox`, 'Sec-Fetch-Site': 'same-origin' } } )
    assert.equal( response.status, 200 )
    assert.equal( await response.text(), 'fake WebP' )
    assert.equal( response.headers.get( 'Content-Type' ), 'image/webp' )
    assert.equal( response.headers.get( 'Cache-Control' ), 'public, max-age=31536000, immutable' )
    assert.equal( response.headers.get( 'Cross-Origin-Resource-Policy' ), 'same-origin' )
    assert.equal( response.headers.get( 'X-Robots-Tag' ), 'noindex' )
    assert.equal( response.headers.get( 'Cloudflare-CDN-Cache-Control' ), 'no-store' )
    const head = await route( imagePath, env, { method: 'HEAD' } )
    assert.equal( head.status, 200 )
    assert.equal( head.body, null )
    assert.deepEqual( calls, [
        [`https://icons.internal/approved-icon/${ hash }/64.webp`, 'GET'],
        [`https://icons.internal/approved-icon/${ hash }/64.webp`, 'HEAD']
    ] )
} )

test( 'blocks both kinds of hotlinks on images and the map before calling the binding', async () => {
    const env = { ICONS: { fetch () { assert.fail( 'hotlink reached the binding' ) } } }
    for ( const path of [imagePath, mapPath] ) {
        for ( const headers of [
            { 'Sec-Fetch-Site': 'cross-site' },
            { Referer: 'https://api.doesitarm.com/', 'Sec-Fetch-Site': 'same-site' },
            { Referer: 'https://doesitarm.com:8443/' },
            { Referer: 'https://doesitarm.com.example.com/' },
            { Referer: 'bad' }
        ] ) {
            const response = await route( path, env, { headers } )
            assert.equal( response.status, 403 )
            assert.equal( response.headers.get( 'Cache-Control' ), 'no-store' )
            assert.equal( response.headers.get( 'Vary' ), 'Sec-Fetch-Site, Referer' )
        }
    }
} )

test( 'declines unsupported methods, malformed paths, missing objects, and bad upstream responses', async () => {
    let calls = 0
    const missing = { ICONS: { fetch () { calls++; return new Response( null, { status: 404 } ) } } }
    assert.equal( ( await route( imagePath, missing, { method: 'POST' } ) ).headers.get( 'Allow' ), 'GET, HEAD' )
    assert.equal( ( await route( `/app-icon/${ hash }/96.webp`, missing ) ).status, 404 )
    assert.equal( calls, 0 )
    assert.equal( ( await route( imagePath, {} ) ).status, 404 )
    assert.equal( ( await route( imagePath, missing ) ).status, 404 )
    assert.equal( ( await route( imagePath, { ICONS: { fetch: () => new Response( 'unexpected' ) } } ) ).status, 502 )
    assert.equal( ( await route( imagePath, { ICONS: { fetch () { throw Error( 'offline' ) } } } ) ).status, 502 )
} )

test( 'limits public icon and map requests by Cloudflare client IP before fetching icons', async () => {
    const keys = []
    const ip = '192.0.2.12'
    const env = {
        ICONS: { fetch () { assert.fail( 'a throttled request reached the icons service' ) } },
        APP_ICON_RATE_LIMIT: { async limit ( { key } ) {
            keys.push( key )
            return { success: false }
        } }
    }
    for ( const path of [imagePath, mapPath] ) {
        const response = await route( path, env, { headers: { 'CF-Connecting-IP': ip } } )
        assert.equal( response.status, 429 )
        assert.equal( response.headers.get( 'Retry-After' ), '60' )
        assert.equal( response.headers.get( 'Cache-Control' ), 'no-store' )
    }
    assert.deepEqual( keys, [ip, ip] )
} )

test( 'serves a compact map from the approved manifest and subsets it for server-rendered lists', async () => {
    const calls = []
    const env = { ICONS: { fetch ( url ) {
        calls.push( url )
        return Response.json( { apps: [
            { slug: 'firefox', sha256: hash, name: 'Firefox' },
            { slug: 'slack', sha256: other },
            { slug: 'bad', sha256: '../asset' },
            { slug: 'bad/slug', sha256: other }
        ] } )
    } } }
    const subset = await appIconsForListings( env.ICONS, [
        { endpoint: '/app/firefox/' }, { endpoint: '/game/slack' }, { endpoint: '/app/missing' }
    ] )
    assert.deepEqual( subset, { firefox: hash } )
    const map = await route( mapPath, env )
    assert.equal( map.headers.get( 'Cache-Control' ), 'public, max-age=120' )
    assert.equal( map.headers.get( 'Cross-Origin-Resource-Policy' ), 'same-origin' )
    assert.deepEqual( await map.json(), { firefox: hash, slack: other } )
    assert.equal( ( await route( mapPath, env, { method: 'HEAD' } ) ).body, null )
    assert.deepEqual( calls, ['https://icons.internal/approved-manifest.json'] )
} )

test( 'renders without icons if the binding cannot provide an approved manifest', async () => {
    const listing = [{ endpoint: '/app/firefox' }]
    assert.deepEqual( await appIconsForListings( undefined, listing ), {} )
    assert.equal( ( await route( mapPath, {} ) ).status, 404 )
    for ( const fetch of [
        () => new Response( null, { status: 503 } ),
        () => new Response( 'bad JSON' ),
        () => Response.json( { invalid: [] } ),
        () => { throw Error( 'offline' ) }
    ] ) {
        const ICONS = { fetch }
        assert.deepEqual( await appIconsForListings( ICONS, listing ), {} )
        assert.equal( ( await route( mapPath, { ICONS } ) ).status, 503 )
    }
} )
