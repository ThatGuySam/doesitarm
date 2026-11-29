import { defineMiddleware } from 'astro:middleware'

import {
    getGoneResponse,
    getRedirectRule,
    isProductionHostname
} from './middleware-rules.js'

// Content redirects ported from netlify.toml — the runtime getNetlifyRedirect
// path can't read the file on workerd, so apply them here, in a request handler
// (legal), for every route. Both Astro adapters also use the listing redirects.
export const onRequest = defineMiddleware( async ( context, next ) => {
    const gone = getGoneResponse( context.url.pathname )
    if ( gone ) return gone

    const rule = getRedirectRule( context.url.pathname )
    if ( rule ) {
        const keepSearch = rule.to.startsWith( '/audio-plugins' ) || rule.to.startsWith( '/plugin/' )

        return context.redirect( keepSearch ? `${ rule.to }${ context.url.search }` : rule.to, rule.status )
    }

    const response = await next()

    // Preview, workers.dev, Netlify preview, and local hosts must not compete
    // with the canonical production domain in search.
    if ( !isProductionHostname( context.url.hostname ) ) {
        try {
            response.headers.set( 'X-Robots-Tag', 'noindex, nofollow' )
        } catch {}
    }

    return response
} )
