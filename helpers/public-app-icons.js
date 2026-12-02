import { appIconBase, appIconHashPattern, appIconMapPath, appIconSlug } from './app-icon-paths.js'

const imagePath = /^\/app-icon\/([a-f0-9]{64})\/(32|64|128)\.webp$/
const manifestCache = new WeakMap()
const manifestMaxAge = 120
const iconOrigin = 'https://icons.internal'
const rateLimitRetryAfter = '60'

async function loadIconMap ( icons ) {
    if ( !icons?.fetch ) return null
    const cached = manifestCache.get( icons )
    if ( cached?.expires > Date.now() ) return cached.map

    try {
        const response = await icons.fetch( `${ iconOrigin }/approved-manifest.json` )
        if ( !response.ok ) {
            await response.body?.cancel()
            return null
        }

        const { apps } = await response.json()
        if ( !Array.isArray( apps ) ) return null
        const map = Object.create( null )
        for ( const app of apps ) {
            if ( typeof app?.slug === 'string' && appIconSlug( `/app/${ app.slug }` ) === app.slug &&
                typeof app.sha256 === 'string' && appIconHashPattern.test( app.sha256 ) ) {
                map[app.slug] = app.sha256
            }
        }

        manifestCache.set( icons, { map, expires: Date.now() + manifestMaxAge * 1000 } )
        return map
    } catch {
        return null
    }
}

export async function appIconsForListings ( icons, listings ) {
    const slugs = listings.map( listing => appIconSlug( listing.endpoint ) ).filter( Boolean )
    if ( slugs.length === 0 ) return {}

    const map = await loadIconMap( icons )
    return Object.fromEntries( slugs.filter( slug => map?.[slug] ).map( slug => [slug, map[slug]] ) )
}

export function isPublicAppIconRequest ( pathname ) {
    return pathname === appIconMapPath || pathname === appIconBase || pathname.startsWith( `${ appIconBase }/` )
}

function allowedSource ( request, url ) {
    if ( request.headers.get( 'Sec-Fetch-Site' ) === 'cross-site' ) return false
    const referer = request.headers.get( 'Referer' )
    if ( referer === null ) return true

    try {
        return new URL( referer ).host === url.host
    } catch {
        return false
    }
}

function iconHeaders ( cacheControl = 'no-store' ) {
    return {
        'Cache-Control': cacheControl,
        'Cloudflare-CDN-Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Robots-Tag': 'noindex',
        Vary: 'Sec-Fetch-Site, Referer'
    }
}

export async function handlePublicAppIcon ( request, url, { ICONS, APP_ICON_RATE_LIMIT } ) {
    const error = ( status, headers ) => new Response( null, { status, headers: { ...iconHeaders(), ...headers } } )
    if ( !allowedSource( request, url ) ) return error( 403 )

    const head = request.method === 'HEAD'
    if ( request.method !== 'GET' && !head ) return error( 405, { Allow: 'GET, HEAD' } )

    const mapRequest = url.pathname === appIconMapPath
    const match = imagePath.exec( url.pathname )
    if ( ( !mapRequest && !match ) || !ICONS?.fetch ) return error( 404 )

    const ip = request.headers.get( 'CF-Connecting-IP' )
    if ( APP_ICON_RATE_LIMIT && ip ) {
        try {
            const { success } = await APP_ICON_RATE_LIMIT.limit( { key: ip } )
            if ( !success ) return error( 429, { 'Retry-After': rateLimitRetryAfter } )
        } catch {
            return error( 503 )
        }
    }

    if ( mapRequest ) {
        const map = await loadIconMap( ICONS )
        if ( !map ) return error( 503 )
        return new Response( head ? null : JSON.stringify( map ), { headers: {
            ...iconHeaders( `public, max-age=${ manifestMaxAge }` ),
            'Content-Type': 'application/json'
        } } )
    }

    const [, hash, size] = match
    try {
        const upstream = await ICONS.fetch( `${ iconOrigin }/approved-icon/${ hash }/${ size }.webp`, { method: request.method } )
        if ( head || upstream.status !== 200 || upstream.headers.get( 'Content-Type' ) !== 'image/webp' ) {
            await upstream.body?.cancel()
        }
        if ( upstream.status === 404 ) return error( 404 )
        if ( upstream.status !== 200 || upstream.headers.get( 'Content-Type' ) !== 'image/webp' ) return error( 502 )
        return new Response( head ? null : upstream.body, { headers: {
            ...iconHeaders( 'public, max-age=31536000, immutable' ),
            'Content-Type': 'image/webp'
        } } )
    } catch {
        return error( 502 )
    }
}
