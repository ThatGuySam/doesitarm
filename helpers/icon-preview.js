import { createHash, timingSafeEqual } from 'node:crypto'

export const iconPreviewPath = '/icon-preview'
export const iconPreviewImageBase = `${ iconPreviewPath }/img`
export const iconPreviewHashPattern = /^[a-f0-9]{64}$/

const cookieName = 'icon_preview'
const cookieMaxAge = 30 * 24 * 60 * 60
const imagePathPattern = /^\/icon-preview\/img\/([a-f0-9]{64})\/(32|64|128)\.webp$/

export function isIconPreviewPage ( pathname ) {
    return pathname === iconPreviewPath || pathname === `${ iconPreviewPath }/`
}

export function isIconPreviewRequest ( pathname ) {
    return isIconPreviewPage( pathname ) || pathname === iconPreviewImageBase || pathname.startsWith( `${ iconPreviewImageBase }/` )
}

function notFound () {
    return new Response( null, { status: 404 } )
}

function sameKey ( value, secret ) {
    // Hash both inputs so the constant-time comparison always receives equal-length buffers.
    const digest = input => createHash( 'sha256' ).update( input ).digest()
    return timingSafeEqual( digest( value ), digest( secret ) )
}

function readPreviewCookie ( request ) {
    const prefix = `${ cookieName }=`
    const matches = ( request.headers.get( 'Cookie' ) ?? '' ).split( ';' )
        .map( part => part.trim() )
        .filter( part => part.startsWith( prefix ) )

    if ( matches.length !== 1 ) return null
    try {
        return decodeURIComponent( matches[0].slice( prefix.length ) )
    } catch {
        return null
    }
}

export function hasIconPreviewAccess ( request, env ) {
    if ( !env?.ICON_PREVIEW_KEY || !env.ICONS?.fetch ) return false
    const cookie = readPreviewCookie( request )
    return cookie !== null && sameKey( cookie, env.ICON_PREVIEW_KEY )
}

async function fetchImage ( request, icons, hash, size ) {
    const upstream = await icons.fetch( `https://icons.internal/icon/${ hash }/${ size }.webp` )
    if ( upstream.status !== 200 || upstream.headers.get( 'Content-Type' ) !== 'image/webp' || request.method === 'HEAD' ) {
        await upstream.body?.cancel()
    }
    if ( upstream.status === 404 ) return notFound()
    if ( upstream.status !== 200 || upstream.headers.get( 'Content-Type' ) !== 'image/webp' ) {
        return new Response( null, { status: 502 } )
    }

    return new Response( request.method === 'HEAD' ? null : upstream.body, { headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=86400',
        Vary: 'Cookie'
    } } )
}

export async function handleIconPreview ( request, url, env, renderPage ) {
    if ( !env.ICON_PREVIEW_KEY || !env.ICONS?.fetch ) return notFound()

    const page = isIconPreviewPage( url.pathname )
    const image = imagePathPattern.exec( url.pathname )
    if ( !page && !image ) return notFound()

    const keys = url.searchParams.getAll( 'key' )
    if ( keys.length && ( keys.length !== 1 || !sameKey( keys[0], env.ICON_PREVIEW_KEY ) ) ) return notFound()
    if ( !keys.length && !hasIconPreviewAccess( request, env ) ) return notFound()

    if ( request.method !== 'GET' && request.method !== 'HEAD' ) {
        return new Response( null, { status: 405, headers: { Allow: 'GET, HEAD' } } )
    }
    if ( keys.length ) {
        url.searchParams.delete( 'key' )
        return new Response( null, { status: 303, headers: {
            Location: `${ url.pathname }${ url.search }`,
            'Referrer-Policy': 'no-referrer',
            'Set-Cookie': `${ cookieName }=${ encodeURIComponent( env.ICON_PREVIEW_KEY ) }; HttpOnly; Secure; SameSite=Strict; Path=${ iconPreviewPath }; Max-Age=${ cookieMaxAge }`
        } } )
    }

    try {
        return page ? await renderPage() : await fetchImage( request, env.ICONS, image[1], image[2] )
    } catch {
        return new Response( null, { status: 502 } )
    }
}
