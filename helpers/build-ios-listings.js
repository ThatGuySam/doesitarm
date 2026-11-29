import iosListings from '../data/ios-listings.json' with { type: 'json' }
import { iosCompatibilityLabels } from './ios-compatibility.js'

export function addIosListings ( apps, games, entries = iosListings ) {
    const byEndpoint = new Map( [...apps, ...games].map( listing => [listing.endpoint, listing] ) )
    const versionsByMac = new Map()

    const mobileApps = entries.map( entry => {
        const { slug, name, macEndpoint, status, appStoreUrl, checkedAt, note, storeLabel, relatedTitle } = entry
        const endpoint = `/app/${ slug }`
        const mac = byEndpoint.get( macEndpoint )

        if ( !/^[a-z0-9]+(?:-[a-z0-9]+)*-ios$/.test( slug ) || byEndpoint.has( endpoint ) ) {
            throw new Error( `Invalid or duplicate iPhone/iPad listing ${ endpoint }` )
        }
        if ( !mac || mac.platform === 'ios' ) {
            throw new Error( `Missing Mac listing ${ macEndpoint } for ${ endpoint }` )
        }
        if ( !Object.hasOwn( iosCompatibilityLabels, status ) ) {
            throw new Error( `Invalid iPhone/iPad status ${ status } for ${ endpoint }` )
        }

        const listing = {
            name, slug, endpoint, status,
            platform: 'ios',
            text: iosCompatibilityLabels[status],
            category: mac.category.slug === 'games' ? { slug: 'uncategorized' } : mac.category,
            listingUpdated: checkedAt,
            lastUpdated: { raw: checkedAt, timestamp: Date.parse( checkedAt ) },
            macVersion: { name: mac.name, endpoint: mac.endpoint, relatedTitle },
            iosAvailability: { appStoreUrl, storeLabel, note }
        }

        const versions = versionsByMac.get( macEndpoint ) ?? []
        versions.push( { name, endpoint, status, relatedTitle } )
        versionsByMac.set( macEndpoint, versions )
        byEndpoint.set( endpoint, listing )
        return listing
    } )

    const withIosVersions = listing => versionsByMac.has( listing.endpoint )
        ? { ...listing, iosVersions: versionsByMac.get( listing.endpoint ) }
        : listing

    return {
        apps: [...apps.map( withIosVersions ), ...mobileApps],
        games: games.map( withIosVersions )
    }
}
