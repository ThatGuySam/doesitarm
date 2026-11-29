import { wholeWordPattern } from '../matching.js'
import {
    directAliases, hasChapterContext, hasContextualAppEvidence, isAmbiguousName, isContentChapter
} from './title-rules.js'

const sequelSuffix = /^(?!\s*(?::\s*)?\p{Nd}+\.\p{Nd})(?:\s+(?:\p{Nd}+|ii|iii|iv|v|vi|vii|viii|ix|x)(?![\p{L}\p{N}_])|\s*:\s*[\p{L}\p{N}])/iu
const gamesListedAsApps = new Set( [
    '/app/baba-is-you', '/app/dicey-dungeons', '/app/genshin-impact', '/app/geometry-dash',
    '/app/red-alert', '/app/runescape', '/app/the-witness', '/app/unreal-tournament'
] )
const namePrefixes = new Map( [
    ['tomb raider', /\b(?:rise|shadow)\s+of\s+the\s+$/iu],
    ['runescape', /\bold\s+school\s+$/iu]
] )
const nameSuffixes = new Map( [
    ['Battle.net', /^\s+edition\b/iu],
    ['Steam', /^\s+deck\b/iu],
    ['Parallels', /^\s+toolbox\b/iu],
    ['Logic', /^\s+boards?\b/iu],
    ['Premiere', /^\s+rush\b/iu]
] )

export function prepareVideoAppCatalog ( apps ) {
    // Same-name builds cannot be distinguished by title alone. Mobile video
    // links are curated by endpoint in overrides.json.
    const listings = Array.from( apps ).filter( app => app.platform !== 'ios' )
    const gameNames = new Set( listings.filter( app => app.endpoint.startsWith( '/game/' ) )
        .map( app => app.name.toLowerCase() ) )
    return listings.flatMap( app => {
        const needle = app.name.toLowerCase()
        if ( !needle ) return []
        const ambiguous = isAmbiguousName( needle )
        const game = gameNames.has( needle ) || gamesListedAsApps.has( app.endpoint )
        const aliases = directAliases.get( app.endpoint ) ?? []
        return [{
            name: app.name,
            endpoint: app.endpoint,
            category: app.category.slug,
            short: /^\S{1,6}$/u.test( app.name.trim() ),
            ambiguous,
            game,
            names: [{ name: app.name }, ...aliases].map( ( entry, index ) => ( {
                ...entry,
                needle: entry.name.toLowerCase(),
                pattern: wholeWordPattern( entry.name, { strictEnd: true, flags: 'giu' } ),
                alias: index > 0,
                prefix: namePrefixes.get( needle ),
                suffix: game ? sequelSuffix : nameSuffixes.get( entry.name )
            } ) )
        }]
    } )
}

function uncoveredMatches ( catalog, text, lower, onlyCanonical ) {
    const matches = []
    for ( const app of catalog ) {
        for ( const name of app.names ) {
            if ( (onlyCanonical && name.alias) || !lower.includes( name.needle ) ) continue
            for ( const match of text.matchAll( name.pattern ) ) {
                const end = match.index + match[0].length
                if ( name.prefix?.test( text.slice( 0, match.index ) ) || name.suffix?.test( text.slice( end ) ) ) continue
                matches.push( { app, name, spelling: match[0], start: match.index, end } )
            }
        }
    }
    matches.sort( ( a, b ) => a.start - b.start || b.end - a.end )

    // Equal spans can describe two listings. Only a strictly larger span hides a match.
    let outer = { start: -1, end: -1 }
    return matches.filter( match => {
        if ( match.end > outer.end ) {
            outer = match
            return true
        }
        return match.start === outer.start && match.end === outer.end
    } )
}

export function buildCandidates ( row, description, catalog ) {
    const chapters = row.chapters.filter( isContentChapter )
    const searchable = [row.title, description, ...chapters].join( '\n' ).toLowerCase()
    const possible = catalog.filter( app => app.names.some( name => searchable.includes( name.needle ) ) )
    const found = new Map()

    function collect ( text, field, line ) {
        const inDescription = field === 'lines'
        const lower = text.toLowerCase()
        for ( const match of uncoveredMatches( possible, text, lower, inDescription ) ) {
            const { app, name, spelling } = match
            const contextual = name.context
                ? name.context.test( text )
                : app.ambiguous && ( hasContextualAppEvidence( name, text, match, app.game )
                    || ( field === 'chapters' && hasChapterContext( name, text, row.title ) ) )
            if ( (name.context || (app.ambiguous && !name.alias)) && !contextual ) continue
            if ( name.needle.length <= 3 && !contextual && spelling !== name.name ) continue

            if ( !found.has( app.endpoint ) ) {
                found.set( app.endpoint, {
                    name: app.name,
                    endpoint: app.endpoint,
                    category: app.category,
                    short: app.short,
                    baseline: true,
                    ambiguous: app.ambiguous,
                    direct: false,
                    fields: { title: false, chapters: [], lines: [] }
                } )
            }
            const candidate = found.get( app.endpoint )
            candidate.direct ||= !inDescription
            if ( field === 'title' ) candidate.fields.title = true
            else {
                const value = inDescription ? line : text
                const hits = candidate.fields[field]
                if ( hits.at( -1 ) !== value ) hits.push( value )
            }
        }
    }

    collect( row.title, 'title' )
    for ( const chapter of chapters ) collect( chapter, 'chapters' )
    for ( const line of row.lines ) {
        // Descriptions often repeat the chapter list verbatim.
        if ( isContentChapter( line.text ) ) collect( line.text, 'lines', line )
    }
    return [...found.values()]
}
