import { createHash } from 'node:crypto'

import foldExceptions from './case-fold.json' with { type: 'json' }

const WIDTH = 1024
const WORD = '[\\p{L}\\p{N}_]'
const BOUNDARY = '(?:(?<!' + WORD + ')(?=' + WORD + ')|(?<=' + WORD + ')(?!' + WORD + '))'
const SPACE = '[\\p{White_Space}\\x1c-\\x1f]'

// The evaluated patterns used Python's Unicode word boundaries and whitespace.
function unicodePattern ( pattern ) {
    return new RegExp( pattern.source
        .replaceAll( '\\b', BOUNDARY )
        .replaceAll( '[^\\s<>]', '[^\\p{White_Space}\\x1c-\\x1f<>]' )
        .replaceAll( '\\s', SPACE )
        .replaceAll( '\\d', '\\p{Nd}' )
        .replaceAll( '\\W', '[^\\p{L}\\p{N}_]' ), pattern.ignoreCase ? 'iu' : 'u' )
}

const URL_PATTERN = unicodePattern( /https?:\/\/[^\s<>]+|\bwww\.[^\s<>]+/i )
const URLS = new RegExp( URL_PATTERN.source, 'giu' )
const SOCIAL = unicodePattern( /\b(instagram|discord|twitter|facebook|tiktok|pinterest|mastodon|threads\.net|buymeacoffee|patreon|paypal|join (me|us|the conversation|this channel)|subscribe|my (second )?channel|follow (me|us)|social(s| media)?)\b/i )
const SPONSOR = unicodePattern( /\b(sponsor(ed|ing|ship)?|thanks to .{0,50} for|free trial|discount|use (the |my |coupon )?code|\d+% (off|sale))\b/i )
const GEAR = unicodePattern( /amzn\.to|amazon\.[a-z]+\/|geni\.us|[?&]tag=|bhpho\.to|kit\.co|prf\.hn|\b(my (gear|setup|equipment)|affiliate links?|commission earned|recommended laptops?|camera (i use|gear)|lens i use|links? to products)\b/i )
const BOILER = unicodePattern( /\b(disclaimers?|disclosures?|amazon associate|associates program|thanks for watching|thank you for watching|music (is by|supplied by)|privacy policy|all rights reserved|never liable|no extra cost)\b/i )
const CHAPTER = unicodePattern( /^\W*\d{1,2}:\d{2}\b|\b\d{1,2}:\d{2}\W*$/ )
const TOKEN = /[\p{L}\p{N}]+(?:\+\+|#)?/gu
const APPLE = unicodePattern( /\b(apple silicon|apple m[1-9]|m[1-9](?:\s+(?:pro|max|ultra))?|macbook neo)\b/i )
const MAC = unicodePattern( /\b(mac|macs|macbooks?|macos|mac mini|imac|apple silicon|mac studio|mac pro)\b/i )
const WORKLOAD = unicodePattern( /\b(benchmark(s|ed|ing)?|test(s|ed|ing)?|gameplay|fps|latency|render(ing|ed)?|cpu cores?|battery life|frames? per second|compile time|works? on|running on|runs? on)\b/i )
const CHIP = unicodePattern( /\b(?:apple m1|m[1-9](?:\s+(?:max|pro|ultra))?|mac studio|studio display)\b/i )
const TIME_PREFIX = unicodePattern( /^[\d:]+\s*[-–—|]?\s*/ )
const TRIM_SPACE = new RegExp( '^' + SPACE + '+|' + SPACE + '+$', 'gu' )

const trim = text => text.replace( TRIM_SPACE, '' )
const length = text => Array.from( text ).length
const prefix = ( text, count ) => Array.from( text ).slice( 0, count ).join( '' )
const casefold = text => Array.from( text, char => foldExceptions[char] ?? char.toLowerCase() ).join( '' )
const foldForCues = text => text.replace( /[İı]/gu, 'i' )
const tokens = text => (text.match( TOKEN ) ?? []).map( casefold )
const stripUrls = text => trim( text.replace( URLS, ' ' ) )

function cleanSemantics ( text ) {
    return trim( text.replace( URLS, url => {
        const authority = url.replace( /^https?:\/\//i, '' ).split( /[/?#]/u, 1 )[0].split( '@' ).at( -1 )
        const hostname = authority.startsWith( '[' )
            ? ( authority.match( /^\[([^\]]+)\]/u )?.[1] ?? '' )
            : authority.split( ':', 1 )[0]
        return hostname.toLowerCase()
    } ) )
}

function hashed ( fields ) {
    const vector = new Float32Array( WIDTH )
    for ( const [ field, text ] of fields ) {
        const words = tokens( text )
        const terms = new Set( words )
        for ( let i = 1; i < words.length; i++ ) {
            terms.add( words[i - 1] + ' ' + words[i] )
        }
        for ( const term of terms ) {
            const code = createHash( 'sha256' ).update( field + ':' + term ).digest().readUInt32LE()
            vector[code % WIDTH]++
        }
    }
    const norm = Math.max( Math.fround( Math.sqrt( vector.reduce( ( sum, value ) => sum + value * value, 0 ) ) ), 1 )
    return vector.map( value => value / norm )
}

function lineFlags ( text ) {
    const cleaned = trim( text )
    const cueText = foldForCues( cleaned )
    return [
        URL_PATTERN.test( cleaned ), SOCIAL.test( cueText ), SPONSOR.test( cueText ),
        GEAR.test( cueText ), BOILER.test( cueText ), CHAPTER.test( cleaned ),
        cleaned.startsWith( '#' ) && /#[\p{L}\p{N}_]+/u.test( cleaned ),
        cleaned !== '' && !/[\p{L}\p{N}]/u.test( cleaned ),
        length( stripUrls( cleaned ) ) < 8, WORKLOAD.test( cueText ),
        APPLE.test( cueText ), MAC.test( cueText )
    ]
}

function ruleContent ( flags ) {
    const [ url, social, sponsor, gear, boiler, chapter, tag, divider, short ] = flags
    return chapter || !(boiler || tag || divider || sponsor || gear || social || (url && short))
}

export function videoEvidence ( { title, description = '', timestamps = [] } ) {
    return {
        title,
        chapters: timestamps.map( chapter => chapter.fullText ),
        lines: description.split( /\r?\n/u ).flatMap( ( text, i ) => text.trim() ? [{ n: i + 1, text }] : [] )
    }
}

export function prepareLines ( { title, lines } ) {
    return { titleTokens: new Set( tokens( title ) ), flags: lines.map( line => lineFlags( line.text ) ) }
}

export function lineFeatures ( lines, index, prepared ) {
    const text = lines[index].text
    const before = lines[index - 1]?.text ?? ''
    const emptyFlags = lineFlags( '' )
    const overlap = new Set( tokens( stripUrls( text ) ).filter( token => prepared.titleTokens.has( token ) ) )
    return Float32Array.from( [
        ...prepared.flags[index],
        ...(prepared.flags[index - 1] ?? emptyFlags),
        ...(prepared.flags[index + 1] ?? emptyFlags),
        index / Math.max( lines.length - 1, 1 ),
        index === 0, index === lines.length - 1, Math.min( length( text ), 200 ) / 200,
        Math.min( overlap.size, 5 ) / 5,
        ...hashed( [ ['line', cleanSemantics( text )], ['neighbor', cleanSemantics( prefix( before, 100 ) )] ] )
    ] )
}

export function pairFeatures ( row, pair ) {
    const { fields } = pair
    const name = pair.alias || pair.name
    const title = prefix( row.title, 145 )
    const chapters = fields.chapters.slice( 0, 2 )
    const lines = fields.lines.map( ({ text }) => {
        const flags = lineFlags( text )
        return { text, content: ruleContent( flags ), url: URL_PATTERN.test( text ) }
    } ).sort( ( a, b ) => b.content - a.content || a.url - b.url || length( a.text ) - length( b.text ) ).slice( 0, 3 )
    const texts = lines.map( ({ text }) => text )
    const cues = texts.map( foldForCues )
    const featureText = [title, ...chapters, ...texts.map( text => prefix( cleanSemantics( text ), 100 ) )].join( ' / ' )
    const productLike = !pair.short || trim( name ).split( /\p{White_Space}+/u ).length >= 2
    const exactChapter = chapters.some( text => casefold( trim( text.replace( TIME_PREFIX, '' ) ) ) === casefold( name ) )
    const chipCollision = ['m1', 'max', 'studio'].includes( name.toLowerCase() )
        && CHIP.test( [title, ...chapters, ...texts].join( ' ' ) )
    const vector = Float32Array.from( [
        fields.title, chapters.length > 0, exactChapter, lines.length > 0,
        lines.some( line => line.content && !line.url ), lines.some( line => line.url ),
        cues.some( text => SOCIAL.test( text ) ), cues.some( text => SPONSOR.test( text ) ),
        cues.some( text => GEAR.test( text ) ), cues.some( text => BOILER.test( text ) ),
        length( pair.name ) / 45, trim( pair.name ).split( /\p{White_Space}+/u ).length / 5,
        pair.short, !pair.baseline, productLike, chipCollision,
        ['games', 'developer-tools'].includes( pair.category ), WORKLOAD.test( foldForCues( featureText ) ),
        Math.min( fields.lines.length, 7 ) / 7,
        ...hashed( [ ['evidence', featureText], ['kind', pair.category] ] )
    ] )
    return { vector, chipCollision }
}
