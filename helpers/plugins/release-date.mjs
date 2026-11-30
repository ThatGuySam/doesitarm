const options = { timeZone: 'UTC', month: 'short', year: 'numeric' }
const month = new Intl.DateTimeFormat('en-US', options)
const day = new Intl.DateTimeFormat('en-US', { ...options, day: 'numeric' })

export function formatReleaseDate (releasedOn, includeDay = false) {
    return (includeDay ? day : month).format(new Date(releasedOn))
}
