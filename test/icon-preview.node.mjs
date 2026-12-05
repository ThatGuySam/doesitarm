import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { registerHooks, syncBuiltinESMExports } from 'node:module'
import { test } from 'node:test'

import { handleIconPreview, hasIconPreviewAccess, isIconPreviewRequest } from '../helpers/icon-preview.js'

const origin = 'https://doesitarm.com'
const page = '/icon-preview'
const hash = 'a'.repeat( 64 )
const image = `${ page }/img/${ hash }/64.webp`
const key = 'fixture +;=%/é'
const encodedKey = encodeURIComponent( key )
const cookie = `icon_preview=${ encodedKey }`

function setup ( upstream = () => new Response( 'icon bytes', { headers: { 'Content-Type': 'image/webp' } } ) ) {
    const calls = []
    const env = {
        ICON_PREVIEW_KEY: key,
        ICONS: { fetch: url => {
            calls.push( new Request( url ) )
            return upstream()
        } }
    }
    const makeRequest = ( path, { method = 'GET', cookie: cookies, bindings = env } = {} ) => {
        const request = new Request( origin + path, { method, headers: cookies ? { Cookie: cookies } : {} } )
        return handleIconPreview( request, new URL( request.url ), bindings, () => {
            calls.push( request )
            return new Response( request.method === 'HEAD' ? null : 'preview page' )
        } )
    }
    return { calls, env, makeRequest }
}

test( 'matches preview routes without intercepting adjacent public paths', () => {
    for ( const path of [page, `${ page }/`, `${ page }/img`, image, `${ page }/img/invalid`] ) {
        assert.equal( isIconPreviewRequest( path ), true, path )
    }
    for ( const path of ['/', `${ page }-extra`, `${ page }/images`, '/apple-silicon-app-test', '/api/scan'] ) {
        assert.equal( isIconPreviewRequest( path ), false, path )
    }
} )

test( 'denies missing bindings, invalid credentials, and ambiguous cookies or keys', async () => {
    const { calls, env, makeRequest } = setup()
    for ( const [path, options] of [
        [page, {}],
        [image, {}],
        [page, { cookie: 'icon_preview=' }],
        [page, { cookie: 'icon_preview=%XX' }],
        [page, { cookie: 'icon_preview=wrong' }],
        [page, { cookie: `not_icon_preview=${ encodedKey }` }],
        [page, { cookie: `${ cookie }; icon_preview=wrong` }],
        [page, { cookie, bindings: { ...env, ICON_PREVIEW_KEY: '' } }],
        [page, { cookie, bindings: { ICON_PREVIEW_KEY: key } }],
        [`${ page }?key=${ encodedKey }`, { bindings: { ICON_PREVIEW_KEY: key } }],
        [`${ page }?key=${ encodedKey }`, { bindings: { ICONS: env.ICONS } }],
        [`${ page }?key=`, { cookie }],
        [`${ page }?key=wrong`, { cookie }],
        [`${ page }?key=${ encodedKey }&key=${ encodedKey }`, { cookie }],
        [image, { method: 'POST' }]
    ] ) {
        const response = await makeRequest( path, options )
        assert.equal( response.status, 404, path )
        assert.equal( response.headers.has( 'Set-Cookie' ), false )
        assert.equal( await response.text(), '' )
    }
    assert.deepEqual( calls, [] )
} )

test( 'uses constant-time comparison on fixed-length digests for cookies and keys', async t => {
    const compare = t.mock.method( crypto, 'timingSafeEqual' )
    syncBuiltinESMExports()
    try {
        const { env, makeRequest } = setup()
        assert.equal( hasIconPreviewAccess( new Request( origin + page, { headers: { Cookie: cookie } } ), env ), true )
        assert.equal( ( await makeRequest( `${ page }?key=short` ) ).status, 404 )
        assert.equal( compare.mock.callCount(), 2 )
        for ( const { arguments: digests } of compare.mock.calls ) {
            assert.deepEqual( digests.map( digest => digest.byteLength ), [32, 32] )
        }
    } finally {
        compare.mock.restore()
        syncBuiltinESMExports()
    }
} )

test( 'redeems a key on the same path, preserves other query parameters, and accepts the issued cookie', async () => {
    const { calls, makeRequest } = setup()
    for ( const path of [page, `${ page }/`, image] ) {
        const response = await makeRequest( `${ path }?key=${ encodedKey }&show=review` )
        assert.equal( response.status, 303 )
        assert.equal( response.headers.get( 'Location' ), `${ path }?show=review` )
        assert.equal( response.headers.get( 'Referrer-Policy' ), 'no-referrer' )
        assert.equal( response.headers.get( 'Set-Cookie' ), `${ cookie }; HttpOnly; Secure; SameSite=Strict; Path=${ page }; Max-Age=2592000` )
    }
    assert.deepEqual( calls, [] )

    const response = await makeRequest( page, { cookie: `other=1; ${ cookie }; end=2` } )
    assert.equal( response.status, 200 )
    assert.equal( await response.text(), 'preview page' )
    assert.equal( ( await makeRequest( `${ page }/`, { method: 'HEAD', cookie } ) ).body, null )
} )

