import { pluginRecords, pluginVendors } from './catalog.mjs'
import { browsePageLinks, browsePath, normalizePluginSort } from './browse-state.mjs'
import { legacyQuery, parseQuery, searchRecords, serializeQuery } from './search.mjs'

export const pageSize = 24

export { browsePath }

/**
 * Resolve a directory request into initial state for the search component.
 * Returns { redirect } for legacy or unnormalized URLs and null for invalid ones.
 */
export function browsePlugins (search, pathPage) {
    const sort = normalizePluginSort(search.get('sort'))
    const legacyKeys = ['format', 'arch', 'vendor', 'page']
    if (legacyKeys.some(key => search.has(key))) {
        const query = legacyQuery(search, pluginVendors)
        const pageText = search.get('page')
        if (query === null || (pageText !== null && !/^[1-9]\d*$/.test(pageText))) return null
        if (pageText && Number(pageText) > 1 && !query) return { redirect: browsePath(Number(pageText), '', sort) }
        return { redirect: browsePath(1, query, sort) }
    }

    const rawQuery = search.get('q') ?? ''
    const state = parseQuery(rawQuery, { vendors: pluginVendors })
    const query = serializeQuery(state)
    const hasQuery = query.length > 0
    if (hasQuery && pathPage !== undefined) return { redirect: browsePath(1, query, sort) }
    if (search.has('q') && !hasQuery) return { redirect: browsePath(1, '', sort) }

    const pageText = pathPage ?? '1'
    if (!/^[1-9]\d*$/.test(pageText)) return null
    const page = Number(pageText)
    const pageCount = Math.max(1, Math.ceil(pluginRecords.length / pageSize))
    if (page > pageCount) return null
    if (pathPage !== undefined && page === 1) return { redirect: browsePath(1, '', sort) }

    const results = searchRecords(pluginRecords, { ...state, sort })
    return {
        pathname: browsePath(page, query, sort),
        query,
        sort,
        hasQuery,
        page,
        pageCount,
        total: results.length,
        pageSize,
        ...browsePageLinks(page, hasQuery ? 1 : pageCount, sort),
        products: hasQuery ? results : results.slice((page - 1) * pageSize, page * pageSize)
    }
}
