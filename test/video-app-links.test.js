import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

import { InferenceSession } from 'onnxruntime-node'
import { expect, it, vi } from 'vitest'

import { buildVideoListingFromFetchedVideo } from '~/helpers/build-video-list.js'
import { createVideoAppSelector, selectVideoApps } from '~/helpers/video-metadata/classify.js'
import { lineFeatures, pairFeatures, prepareLines } from '~/helpers/video-metadata/features.js'
import parity from './prebuild/fixtures/video-features.json'

function expectVector ( actual, expected ) {
    expect( actual.length ).toBe( expected.flags.length + 1024 )
    const vector = [...expected.flags, ...Array( 1024 ).fill( 0 )]
    for ( const [index, weight] of expected.lexical ) vector[expected.flags.length + index] = weight
    expect( Array.from( actual ) ).toEqual( vector )
}

it( 'matches Python line and app preprocessing, including Unicode, neighboring lines and URL hosts', () => {
    const { row, pair, lines, expectedPair } = parity
    const prepared = prepareLines( row )
    lines.forEach( ( expected, index ) => {
        expect( row.lines[index].n ).toBe( expected.number )
        expectVector( lineFeatures( row.lines, index, prepared ), expected )
    } )
    expectVector( pairFeatures( row, pair ).vector, expectedPair )
} )

const catalog = entries => entries.map( ([name, slug]) => ({
    name,
    endpoint: '/app/' + slug,
    status: 'native',
    lastUpdated: { raw: '2026-11-20T17:00:00Z' },
    category: { slug: ['logic-pro', 'ableton'].includes( slug ) ? 'music-and-audio-tools' : 'photo-and-graphic-tools' }
}) )

const apps = catalog( [
    ['AutoCAD', 'autocad'],
    ['instagram', 'instagram'],
    ['Lens', 'lens'],
    ['M1', 'm1'],
    ['Logic Pro', 'logic-pro'],
    ['Ableton', 'ableton'],
    ['Cubase', 'cubase'],
    ['REAPER', 'reaper'],
    ['CleanMyMac', 'cleanmymac']
] )

function video ( title, description, chapters = [] ) {
    return {
        title,
        description,
        tags: [],
        timestamps: chapters.map( fullText => ({ fullText }) ),
        rawData: { snippet: {
            publishedAt: '2023-05-09T00:00:00Z',
            thumbnails: { default: { url: 'https://example.com/thumbnail.jpg', width: 120 } },
            channelId: 'channel',
            channelTitle: 'Creator'
        } }
    }
}

const autocad = video(
    'AutoCAD 2024 Native Support for MacBooks with M1 & M2 Processors',
    'Native Apple Silicon support for AutoCAD 2024.\nFollow me on Instagram\nCamera gear and lens I use'
)
const audio = video(
    'M5 Max: Logic Pro & Ableton CPU Core Scaling Test | Buffer Sizes',
    'CPU test results for Logic Pro and Ableton.\nSponsored by CleanMyMac.\nOther DAWs include Cubase and REAPER.',
    ['0:00 Intro', '01:10 Logic Pro', '04:30 Ableton', '08:00 Results']
)

it( 'publishes the reviewed AutoCAD link and drops collisions', async () => {
    const selector = await createVideoAppSelector( apps, { cachePath: null } )
    expect( selector ).not.toBeNull()
    try {
        const links = await selector.select( autocad, 'KoFPoW86XoQ' )
        const listing = buildVideoListingFromFetchedVideo( autocad, 'KoFPoW86XoQ', apps, links )
        expect( listing.appLinks ).toEqual([{
            name: 'AutoCAD',
            endpoint: '/app/autocad',
            status: 'native',
            lastUpdated: '2026-11-20T17:00:00Z'
        }])
    } finally {
        await selector.finish()
    }
} )

