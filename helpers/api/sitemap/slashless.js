// Index routes that the site 301s from the trailing-slash form to the slashless one
export const slashlessIndexPaths = new Set([ '/audio-plugins/' ])

export function normalizeAstroPageUrlPath ( urlPath ) {
    return slashlessIndexPaths.has( urlPath ) ? urlPath.slice( 0, -1 ) : urlPath
}

// Rewrites <loc> entries for those routes in downloaded sitemap XML
export function removeTrailingSlashesFromIndexUrls ( sitemapXml ) {
    return sitemapXml.replace( /<loc>([^<]*)<\/loc>/gu, ( match, loc ) => {
        let url

        try {
            url = new URL( loc )
        } catch {
            return match
        }

        if ( !slashlessIndexPaths.has( url.pathname ) ) return match

        url.pathname = normalizeAstroPageUrlPath( url.pathname )

        return `<loc>${ url.href }</loc>`
    })
}
