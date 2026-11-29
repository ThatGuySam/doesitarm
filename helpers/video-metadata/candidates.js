import { wholeWordPattern } from '../matching.js'
import {
    contextRequired, directAliases, hasChapterContext, hasContextualAppEvidence, isAmbiguousName, isContentChapter
} from './title-rules.js'

const sequelSuffix = /^(?:\s+(?:\p{Nd}+|ii|iii|iv|v|vi|vii|viii|ix|x)(?![\p{L}\p{N}_])|\s*:\s*[\p{L}\p{N}])/iu
const aliasSuffixes = new Map( [
    ['Parallels', /^\s+toolbox\b/iu],
    ['Logic', /^\s+boards?\b/iu],
    ['Premiere', /^\s+rush\b/iu]
] )

export function prepareVideoAppCatalog ( apps ) {
    const listings = Array.from( apps )
    const gameNames = new Set( listings.filter( app => app.endpoint.startsWith( '/game/' ) )
        .map( app => app.name.toLowerCase() ) )
    return listings.flatMap( app => {
        const needle = app.name.toLowerCase()
        if ( !needle ) return []
        const ambiguous = isAmbiguousName( needle, app.category.slug )
        const game = gameNames.has( needle ) || app.endpoint === '/app/red-alert'
        const aliases = directAliases.get( app.endpoint ) ?? []
        return [{
            name: app.name,
            endpoint: app.endpoint,
            category: app.category.slug,
            short: /^\S{1,6}$/u.test( app.name.trim() ),
            ambiguous,
            names: [{ name: app.name }, ...aliases].map( ( entry, index ) => ( {
                ...entry,
                needle: entry.name.toLowerCase(),
                pattern: wholeWordPattern( entry.name, { strictEnd: true, flags: 'giu' } ),
                alias: index > 0,
                suffix: game ? sequelSuffix : aliasSuffixes.get( entry.name )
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
                if ( name.suffix?.test( text.slice( end ) ) ) continue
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
        for ( const { app, name, spelling } of uncoveredMatches( possible, text, lower, inDescription ) ) {
            const contextual = name.context
                ? name.context.test( text )
                : app.ambiguous && ( hasContextualAppEvidence( name, text, spelling )
                    || ( field === 'chapters' && hasChapterContext( name, text, row.title ) ) )
            if ( (name.context || contextRequired.has( name.needle )) && !contextual ) continue
            if ( (app.ambiguous || name.needle.length <= 3) && !contextual && spelling !== name.name ) continue

            const direct = !inDescription && (name.alias || !app.ambiguous || contextual)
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
            candidate.direct ||= direct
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