it( 'recognizes both featured DAWs with no overrides and reuses only exact cache hits', async () => {
    const dir = await mkdtemp( join( process.env.TMPDIR ?? tmpdir(), 'video-metadata-' ) )
    const cachePath = join( dir, 'decisions.json' )
    try {
        let selector = await createVideoAppSelector( apps, { cachePath } )
        const expected = new Set( ['/app/logic-pro', '/app/ableton'] )
        expect( await selector.select( audio, 'fixture' ) ).toEqual( expected )
        await selector.finish()

        const initial = JSON.parse( await readFile( cachePath, 'utf8' ) )
        const dir = new URL( '../helpers/video-metadata/', import.meta.url )
        const hash = bytes => createHash( 'sha256' ).update( bytes ).digest( 'hex' )
        const manifest = await readFile( new URL( 'manifest.json', dir ) )
        const sources = await Promise.all( [
            'features.js', 'case-fold.json', 'title-rules.js', 'ambiguous-names.json', '../matching.js', 'classify.js'
        ].map( file => readFile( new URL( file, dir ) ) ) )
        const digest = createHash( 'sha256' ).update( manifest ).update( sources.map( hash ).join( '' ) ).digest( 'hex' )
        expect( initial ).toMatchObject( { version: 1, digest } )
        expect( new Set( initial.videos.fixture.links ) ).toEqual( expected )
        selector = await createVideoAppSelector( apps, { cachePath } )
        expect( await selector.select( audio, 'fixture' ) ).toEqual( expected )
        expect( await selector.select( video( 'A video with no apps', '' ), 'fixture' ) ).toEqual( new Set() )
        await selector.finish()

        const updated = JSON.parse( await readFile( cachePath, 'utf8' ) )
        expect( updated.videos.fixture.fingerprint ).not.toBe( initial.videos.fixture.fingerprint )
        expect( updated.videos.fixture.links ).toEqual( [] )

        initial.digest = hash( manifest )
        initial.videos.fixture.links = ['/app/logic-pro']
        await writeFile( cachePath, JSON.stringify( initial ) )
        selector = await createVideoAppSelector( apps, { cachePath } )
        expect( await selector.select( audio, 'fixture' ) ).toEqual( expected )
        await selector.finish()
    } finally {
        await rm( dir, { recursive: true, force: true } )
    }
} )

it( 'uses the old matcher on missing or corrupt artifacts and still applies overrides', async () => {
    const dir = await mkdtemp( join( process.env.TMPDIR ?? tmpdir(), 'video-metadata-' ) )
    const warning = vi.spyOn( console, 'warn' ).mockImplementation( () => {} )
    try {
        const modelDirectory = pathToFileURL( dir + '/' )
        expect( await createVideoAppSelector( apps, { modelDirectory, cachePath: null } ) ).toBeNull()

        const manifest = new URL( '../helpers/video-metadata/manifest.json', import.meta.url )
        await writeFile( join( dir, 'manifest.json' ), await readFile( manifest ) )
        await writeFile( join( dir, 'lines-lexical.onnx' ), 'corrupt' )
        const selector = await createVideoAppSelector( apps, { modelDirectory, cachePath: null } )
        expect( selector ).toBeNull()
        const messages = warning.mock.calls.flat().join( '\n' )
        expect( messages ).toContain( 'BUILD WARNING' )
        expect( messages ).toContain( 'ENOENT' )
        expect( messages ).toContain( 'Model checksum mismatch' )

        const fallback = await buildVideoListingFromFetchedVideo( autocad, 'unreviewed', apps, selector )
        expect( fallback.appLinks.map( app => app.endpoint ) ).toEqual( ['/app/autocad', '/app/instagram'] )
        const reviewed = await buildVideoListingFromFetchedVideo( autocad, 'KoFPoW86XoQ', apps, selector )
        expect( reviewed.appLinks.map( app => app.endpoint ) ).toEqual( ['/app/autocad'] )
    } finally {
        warning.mockRestore()
        await rm( dir, { recursive: true, force: true } )
    }
} )

