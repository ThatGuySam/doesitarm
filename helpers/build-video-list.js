import fs from 'fs-extra'

import { fuzzyMatchesWholeWord } from './matching.js'
import { byTimeThenNull } from './sort-list.js'
import { getVideoEndpoint } from './app-derived.js'
import parseDate from './parse-date'
import { makeSlug } from './slug.js'
import { youtubeVideoPath } from '~/helpers/api/youtube/build.js'
import { createVideoAppSelector } from './video-metadata/classify.js'
import overrides from './video-metadata/overrides.json' with { type: 'json' }


const inTimestamps = ( name, video ) => {
    // If this is empty
    // then reutrn false
    if ( video.timestamps.length === 0 ) return false

    for ( const timestamp of video.timestamps ) {
        if ( fuzzyMatchesWholeWord(name, timestamp.fullText ) ) return true
    }

    return false
}

const videoFeaturesApp = function (app, video) {
    const appFuzzyName = app.name.toLowerCase()

    if ( fuzzyMatchesWholeWord(appFuzzyName, video.title ) ) return true

    if ( inTimestamps(appFuzzyName, video) ) return true

    if ( fuzzyMatchesWholeWord(appFuzzyName, video.description ) ) return true

    return false
}

export function makeVideoSlug ( title, videoId ) {
    return makeSlug( `${ title }-i-${ videoId }` )
}

const generateVideoTags = function ( video ) {
    const tags = {
        'benchmark': {
            relatedWords: [
                'benchmarks',
                'comparison',
                'speed test',
                'bench mark',
                'bench marks'
            ]
        },
        'performance': {
            relatedWords: [
                'speed'
            ]
        }
    }

    const videoTags = new Set()

    video.tags.forEach( tag => {
        videoTags.add(tag)
    })

    // Match tags against video titles and descriptions
    for (const tagKey in tags) {

        // Skip if this video already has this tag
        // then skip it
        if (videoTags.has(tagKey)) continue

        const matchingWords = [
            tagKey,
            ...tags[tagKey].relatedWords
        ]

        for (const tagWord of matchingWords) {

            // Skip if this video already has this tag
            // then stop this loop
            if (videoTags.has(tagKey)) break

            // Check title
            if (fuzzyMatchesWholeWord( tagWord, video.title )) {
                videoTags.add(tagKey)

                // console.log(video.title, 'has', tagKey, 'tag')

                // We're done since the tag matched for the title
                continue
            }

            // Check description
            if (fuzzyMatchesWholeWord( tagWord, video.description )) {
                videoTags.add(tagKey)

                // console.log(video.title, 'has', tagKey, 'tag')
            }
        }
    }

    return videoTags
}

const makeThumbnailData = function ( thumbnails, widthLimit = null ) {

    const thumbnailEntries = Object.entries( thumbnails )
    const srcsetArray = []

    let maxWidth = 0

    thumbnailEntries.forEach(([thumbnailKey, thumbnail]) => {
        if ( widthLimit !== null &&  widthLimit < thumbnail.width) return

        // If this width is more than known maxWidth
        // then set maxWidth
        if (thumbnail.width > maxWidth) maxWidth = thumbnail.width

        // Add this width to our srcset
        srcsetArray.push(`${thumbnail.url} ${thumbnail.width}w`)
    })


    const sizes = `(max-width: ${maxWidth}px) 100vw, ${maxWidth}px`
    const srcset = srcsetArray.join(', ')
    const src = thumbnails.default.url

    // console.log('srcsetArray', srcsetArray)

    return {
        sizes,
        srcset,
        src
    }
}

export async function buildVideoListingFromFetchedVideo ( fetchedVideo, videoId, applist, selector ) {

    // Skip private videos
    if (fetchedVideo.title === 'Private video') return

    // Skip deleted videos
    if (fetchedVideo.title === 'Deleted video') return

    // Build video slug
    const slug = makeVideoSlug( fetchedVideo.title, videoId )

    const appLinks = []
    // Generate new tag set based on api data
    const tags = generateVideoTags(fetchedVideo)

    const selected = await selector?.select( fetchedVideo, videoId ) ?? null
    const { allow = [], deny = [] } = Object.hasOwn( overrides, videoId ) ? overrides[videoId] : {}

    for ( const app of applist ) {
        if ( deny.includes( app.endpoint ) ) continue
        const verified = allow.includes( app.endpoint ) || selected?.has( app.endpoint )
        if ( !verified && ( selected !== null || !videoFeaturesApp( app, fetchedVideo ) ) ) continue

        appLinks.push({
            name: app.name,
            endpoint: app.endpoint,
            ...(verified ? { status: app.status || 'unknown', lastUpdated: app.lastUpdated?.raw ?? null } : {})
        })
        tags.add( app.category.slug )
    }

    // console.log('fetchedVideo.rawData.snippet', fetchedVideo.rawData.snippet)

    const lastUpdated = {
        raw: fetchedVideo.rawData.snippet.publishedAt,
        timestamp: parseDate(fetchedVideo.rawData.snippet.publishedAt).timestamp,
    }

    // console.log('fetchedVideo.thumbnails', fetchedVideo.thumbnails)

    return {
        name: fetchedVideo.title,
        id: videoId,
        lastUpdated,
        appLinks,
        slug,
        channel: {
            name: fetchedVideo.rawData.snippet.channelTitle,
            id: fetchedVideo.rawData.snippet.channelId
        },
        // Convert tags set into array
        tags: Array.from(tags),
        timestamps: fetchedVideo.timestamps,
        // thumbnails: fetchedVideo.rawData.snippet.thumbnails,
        thumbnail: makeThumbnailData( fetchedVideo.rawData.snippet.thumbnails, 700 ),
        endpoint: getVideoEndpoint({
            slug
        })
    }
}

export default async function buildVideoList ( applist ) {
    const fetchedVideos = await fs.readJson( youtubeVideoPath )
    const selector = await createVideoAppSelector( applist )
    const videos = []

    try {
        for ( const [ videoId, fetchedVideo ] of Object.entries( fetchedVideos ) ) {
            const video = await buildVideoListingFromFetchedVideo( fetchedVideo, videoId, applist, selector )
            if ( video ) videos.push( video )
        }
    } finally {
        await selector?.finish()
    }

    return videos.sort( byTimeThenNull )
}
