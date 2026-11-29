import fs from 'fs-extra'
import MarkdownIt from 'markdown-it'

import statuses, { getStatusName } from './statuses.js'
import appStoreGenres from './app-store/genres.js'
import { findCategoryForTagsSet } from './categories.js'
import { audioAppSlugs, audioUtilitySlugs, audioCategorySlug } from './service-offers.js'
import parseDate from './parse-date'
import { assignScansToReadmeEntries, laterScanTakesSlug } from './readme-scan-match.js'
import { getAppEndpoint } from './app-derived'
import { makeSlug } from './slug.js'
import { byTimeThenNull }  from './sort-list.js'

import {
    cliOptions
} from '~/helpers/cli-options.js'
import { getJson } from './http.js'
import { listingUpdatedAt, loadListingLineDates } from './listing-line-dates.js'
import { toPublicScanReport } from './scan-allowlist.js'

const md = new MarkdownIt()

// Find the end of our list
export function getEndOfListTokenIndex ( parsedMarkdown ) {

    return parsedMarkdown.findIndex((Token) => {
        // JSON.stringify(Token).includes('end-of-list')
        const matches = Token.content.includes('end-of-list')

        // if (matches) {
        //     console.log('Token', Token)
        // }

        return matches
    })
}

export function getReadmeTokenList ( parsedMarkdown ) {
    const endOfListIndex = getEndOfListTokenIndex( parsedMarkdown )

    return parsedMarkdown.slice(0, endOfListIndex)
}

const getTokenLinks = function ( childTokens ) {

    const tokenList = []

    let isLink = false

    for (const token of childTokens) {

        // On link_ switch link mode
        // link_open = true
        // link_close = false
        if (token.type.includes('link_')) isLink = !isLink

        // For link_open create a new related link in our list
        // and store thee attributes into it
        if ( isLink && token.type === 'link_open' ) {
            tokenList.push({
                ...Object.fromEntries(token.attrs)
            })
        }

        // For the text inside the link
        // store that text as the label for the link we're inside
        if ( isLink && token.type === 'text' ) {
            // Get the last pushed link
            const currentLink = tokenList[tokenList.length-1]

            // Add our text to it as a label
            tokenList[tokenList.length-1] = {
                ...currentLink,
                label: token.content
            }
        }

    }

    return tokenList
}


export function buildReadmeAppList ({ readmeContent, scanListMap, commits, lineDates = new Map() }) {

    // Parse markdown
    const result = md.parse(readmeContent)

    // console.log('results', result.length)
    // console.log('results', result)


    // Find the end of our list
    // const endOfListIndex = getEndOfListIndex( result )

    const appListTokens = getReadmeTokenList( result )

    // Pass 1: collect README entries, then give each scan to its best entry
    const readmeEntries = []
    {
        let isParagraph = false
        for (const token of appListTokens) {
            if (token.type.includes('paragraph_')) isParagraph = !isParagraph
            if ( isParagraph && token.type === 'inline' && token.content.includes(' - ') ) {
                const [ link ] = token.content.split(' - ').map(string => string.trim())
                const [ name, url ] = link.substring(1, link.length-1).split('](')
                // Netflix 4K on Safari describes browser playback, not a scanned app.
                // A Netflix-named Fluid wrapper cannot verify Safari UHD support.
                readmeEntries.push({ name, url, absorbsScans: name !== 'Netflix 4K on Safari' })
            }
        }
    }
    const scanAssignments = assignScansToReadmeEntries( readmeEntries, scanListMap )

    const appList = []
    let readmeEntryIndex = -1

    let categorySlug = 'start'
    let categoryTitle = 'Start'
    let isHeading = false
    let isParagraph = false

    for (const token of appListTokens) {
        // On heading close switch off heading mode
        if (token.type.includes('heading_')) isHeading = !isHeading

        // On heading close switch off heading mode
        if (token.type.includes('paragraph_')) isParagraph = !isParagraph

        if (isHeading && token.type === 'inline') {
            categoryTitle = token.content
            categorySlug = makeSlug( token.content )

            // appList[categorySlug] = []
        }


        if ( isParagraph && token.type === 'inline' && token.content.includes(' - ') ) {

            const [ link, text ] = token.content.split(' - ').map(string => string.trim())

            const [ name, url ] = link.substring(1, link.length-1).split('](')

            const bundleIds = []
            let tags = []
            let aliases = []
            const relatedLinksMap = new Map( getTokenLinks(token.children).map( link => [ link.href, link ] ) )

            readmeEntryIndex++

            // Merge the scans assigned to this entry, see docs/app-name-collisions.md
            scanListMap.forEach( ( scannedApp, key ) => {
                const assignment = scanAssignments.get( key )

                if ( assignment === undefined || assignment.index !== readmeEntryIndex ) return

                const { alias } = assignment

                // If we don't have any bundleIds yet
                // Add this app's bundleId to the list
                if ( !bundleIds.includes( scannedApp.bundleIds[0] ) ) { bundleIds.push(scannedApp.bundleIds[0]) }

                // Merge this scanned app's tags into the matching app
                tags = Array.from(new Set([
                    ...tags,
                    ...scannedApp.tags
                ]))

                // Merge as set then convert to array to prevent duplicates
                aliases = Array.from(new Set([
                    ...aliases,
                    ...scannedApp.aliases
                ]))

                // Merge relatated links
                for ( const link of scannedApp.relatedLinks ) {

                    relatedLinksMap.set( link.href, {
                        ...link,
                        label: (link.label === 'View') ? 'App Website' : link.label
                    } )
                }

                if ( cliOptions.showMerges || cliOptions.verbose ) {
                    console.log(`Merged ${alias} (${scannedApp.bundleIds[0]}) from scanned apps into ${name} from README`)
                }
                scanListMap.delete( key )
            })


            // Convert link map values into array for JSON
            const relatedLinks = Array.from( relatedLinksMap.values() )

            // console.log('relatedLinks', relatedLinks)

            const appSlug = makeSlug( name )

            const endpoint = getAppEndpoint({
                category: {
                    slug: null
                },
                slug: appSlug
            })// `/app/${appSlug}`

            let status = 'unknown'

            for (const statusKey in statuses) {
                if (text.includes(statusKey)) {
                    status = statuses[statusKey]
                    break
                }
            }

            const category = {
                label: categoryTitle,
                slug: categorySlug
            }

            const lastUpdatedRaw = lookForLastUpdated({ name, slug: appSlug, endpoint, category }, commits)

            const lastUpdated = (lastUpdatedRaw) ? {
                raw: lastUpdatedRaw,
                timestamp: parseDate(lastUpdatedRaw).timestamp,
            } : null


            appList.push({
                name,
                aliases,
                status,
                bundleIds,
                lastUpdated,
                listingUpdated: listingUpdatedAt( lineDates, token.map ),
                // url,
                text,
                slug: appSlug,
                endpoint,
                category,
                tags,
                // content: token.content,
                relatedLinks,
            })


            // if ( tags.length > 1 ) {
            //     console.log('tags', name, bundleIds, tags)
            // }
        }

        // appList[categorySlug]


        // console.log('token', token)
    }

    return appList
}