test( 'allows only GET and HEAD on authenticated routes', async () => {
    const { calls, makeRequest } = setup()
    for ( const path of [page, image, `${ page }?key=${ encodedKey }`] ) {
        const response = await makeRequest( path, { method: 'POST', cookie } )
        assert.equal( response.status, 405 )
        assert.equal( response.headers.get( 'Allow' ), 'GET, HEAD' )
        assert.equal( response.headers.has( 'Set-Cookie' ), false )
    }
    assert.deepEqual( calls, [] )
} )

test( 'proxies only valid image paths as private WebP without forwarding request metadata', async () => {
    const { calls, makeRequest } = setup()
    for ( const size of [32, 64, 128] ) {
        const response = await makeRequest( `${ page }/img/${ hash }/${ size }.webp?extra=1`, { cookie } )
        assert.equal( response.status, 200 )
        assert.equal( response.headers.get( 'Content-Type' ), 'image/webp' )
        assert.equal( response.headers.get( 'Cache-Control' ), 'private, max-age=86400' )
        assert.equal( response.headers.get( 'Vary' ), 'Cookie' )
        assert.equal( await response.text(), 'icon bytes' )
        const forwarded = calls.at( -1 )
        assert.equal( forwarded.url, `https://icons.internal/icon/${ hash }/${ size }.webp` )
        assert.equal( forwarded.method, 'GET' )
        assert.equal( forwarded.headers.has( 'Cookie' ), false )
    }
    const head = await makeRequest( image, { method: 'HEAD', cookie } )
    assert.equal( head.status, 200 )
    assert.equal( head.headers.get( 'Content-Type' ), 'image/webp' )
    assert.equal( head.body, null )
    assert.equal( calls.at( -1 ).method, 'GET' )

    for ( const path of [
        `${ page }/img`, `${ page }/img/${ hash.slice( 1 ) }/64.webp`, `${ page }/img/${ hash.toUpperCase() }/64.webp`,
        `${ page }/img/${ hash }/16.webp`, `${ page }/img/${ hash }/64.png`, `${ image }/`, `${ image}%2F`
    ] ) {
        assert.equal( ( await makeRequest( path, { cookie } ) ).status, 404, path )
    }
    assert.equal( calls.length, 4 )
} )

test( 'maps upstream misses and failures to empty, non-cacheable responses', async () => {
    for ( const [upstream, status] of [
        [() => new Response( 'missing', { status: 404 } ), 404],
        [() => new Response( 'error', { status: 500 } ), 502],
        [() => new Response( '<html>unexpected</html>' ), 502],
        [() => { throw new Error( 'Service unavailable' ) }, 502]
    ] ) {
        const { makeRequest } = setup( upstream )
        const response = await makeRequest( image, { cookie } )
        assert.equal( response.status, status )
        assert.equal( response.headers.has( 'Cache-Control' ), false )
        assert.equal( await response.text(), '' )
    }
} )

test( 'the frontend gates before the scanner fast path and applies the cache and robots headers', async () => {
    const astroStub = `data:text/javascript,${ encodeURIComponent( `export function handle (request) {
        return new Response(new URL(request.url).pathname, { headers: {
            'Cache-Control': 'public, max-age=3600', 'Age': '999', 'CF-Cache-Status': 'HIT'
        } })
    }` ) }`
    const hook = registerHooks( {
        resolve ( specifier, context, next ) {
            if ( specifier === '@astrojs/cloudflare/handler' ) return { shortCircuit: true, url: astroStub }
            return next( specifier, context )
        }
    } )
    const { default: frontend } = await import( '../workers/frontend/index.js' ).finally( () => hook.deregister() )
    const { env } = setup()

    for ( const [path, requestCookie, status, cache] of [
        [page, '', 404, 'no-store'],
        [`${ page }?key=${ encodedKey }`, '', 303, 'no-store'],
        [page, cookie, 200, 'no-store'],
        [image, '', 404, 'no-store'],
        [image, cookie, 200, 'private, max-age=86400'],
        [`${ page }/img/invalid`, cookie, 404, 'no-store']
    ] ) {
        const response = await frontend.fetch( new Request( origin + path, { headers: { Cookie: requestCookie } } ), env, {} )
        assert.equal( response.status, status, path )
        assert.equal( response.headers.get( 'Cache-Control' ), cache )
        assert.equal( response.headers.get( 'Cloudflare-CDN-Cache-Control' ), 'no-store' )
        assert.equal( response.headers.get( 'X-Robots-Tag' ), 'noindex, nofollow' )
        assert.equal( response.headers.has( 'Age' ), false )
        assert.equal( response.headers.has( 'CF-Cache-Status' ), false )
    }

    for ( const path of ['/', `${ page }-extra`, '/apple-silicon-app-test'] ) {
        const response = await frontend.fetch( new Request( origin + path ), env, {} )
        assert.equal( await response.text(), path )
        assert.equal( response.headers.get( 'Cache-Control' ), 'public, max-age=3600' )
        assert.equal( response.headers.has( 'X-Robots-Tag' ), false )
    }
} )
