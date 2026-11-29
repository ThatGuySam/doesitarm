import { describe, expect, it } from 'vitest'

import { buildVideoListingFromFetchedVideo } from '~/helpers/build-video-list.js'
import { byTimeThenNull } from '~/helpers/sort-list.js'

// Shape of an entry newly extracted by the doesitarm-youtube snapshot Worker
function snapshotVideo ( { id, title, publishedAt, tags = [] } ) {
    const thumbnail = ( name, width, height ) => ({ url: `https://i.ytimg.com/vi/${ id }/${ name }.jpg`, width, height })

    return {
        title,
        description: 'Testing the new Mac.',
        timestamps: [],
        tags,
        rawData: {
            kind: 'youtube#playlistItem',
            snippet: {
                publishedAt,
                channelId: 'UCchannel',
                title,
                description: 'Testing the new Mac.',
                thumbnails: {
                    default: thumbnail( 'default', 120, 90 ),
                    medium: thumbnail( 'mqdefault', 320, 180 ),
                    high: thumbnail( 'hqdefault', 480, 360 ),
                    standard: thumbnail( 'sddefault', 640, 480 )
                },
                channelTitle: 'Playlist Owner',
                playlistId: 'PLexample00000',
                position: 0,
                resourceId: { kind: 'youtube#video', videoId: id }
            },
            contentDetails: { videoId: id, videoPublishedAt: publishedAt }
        }
    }
}

describe( 'video listings from the snapshot Worker', () => {
    it( 'builds a listing with date, thumbnail and source tags', async () => {
        const listing = await buildVideoListingFromFetchedVideo(
            snapshotVideo({ id: 'abcdefghijk', title: 'Cyberpunk 2077 — MacBook Pro M5', publishedAt: '2026-11-26T00:00:00Z', tags: [ 'benchmark' ] }),
            'abcdefghijk',
            []
        )

        expect( listing.lastUpdated.raw ).toBe( '2026-11-26T00:00:00Z' )
        expect( listing.lastUpdated.timestamp ).toBe( Date.parse( '2026-11-26T00:00:00Z' ) )
        expect( listing.tags ).toContain( 'benchmark' )
        expect( listing.thumbnail.src ).toBe( 'https://i.ytimg.com/vi/abcdefghijk/default.jpg' )
        expect( listing.thumbnail.srcset ).toContain( 'sddefault.jpg 640w' )
        expect( listing.channel ).toEqual({ name: 'Playlist Owner', id: 'UCchannel' })
    } )

    it( 'sorts new snapshot videos ahead of old ones', async () => {
        const entries = [
            [ 'old00000000', snapshotVideo({ id: 'old00000000', title: 'M1 Mac test', publishedAt: '2023-01-18T15:00:00Z' }) ],
            [ 'new00000000', snapshotVideo({ id: 'new00000000', title: 'M6 Mac mini test', publishedAt: '2026-11-26T00:00:00Z' }) ],
            [ 'mid00000000', snapshotVideo({ id: 'mid00000000', title: 'M4 Mac mini test', publishedAt: '2025-03-01T00:00:00Z' }) ]
        ]

        const listings = await Promise.all( entries.map( ( [ id, video ] ) => buildVideoListingFromFetchedVideo( video, id, [] ) ) )

        expect( listings.sort( byTimeThenNull ).map( listing => listing.id ) ).toEqual([ 'new00000000', 'mid00000000', 'old00000000' ])
    } )
} )

it( 'uses the mobile status for a video explicitly linked to a same-name iPhone/iPad build', () => {
    const desktop = { name: 'Example Video App', endpoint: '/app/example-video-app', status: 'native', category: { slug: 'uncategorized' } }
    const mobile = { ...desktop, endpoint: '/app/example-video-app-ios', platform: 'ios', status: 'ios-runs' }
    const video = snapshotVideo( { id: 'abcdefghijk', title: desktop.name, publishedAt: '2026-11-26T00:00:00Z' } )

    const explicit = buildVideoListingFromFetchedVideo( video, 'abcdefghijk', [desktop, mobile], new Set( [mobile.endpoint] ) )
    expect( explicit.appLinks ).toEqual( [{
        name: mobile.name, endpoint: mobile.endpoint, status: 'ios-runs', platform: 'ios', lastUpdated: null
    }] )

    const inferred = buildVideoListingFromFetchedVideo( video, 'abcdefghijk', [desktop, mobile] )
    expect( inferred.appLinks.map( link => link.endpoint ) ).toEqual( [desktop.endpoint] )
} )

it( 'links a PlayCover benchmark to the iPhone/iPad build and keeps it on both benchmark pages', async () => {
    const { addIosListings } = await import( '~/helpers/build-ios-listings.js' )
    const { videosRelatedToApp } = await import( '~/helpers/related.js' )
    const genshin = { name: 'Genshin Impact', endpoint: '/app/genshin-impact', status: 'no', category: { slug: 'uncategorized' } }
    const { apps: [mac, ios] } = addIosListings( [genshin], [], [{
        name: genshin.name, slug: 'genshin-impact-ios', macEndpoint: genshin.endpoint,
        status: 'ios-not-available', checkedAt: '2026-11-29'
    }] )
    const id = '4PZ7dkLWqb0'
    const data = snapshotVideo( { id, title: 'Genshin Impact – Native ARM (PlayCover)', publishedAt: '2022-04-01T00:00:00Z' } )
    const video = buildVideoListingFromFetchedVideo( data, id, [mac, ios], new Set( [mac.endpoint] ) )

    expect( video.appLinks ).toEqual( [expect.objectContaining( {
        endpoint: ios.endpoint, platform: 'ios', status: 'ios-not-available'
    } )] )
    expect( videosRelatedToApp( mac, [video] ) ).toEqual( [video] )
    expect( videosRelatedToApp( ios, [video] ) ).toEqual( [video] )
} )
