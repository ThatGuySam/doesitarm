import { directoryPath, pluginRecords, pluginVendors } from './catalog.mjs'
import { legacyQuery, parseQuery, searchRecords, serializeQuery } from './search.mjs'

export const pageSize = 24

export function browsePath (page = 1, query = '') {
    if (query) return `${directoryPath}?q=${encodeURIComponent(query).replace(/%20/g, '+')}`
    return page === 1 ? directoryPath : `${directoryPath}/page/${page}`
}

/**
 * Resolve a directory request into initial state for the search component.
 * Returns { redirect } for legacy or unnormalized URLs and null for invalid ones.
 */
export function browsePlugins (search, pathPage) {
    const legacyKeys = ['format', 'arch', 'vendor', 'page']
    if (legacyKeys.some(key => search.has(key))) {
        const query = legacyQuery(search, pluginVendors)
        const pageText = search.get('page')
        if (query === null || (pageText !== null && !/^[1-9]\d*$/.test(pageText))) return null
        if (pageText && Number(pageText) > 1 && !query) return { redirect: browsePath(Number(pageText)) }
        return { redirect: browsePath(1, query) }
    }

    const rawQuery = search.get('q') ?? ''
    const state = parseQuery(rawQuery, { vendors: pluginVendors })
    const query = serializeQuery(state)
    const hasQuery = query.length > 0
    if (hasQuery && pathPage !== undefined) return { redirect: browsePath(1, query) }
    if (search.has('q') && !hasQuery) return { redirect: directoryPath }

    const pageText = pathPage ?? '1'
    if (!/^[1-9]\d*$/.test(pageText)) return null
    const page = Number(pageText)
    const pageCount = Math.max(1, Math.ceil(pluginRecords.length / pageSize))
    if (page > pageCount) return null
    if (pathPage !== undefined && page === 1) return { redirect: directoryPath }

    const results = hasQuery ? searchRecords(pluginRecords, state) : pluginRecords
    return {
        pathname: browsePath(page, query),
        query,
        hasQuery,
        page,
        pageCount,
        total: results.length,
        pageSize,
        previousPage: !hasQuery && page > 1 ? browsePath(page - 1) : null,
        nextPage: !hasQuery && page < pageCount ? browsePath(page + 1) : null,
        products: hasQuery ? results : pluginRecords.slice((page - 1) * pageSize, page * pageSize)
    }
}
