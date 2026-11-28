import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

import { expect, it, vi } from 'vitest'

import { buildVideoListingFromFetchedVideo } from '~/helpers/build-video-list.js'
import { createVideoAppSelector } from '~/helpers/video-metadata/classify.js'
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

const apps = [
    ['AutoCAD', 'autocad'],
    ['instagram', 'instagram'],
    ['Lens', 'lens'],
    ['M1', 'm1'],
    ['Logic Pro', 'logic-pro'],
    ['Ableton', 'ableton'],
    ['Cubase', 'cubase'],
    ['REAPER', 'reaper'],
    ['CleanMyMac', 'cleanmymac']
].map( ([name, slug]) => ({
    name,
    endpoint: '/app/' + slug,
    status: 'native',
    lastUpdated: { raw: '2026-11-20T17:00:00Z' },
    category: { slug: ['logic-pro', 'ableton'].includes( slug ) ? 'music-and-audio-tools' : 'photo-and-graphic-tools' }
}) )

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
        const listing = await buildVideoListingFromFetchedVideo( autocad, 'KoFPoW86XoQ', apps, selector )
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
        expect( initial ).toMatchObject( { version: 1, manifest: expect.stringMatching( /^[a-f0-9]{64}$/u ) } )
        expect( new Set( initial.videos.fixture.links ) ).toEqual( expected )
        selector = await createVideoAppSelector( apps, { cachePath } )
        expect( await selector.select( audio, 'fixture' ) ).toEqual( expected )
        expect( await selector.select( video( 'A video with no apps', '' ), 'fixture' ) ).toEqual( new Set() )
        await selector.finish()

        const updated = JSON.parse( await readFile( cachePath, 'utf8' ) )
        expect( updated.videos.fixture.fingerprint ).not.toBe( initial.videos.fixture.fingerprint )
        expect( updated.videos.fixture.links ).toEqual( [] )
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
        expect( warning ).toHaveBeenCalledTimes( 2 )

        const fallback = await buildVideoListingFromFetchedVideo( autocad, 'unreviewed', apps, selector )
        expect( fallback.appLinks ).toContainEqual( { name: 'Lens', endpoint: '/app/lens' } )
        const reviewed = await buildVideoListingFromFetchedVideo( autocad, 'KoFPoW86XoQ', apps, selector )
        expect( reviewed.appLinks.map( app => app.endpoint ) ).toEqual( ['/app/autocad'] )
    } finally {
        warning.mockRestore()
        await rm( dir, { recursive: true, force: true } )
    }
} )
