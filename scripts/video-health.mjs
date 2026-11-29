export const compatibilityWatchPath = '/tv/autocad-2024-native-support-for-macbooks-with-m1-m2-processors-i-kofpow86xoq'

export function hasVideoCompatibilityPanel ( html ) {
    return /<section\b[^>]*\sdata-video-compatibility(?=[\s=>])/iu.test( html )
}

export async function verifyVideoLinkStatuses ( apiHost ) {
    async function getPage ( number ) {
        const url = new URL( `/api/kind/tv/${number}.json`, apiHost )
        const response = await fetch( url, { signal: AbortSignal.timeout( 15_000 ) } )
        if ( !response.ok ) throw new Error( `${url} returned ${response.status}` )

        const page = await response.json()
        const links = page.items.flatMap( video => video.appLinks ?? [] )
        if ( links.some( link => !link.status ) ) {
            throw new Error( `${url} is missing verified video link statuses` )
        }
        return { page, count: links.length }
    }

    const { page, count } = await getPage( 1 )
    const pageCount = Math.ceil( page.summary.total / page.items.length )
    if ( !Number.isSafeInteger( pageCount ) || pageCount < 1 ) {
        throw new Error( 'TV API has invalid pagination' )
    }

    let linkCount = count
    for ( let start = 2; start <= pageCount; start += 8 ) {
        const results = await Promise.all( Array.from(
            { length: Math.min( 8, pageCount - start + 1 ) }, ( _, index ) => getPage( start + index )
        ) )
        linkCount += results.reduce( ( sum, result ) => sum + result.count, 0 )
    }
    if ( linkCount === 0 ) throw new Error( 'TV API is missing verified video link statuses' )
}
