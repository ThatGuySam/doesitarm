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
    const listings = new Map()
    for ( const app of video.appLinks ?? [] ) {
        if ( !app.status ) continue
        const name = app.name.trim().toLowerCase()
        const current = listings.get( name )
        if ( !current || (app.endpoint.startsWith( '/game/' ) && !current.endpoint.startsWith( '/game/' )) ) {
            listings.set( name, app )
        }
    }

    return Array.from( listings.values(), app => {
        const updated = Date.parse( app.listingUpdated )
        const date = Number.isFinite( updated ) ? new Date( updated ) : null
        return {
            name: app.name,
            endpoint: app.endpoint,
            statusLabel: statusLabels.get( app.status ) ?? 'Support unknown',
            date: date?.toISOString().slice( 0, 10 ),
            dateLabel: date ? dateFormatter.format( date ) : null
        }
    } )
}
