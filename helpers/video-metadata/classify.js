import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { matchesWholeWord } from '../matching.js'
import { lineFeatures, pairFeatures, prepareLines, videoEvidence } from './features.js'
import { directAliases, hasContextualAppEvidence, hasDirectAppEvidence, isAmbiguousName, isContentChapter } from './title-rules.js'

const MODEL_DIR = new URL( './', import.meta.url )
const CACHE_VERSION = 1
// These files determine which evidence reaches the models or bypasses them.
const CACHE_INPUTS = [
    'features.js', 'case-fold.json', 'title-rules.js', 'ambiguous-names.json', '../matching.js', 'classify.js'
]
const BATCH_SIZE = 16
const CACHE_PATH = 'node_modules/.cache/doesitarm/video-app-links-v1.json'
const sha256 = value => createHash( 'sha256' ).update( value ).digest( 'hex' )

export function prepareVideoAppCatalog ( apps ) {
    return Array.from( apps, app => ( {
        name: app.name,
        endpoint: app.endpoint,
        directAlias: directAliases.get( app.endpoint ),
        category: app.category.slug,
        needle: app.name.toLowerCase(),
        short: /^\S{1,6}$/u.test( app.name.trim() )
    } ) )
}

export function buildCandidates ( row, description, catalog ) {
    const lowerTitle = row.title.toLowerCase()
    const lowerDescription = description.toLowerCase()
    const chapterTexts = row.chapters.filter( isContentChapter )
    const chapters = chapterTexts.map( text => [text, text.toLowerCase()] )
    const lines = row.lines.map( line => [line, line.text.toLowerCase()] )
    const matches = ( needle, text ) => text.includes( needle ) && matchesWholeWord( needle, text, { strictEnd: true } )

    const searchable = [lowerTitle, lowerDescription, ...chapters.map( ( [, text] ) => text )].join( '\n' )
    return catalog.flatMap( ( app ) => {
        const { needle, directAlias } = app
        const aliasNeedle = directAlias?.toLowerCase()
        const aliasMatch = aliasNeedle && searchable.includes( aliasNeedle )
            && hasDirectAppEvidence( { name: directAlias, needle: aliasNeedle }, row.title, chapterTexts )
        if ( !needle || ( !aliasMatch && !searchable.includes( needle ) ) ) return []
        const title = matches( needle, lowerTitle )
        const chapterHits = chapters.filter( ( [, text] ) => matches( needle, text ) )
        const matchingChapters = chapterHits.map( ( [text] ) => text )
        const direct = aliasMatch || ( ( title || matchingChapters.length > 0 )
            && hasDirectAppEvidence( app, row.title, matchingChapters ) )
        const ambiguous = isAmbiguousName( needle )
        const lineHits = lowerDescription.includes( needle )
            ? lines.filter( ( [line, text] ) => matches( needle, text )
                && ( !ambiguous || hasContextualAppEvidence( app, line.text ) ) )
            : []
        const modelTitle = !ambiguous && title
        const modelChapters = ambiguous ? [] : matchingChapters
        if ( !direct && !modelTitle && modelChapters.length === 0 && lineHits.length === 0 ) return []
        return [{
            name: app.name,
            endpoint: app.endpoint,
            category: app.category,
            short: app.short,
            baseline: true,
            direct,
            fields: {
                title: modelTitle,
                chapters: modelChapters,
                lines: lineHits.map( ( [line] ) => line )
            }
        }]
    } )
}

async function readModels ( directory ) {
    const data = await readFile( new URL( 'manifest.json', directory ) )
    const manifest = JSON.parse( data )
    const models = {}
    for ( const kind of ['lines', 'pairs'] ) {
        const entry = manifest[kind]
        const bytes = await readFile( new URL( entry.file, directory ) )
        if ( sha256( bytes ) !== entry.sha256 ) throw new Error( 'Model checksum mismatch' )
        models[kind] = {
            bytes,
            classCount: entry.labels.length,
            positiveIndex: entry.labels.indexOf( entry.positive ),
            threshold: entry.threshold
        }
    }
    const cacheKey = createHash( 'sha256' ).update( data )
    for ( const file of CACHE_INPUTS ) {
        const source = await readFile( new URL( file, MODEL_DIR ) )
        cacheKey.update( sha256( source ) )
    }
    return { digest: cacheKey.digest( 'hex' ), models }
}

