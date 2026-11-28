const statusLabels = new Map( [
    ['native', 'Native Apple Silicon support'],
    ['rosetta', 'Runs via Rosetta 2'],
    ['no-in-progress', 'Support in progress'],
    ['no', 'Unsupported'],
    ['unreported', 'Support unreported'],
    ['unknown', 'Support unknown']
] )
const dateFormatter = new Intl.DateTimeFormat( 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
} )

export function videoCompatibility ( video ) {
    const uploaded = Date.parse( video.lastUpdated?.raw )
    return ( video.appLinks ?? [] ).filter( app => app.status ).map( app => {
        const updated = Date.parse( app.lastUpdated )
        const date = Number.isFinite( updated ) ? new Date( updated ) : null
        return {
            name: app.name,
            endpoint: app.endpoint,
            statusLabel: statusLabels.get( app.status ) ?? 'Support unknown',
            date: date?.toISOString().slice( 0, 10 ),
            dateLabel: date ? dateFormatter.format( date ) : 'Update date unavailable',
            changed: updated > uploaded
        }
    } )
}