const lookForLastUpdated = function (app, commits) {

    for (const { node: commit } of commits) {

        // console.log('commit', commit)

        const appEndpoint = getAppEndpoint(app)

        // $$ If message body contains endpoint
        if (commit.messageBody.includes(appEndpoint)) {
            // console.log('Found', app.name ,commit.committedDate)
            return commit.committedDate
        }

        // $$ If message body contains App Name
        if (commit.messageBody.includes(app.name)) {
            // console.log('Found', app.name ,commit.committedDate)
            return commit.committedDate
        }

        // $$ If message headline contains App Name
        if (commit.messageHeadline.includes(app.name)) {
            // console.log('Found', app.name ,commit.committedDate)
            return commit.committedDate
        }

        // $$$ If commits comments contains endpoint
        for (const { node: comment } of commit.comments.edges) {
            if (comment.body.includes(appEndpoint)) {
                // console.log('Found', app.name ,commit.committedDate)
                return commit.committedDate
            }
        }

    }

    return null
}

// Fetch list of genres for each bundle
async function fetchBundleGenres () {
    const genresJsonUrl = `${process.env.VFUNCTIONS_URL}/app-store/listings-sheet?fields=bundleId,genreIds`

    return await getJson( genresJsonUrl )
        .then( data => {
            return new Map( data.apps )
        })
        .catch(function (error) {
            // handle error
            console.warn('Error fetching bundle genres', error)
        })
}


function generateTagsSetFromGenres( bundleId, bundleGenres ) {
    // If we don't have this bundleID
    // then return empty
    if ( !bundleGenres.has( bundleId ) ) return new Set()

    const genres = new Set()

    bundleGenres.get( bundleId ).split(',').forEach( genreId => {
        if ( !appStoreGenres.hasOwnProperty(genreId) ) {
            console.warn('Not known genre ID', genreId)
        }

        appStoreGenres[genreId].forEach( genreName => {
            genres.add(genreName)
        })
    })

    return genres
}


// Reduce a scans-feed `versions` object ({ [version]: scanRow }) to the
// fields we publish. Anything else in the feed is dropped here.
export function projectScanVersions ( versions ) {
    if ( versions === null || typeof versions !== 'object' ) return {}

    return Object.fromEntries(
        Object.entries( versions )
            .map( ([ version, report ]) => [ version, toPublicScanReport( report ) ] )
            .filter( ([ , report ]) => report !== null )
    )
}