async function loadClassifier ( { models } ) {
    const { InferenceSession, Tensor } = await import( 'onnxruntime-node' )
    const sessions = new Map()
    const options = {
        executionProviders: ['cpu'],
        intraOpNumThreads: 2,
        interOpNumThreads: 1,
        executionMode: 'sequential',
        extra: { session: { intra_op: { allow_spinning: '0' } } }
    }
    const close = () => Promise.allSettled( Array.from( sessions.values(), session => session.release() ) )

    try {
        for ( const [kind, model] of Object.entries( models ) ) {
            sessions.set( kind, await InferenceSession.create( model.bytes, options ) )
        }
    } catch ( error ) {
        await close()
        throw error
    }

    async function score ( kind, inputs, features ) {
        const model = models[kind]
        const session = sessions.get( kind )
        const decisions = []
        for ( let offset = 0; offset < inputs.length; offset += BATCH_SIZE ) {
            const batch = inputs.slice( offset, offset + BATCH_SIZE ).map( ( input, index ) => features( input, offset + index ) )
            const width = batch[0].length
            const flat = new Float32Array( batch.length * width )
            batch.forEach( ( vector, i ) => flat.set( vector, i * width ) )
            const { probabilities } = await session.run( { features: new Tensor( 'float32', flat, [batch.length, width] ) } )
            for ( let row = 0; row < batch.length; row++ ) {
                const value = probabilities.data[row * model.classCount + model.positiveIndex]
                if ( !Number.isFinite( value ) ) throw new Error( 'Invalid model score' )
                decisions.push( value >= model.threshold )
            }
        }
        return decisions
    }

    return {
        async classify ( row, candidates ) {
            const direct = candidates.filter( pair => pair.direct ).map( pair => pair.endpoint )
            const remaining = candidates.filter( pair => !pair.direct )
            const needsLines = remaining.some( pair => !pair.fields.title && pair.fields.chapters.length === 0 )
            const contentLines = new Set()
            if ( needsLines ) {
                const prepared = prepareLines( row )
                const decisions = await score( 'lines', row.lines, ( _, index ) => lineFeatures( row.lines, index, prepared ) )
                row.lines.forEach( ( line, index ) => {
                    if ( decisions[index] ) contentLines.add( line.n )
                } )
            }

            const eligible = remaining.flatMap( pair => {
                const { fields } = pair
                if ( !fields.title && !fields.chapters.length && !fields.lines.some( line => contentLines.has( line.n ) ) ) return []
                const { vector, chipCollision } = pairFeatures( row, pair )
                return chipCollision ? [] : [{ endpoint: pair.endpoint, vector }]
            } )
            const decisions = await score( 'pairs', eligible, pair => pair.vector )
            return [...direct, ...eligible.filter( ( _, i ) => decisions[i] ).map( pair => pair.endpoint )]
        },
        close
    }
}

async function readCache ( path, digest ) {
    if ( !path ) return {}
    try {
        const cache = JSON.parse( await readFile( path, 'utf8' ) )
        if ( cache.version === CACHE_VERSION && cache.digest === digest && cache.videos && typeof cache.videos === 'object' ) {
            return cache.videos
        }
    } catch ( error ) {
        if ( error.code !== 'ENOENT' ) console.warn( '[Video app links] Ignoring unreadable cache' )
    }
    return {}
}

async function writeCache ( path, digest, videos ) {
    const temp = path + '.' + randomUUID() + '.tmp'
    try {
        await mkdir( dirname( path ), { recursive: true } )
        await writeFile( temp, JSON.stringify( { version: CACHE_VERSION, digest, videos } ) + '\n' )
        await rename( temp, path )
    } catch {
        console.warn( '[Video app links] Could not write cache' )
        await rm( temp, { force: true } ).catch( () => {} )
    }
}

function warnFallback ( stage, error ) {
    console.warn( '[Video app links] BUILD WARNING: %s failed. Using the legacy app matcher for the entire catalog.', stage )
    for ( let cause = error; cause; cause = cause.cause ) {
        console.warn( '[Video app links] %s', cause.message ?? String( cause ) )
    }
}

export async function createVideoAppSelector ( apps, {
    cachePath = CACHE_PATH,
    modelDirectory = MODEL_DIR
} = {} ) {
    const started = performance.now()
    let bundle
    let classifier
    try {
        bundle = await readModels( modelDirectory )
        classifier = await loadClassifier( bundle )
    } catch ( error ) {
        warnFallback( 'Classifier initialization', error )
        return null
    }

    const catalog = prepareVideoAppCatalog( apps )
    const cached = await readCache( cachePath, bundle.digest )
    const videos = Object.create( null )
    let scored = 0
    let hits = 0

    return {
        async select ( video, id ) {
            const row = videoEvidence( video )
            const candidates = buildCandidates( row, video.description ?? '', catalog )
            const fingerprint = sha256( JSON.stringify( [row, candidates] ) )
            const previous = Object.hasOwn( cached, id ) ? cached[id] : null
            if ( previous?.fingerprint === fingerprint && Array.isArray( previous.links )
                && previous.links.every( endpoint => candidates.some( pair => pair.endpoint === endpoint ) ) ) {
                hits++
                videos[id] = previous
                return new Set( previous.links )
            }

            const links = await classifier.classify( row, candidates )
            scored++
            videos[id] = { fingerprint, links }
            return new Set( links )
        },

        async finish ( { discard = false } = {} ) {
            await classifier.close()
            if ( discard ) return

            if ( cachePath && (scored > 0 || Object.keys( cached ).length !== hits) ) {
                await writeCache( cachePath, bundle.digest, videos )
            }
            console.log( '[Video app links] %d scored, %d cache hits, %d ms',
                scored, hits, Math.round( performance.now() - started ) )
        }
    }
}

export async function selectVideoApps ( entries, apps, options ) {
    const selector = await createVideoAppSelector( apps, options )
    if ( !selector ) return null

    const selections = new Map()
    try {
        for ( const [id, video] of entries ) {
            selections.set( id, await selector.select( video, id ) )
        }
    } catch ( error ) {
        warnFallback( 'Classifier inference', error )
        await selector.finish( { discard: true } )
        return null
    }

    await selector.finish()
    return selections
}