it( 'keeps whole app names in titles and chapters and requires product context for ambiguous names', async () => {
    const apps = catalog( [
        ['instagram', 'instagram'], ['TG Pro', 'tg-pro'], ['NightOwl', 'nightowl'],
        ['Vanilla', 'vanilla'], ['NodeJS', 'nodejs'], ['Blender', 'blender'], ['Python', 'python'],
        ['CrossOver', 'crossover'], ['OBS', 'obs'], ['Xournal++', 'xournal'], ['Massive', 'massive'],
        ['battery', 'battery'], ['Install', 'install'], ['Graphic', 'graphic'], ['Flow', 'flow'],
        ['Comments', 'comments'], ['Preview', 'preview'], ['Studio', 'studio'], ['Better', 'better'],
        ['Exodus', 'exodus'], ['Around', 'around'], ['CleanMyMac', 'cleanmymac']
    ] )
    const cases = [
        [video( 'Install Instagram app on M1 MacBook Air', '' ), ['/app/instagram']],
        [video( '5 Apps You NEED To Download on Your Mac', '', [
            '0:14 TG Pro Temperature and Fan Control', '1:52 NightOwl', '6:13 Vanilla'
        ] ), ['/app/tg-pro', '/app/nightowl', '/app/vanilla']],
        [video( 'Is Apple Silicon M1 Ready for Developers?', '', ['02:19 - Python', '02:58 - Node.js'] ),
            ['/app/python', '/app/nodejs']],
        [video( 'The NEW M1 Macs 8GB vs 16GB', '', ['04:30 Blender 3D Render'] ), ['/app/blender']],
        [video( 'Testing 6 Windows Games Under Crossover 25 Preview', '' ), ['/app/crossover']],
        [video( 'OBS on Apple Silicon', '' ), ['/app/obs']],
        [video( 'CrossOvers and Xournal++Portable', '', ['3:20 Node.jsx'] ), []],
        [video( 'Massive Profits from Mac Studio', 'A better battery, install every graphic setting, comments',
            ['0:30 Flow Z13', '0:50 Preview', '1:00 Python snake'] ), []],
        [video( 'Vanilla ice cream', '', ['0:15 Vanilla'] ), []],
        [video( 'Metro Exodus on an M1 Mac', '', ['2:00 playing around', '3:14 Sponsor CleanMyMac X'] ), []]
    ]
    const selections = await selectVideoApps( cases.map( ([input], index) => [String( index ), input] ), apps, { cachePath: null } )
    cases.forEach( ([, expected], index) => expect( selections.get( String( index ) ) ).toEqual( new Set( expected ) ) )
} )

it( 'discards cached and newly scored results together if later inference fails', async () => {
    const dir = await mkdtemp( join( process.env.TMPDIR ?? tmpdir(), 'video-metadata-' ) )
    const cachePath = join( dir, 'decisions.json' )
    const options = { cachePath }
    const cached = ['cached', audio]
    const scored = ['scored', video( 'Ableton on Apple Silicon', '' )]
    const late = ['late', video( 'Music production on Apple Silicon', 'Testing Ableton on the Mac' )]
    const warning = vi.spyOn( console, 'warn' ).mockImplementation( () => {} )

    try {
        expect( await selectVideoApps( [cached], apps, options ) ).toBeInstanceOf( Map )
        const initial = await readFile( cachePath, 'utf8' )
        const run = vi.fn().mockRejectedValue(
            new Error( 'Inference failed mid-run', { cause: new Error( 'Native runtime cause' ) } )
        )
        const release = vi.fn()
        const create = vi.spyOn( InferenceSession, 'create' ).mockResolvedValue( { run, release } )
        try {
            const result = await selectVideoApps( [cached, scored, late], apps, options )
            expect( result ).toBeNull()
            expect( run ).toHaveBeenCalledOnce()
            expect( release ).toHaveBeenCalledTimes( 2 )
            expect( await readFile( cachePath, 'utf8' ) ).toBe( initial )
            expect( warning.mock.calls.flat() ).toEqual( expect.arrayContaining( [
                'Classifier inference', 'Inference failed mid-run', 'Native runtime cause'
            ] ) )

            const fallback = buildVideoListingFromFetchedVideo( audio, cached[0], apps, result?.get( cached[0] ) )
            expect( fallback.appLinks ).toContainEqual( { name: 'Cubase', endpoint: '/app/cubase' } )
            expect( fallback.appLinks.every( app => !app.status ) ).toBe( true )
        } finally {
            create.mockRestore()
        }
    } finally {
        warning.mockRestore()
        await rm( dir, { recursive: true, force: true } )
    }
} )

it( 'reports native runtime initialization errors as a build warning', async () => {
    const cause = new Error( 'Cannot load native runtime binding' )
    const create = vi.spyOn( InferenceSession, 'create' ).mockRejectedValue(
        new Error( 'Native session could not start', { cause } )
    )
    const warning = vi.spyOn( console, 'warn' ).mockImplementation( () => {} )
    try {
        expect( await selectVideoApps( [['fixture', audio]], apps, { cachePath: null } ) ).toBeNull()
        expect( warning.mock.calls.flat() ).toEqual( expect.arrayContaining( [
            'Classifier initialization', 'Native session could not start', 'Cannot load native runtime binding'
        ] ) )
    } finally {
        create.mockRestore()
        warning.mockRestore()
    }
} )