// Turn the scans feed into listings keyed by slug. When two scans share a slug,
// the later one in the feed wins unless the earlier one has a clearly stronger
// claim to the name (see laterScanTakesSlug).
export function buildScanListMap ( appList, bundleGenres = new Map() ) {
    const scanListMap = new Map()
    const slugHolders = new Map()

    appList.forEach( appScan => {
        // The compatibility scan of a Parallels shortcut describes its Mac launcher.
        if ( /^com\.parallels\.winapp(?:\.|$)/iu.test( appScan.bundleIdentifier ?? '' )
            || appScan.aliases.some( alias => /^(?:winapphelper$|parallels winapp\b)/iu.test( alias.trim() ) ) ) return

        const appName = appScan.aliases[0]

        // 'native' or 'unreported'
        const statusName = getStatusName( appScan['Result'] )

        const statusText = (statusName === 'native') ? `✅ Yes, Native Apple Silicon Support reported as of v${appScan['App Version']}` : '🔶 App has not yet been reported to be native to Apple Silicon'

        const appSlug = makeSlug( appName )

        // Sims 4 is maintained in the game catalog.
        if ( appSlug === 'the-sims-4' ) return

        // Skip empty slugs
        if (appSlug.trim().length === 0) {
            console.log('Empty slug', appScan)
            return
        }

        const candidate = { bundleId: appScan.bundleIdentifier, name: appName, version: appScan['App Version'] }
        const existing = slugHolders.get( appSlug )
        if ( existing && !laterScanTakesSlug( existing, candidate ) ) return
        slugHolders.set( appSlug, candidate )

        const relatedLinks = []

        // If downloadUrl is not empty then add it as the download link
        if ( appScan['downloadUrl'] !== null ) {
            relatedLinks.push({
                href: appScan['downloadUrl'],
                label: 'View',
            })
        }

        // Add 🧪 Apple Silicon App Tested link
        relatedLinks.push({
            label: '🧪 Apple Silicon App Tested',
            href: 'https://doesitarm.com/apple-silicon-app-test/',
        })

        // console.log('appScan', appScan)

        const tags = generateTagsSetFromGenres( appScan.bundleIdentifier, bundleGenres )

        // Move productivity tag to the end since it's a more generic tag
        if ( tags.has('Productivity') ) {
            tags.delete('Productivity')
            tags.add('Productivity')
        }

        const foundCategory = findCategoryForTagsSet( tags )

        const category = {
            label: foundCategory ? foundCategory.label : undefined,
            slug: foundCategory ? foundCategory.slug : 'uncategorized'
        }

        // Scans without a usable App Store genre fall back to Music and Audio Tools
        // when the app is a reviewed audio app (plug-in hosts, editors, managers)
        if ( !foundCategory && ( audioAppSlugs.includes( appSlug ) || audioUtilitySlugs.includes( appSlug ) ) ) {
            category.slug = audioCategorySlug
            category.label = 'Music and Audio Tools'
        }

        // Add to scanned app list
        scanListMap.set( appSlug, {
            name: appName,
            aliases: appScan['aliases'],
            bundleIds: [ appScan.bundleIdentifier ],
            status: statusName,
            lastUpdated: parseDate( appScan['Date'] ),
            // url,
            text: statusText,
            slug: appSlug,
            endpoint: getAppEndpoint({
                category: {
                    slug: null
                },
                slug: appSlug
            }),
            category,
            tags: Array.from(tags),
            relatedLinks
        })
    })

    return scanListMap
}

export default async function ( { listingDatesEnabled = true } = {} ) {

    const readmeContent = await fs.readFile('./README-temp.md', 'utf8')
    // console.log('readmeContent', readmeContent)

    // Fetch Commits
    const response = await getJson( process.env.COMMITS_SOURCE )
    // Extract commit from response data
    const commits = response.data.viewer.repository.defaultBranchRef.target.history.edges
    // console.log('commits', commits)

    // Save commits to file just in case
    // await fs.writeFile('./commits-data.json', JSON.stringify(commits))

    const bundleGenres = await fetchBundleGenres()

    const scanListMap = new Map()

    // Store app scans
    await getJson( process.env.SCANS_SOURCE )
        .then( async response => {
            const appBundles = []

            for (const appScan of response.appList) {

                // Add app to bundle list
                appBundles.push([
                    // bundleId as key
                    appScan.bundleIdentifier,

                    // Versions as value, reduced to the published fields
                    // (helpers/scan-allowlist.js). Raw scan data stays private.
                    projectScanVersions( appScan.versions )
                ])

            }

            await fs.writeJson('./static/app-bundles.json', appBundles)

            for ( const [ appSlug, listing ] of buildScanListMap( response.appList, bundleGenres ) ) {
                scanListMap.set( appSlug, listing )
            }
        })
        .catch(function (error) {
            // handle error
            console.warn(error)
        })


    const lineDates = listingDatesEnabled ? await loadListingLineDates( 'README.md', readmeContent ) : undefined
    const appList = buildReadmeAppList({ readmeContent, scanListMap, commits, lineDates })

    // console.log('appList', appList)


    return ([
        ...appList,
        ...Array.from( scanListMap, ([name, value]) => value )
    ]).sort( byTimeThenNull )
}
