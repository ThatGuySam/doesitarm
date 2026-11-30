export const directoryPath = '/audio-plugins'
export const defaultPluginSort = 'recent'

export function normalizePluginSort (value) {
    return value === 'az' ? 'az' : defaultPluginSort
}

export function browsePath (page = 1, query = '', sort = defaultPluginSort) {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (sort === 'az') params.set('sort', sort)
    const pathname = query || page === 1 ? directoryPath : `${directoryPath}/page/${page}`
    return params.size ? `${pathname}?${params}` : pathname
}

export function browsePageLinks (page, pageCount, sort) {
    return {
        previousPage: page > 1 ? browsePath(page - 1, '', sort) : null,
        nextPage: page < pageCount ? browsePath(page + 1, '', sort) : null
    }
}
