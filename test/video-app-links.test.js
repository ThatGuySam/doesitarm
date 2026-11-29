import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

import { InferenceSession } from 'onnxruntime-node'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { buildVideoListingFromFetchedVideo } from '~/helpers/build-video-list.js'
import { buildCandidates, prepareVideoAppCatalog } from '~/helpers/video-metadata/candidates.js'
import { createVideoAppSelector, selectVideoApps } from '~/helpers/video-metadata/classify.js'
import ambiguousNames from '~/helpers/video-metadata/ambiguous-names.json'
import { contextRuleNames } from '~/helpers/video-metadata/title-rules.js'
import { lineFeatures, pairFeatures, prepareLines, videoEvidence } from '~/helpers/video-metadata/features.js'
import parity from './prebuild/fixtures/video-features.json'
import qaCatalogRows from './prebuild/fixtures/video-qa-catalog.json'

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
    listingUpdated: '2026-11-20T17:00:00Z',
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
            lastUpdated: '2026-11-20T17:00:00Z',
            listingUpdated: '2026-11-20T17:00:00Z'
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
            'features.js', 'case-fold.json', 'candidates.js', 'title-rules.js', 'ambiguous-names.json', '../matching.js', 'classify.js'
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
        expect( fallback.appLinks.map( app => app.endpoint ) ).toEqual( ['/app/autocad'] )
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

const qaCatalog = qaCatalogRows.map( ([endpoint, name, slug, status]) => ({
    endpoint, name, category: { slug }, status
}) )

it( 'guards each name that has a product or chapter context rule', () => {
    for ( const name of contextRuleNames ) expect( ambiguousNames, name ).toContain( name )
} )

it( 'sends contextual description matches for classification', () => {
    const input = video( 'My Mac window management setup', 'Install Amethyst on Mac.\nThe team made a Heroic effort.' )
    const candidates = buildCandidates( videoEvidence( input ), input.description, prepareVideoAppCatalog( qaCatalog ) )

    expect( candidates ).toMatchObject( [{
        endpoint: '/app/amethyst',
        direct: false,
        fields: { title: false, chapters: [], lines: [{ text: 'Install Amethyst on Mac.' }] }
    }] )
} )

it.each([
    ['Install Instagram app on M1 MacBook Air', [], ['/app/instagram'], []],
    ['Should Netflix and Instagram change?', [], [], ['/app/netflix', '/app/instagram']],
    ['WWE Coming to Netflix', [], [], ['/app/netflix']],
    ['Install Netflix on Mac', [], ['/app/netflix'], []],
    ['1080P FaceTime Camera', [], [], ['/app/facetime']],
    ['MacBook Air M1 review', ['06:32 iMessage & FaceTime'], ['/app/facetime'], []],
    ['Siri Confirms Apple Event', [], [], ['/app/siri']],
    ['Why Touch ID when Apple Watch unlocks your iPhone?', [], [], ['/app/touch-id']],
    ['iCloud Time Machine rumor', [], [], ['/app/time-machine']],
    ['Upgrade to macOS Sequoia', ['2:19 Step 3 Time Machine Backup'], ['/app/time-machine'], []],
    ['Windows on the M1 Mac', ['01:15 Dual Boot - ft. Boot Camp Assistant'], ['/app/boot-camp-assistant'], []],
    ['Spotify Announced HiFi, what’s your move Apple?', [], [], ['/app/spotify']],
    ['Spotify for M1 MacBook Air', [], ['/app/spotify'], []],
    ['AnkerWork S600 microphone', [], [], ['/app/ankerwork']],
    ['Apple demos Universal Control between Mac and iPad', [], [], ['/app/universal-control']],
    ['PreSonus Universal Control for Mac', [], ['/app/universal-control'], []],
    ['Rocket League Online Multiplayer - CrossOver 21 + Heroic', [], ['/app/heroic'], []],
    ['A Heroic effort by the team', [], [], ['/app/heroic']],
    ['Download Amethyst on a Mac', [], ['/app/amethyst'], []],
    ['This Mac’s biggest limitations', ['03:15 Amethyst app'], ['/app/amethyst'], []],
    ['My favorite drink is a Cocktail', [], [], ['/app/cocktail']],
    ['SOMA gameplay on Mac', [], ['/game/soma'], []],
    ['Lightroom Classic on an M1 Mac', ['0:15 Adobe Lightroom Classic'],
        ['/app/lightroom-classic'], ['/app/lightroom']],
    ['Lightroom Classic and Lightroom on an M1 Mac', [],
        ['/app/lightroom-classic', '/app/lightroom'], []],
    ['Lightroom Classic on an M1 Mac', ['0:15 Lightroom export'],
        ['/app/lightroom-classic', '/app/lightroom'], []],
    ['World of Tanks Blitz', [], ['/game/world-of-tanks-blitz'], ['/app/blitz']],
    ['Unreal Tournament 2004 on an M1 Mac', [], ['/game/unreal-tournament-2004'], ['/app/unreal-tournament']],
    ['Should you Keep It Plugged In?', [], [], ['/app/keep-it']],
    ['Install Keep It for Mac', [], ['/app/keep-it'], []],
    ['Best Rum Cocktail on the island', [], [], ['/app/cocktail']],
    ['An update from forum user Amethyst', [], [], ['/app/amethyst']],
    ['Intel CEO Bob Swan steps down', [], [], ['/app/bob']],
    ['Logic Pro Alchemy videos', [], ['/app/logic-pro'], ['/app/alchemy']],
    ['Testing 30 iPhone & iPad games on Apple M1', ['2:14 Hyper Light Drifter'], [], ['/app/hyper']],
    ['Games on a MacBook', ['2:14 Astro Aqua Kitty', '3:25 House Flipper'], [], ['/app/kitty', '/app/flipper']],
    ['There is reasonable slack between the display and body', [], [], ['/app/slack']],
    ['Install Slack on Mac', [], ['/app/slack'], []],
    ['Subnautica: Below Zero on an M2 Mac', [], [], ['/game/subnautica']],
    ['Game testing', ['1:20 SUPERHOT: MCD'], [], ['/game/superhot']],
    ['Monument Valley 2', [], [], ['/game/monument-valley']],
    ['Star Wars: Knights of the Old Republic II (KOTOR 2)', [], [], ['/game/star-wars-knights-of-the-old-republic']],
    ['SimCity 4 Deluxe Edition', [], ['/game/simcity-4-deluxe-edition'], ['/game/simcity']],
    ['Command & Conquer: Red Alert 3', [], [], ['/app/red-alert']],
    ['Subnautica: Below Zero vs Subnautica on Mac', [], ['/game/subnautica'], []],
    ['CrossOver 26 and Geekbench 6 on Mac', [], ['/app/crossover', '/app/geekbench'], []],
    ['Crossover', [], ['/app/crossover'], []],
    ['Testing GPTK on Mac', ['00:33 Use coupon “TEST” for 10% off CrossOver'], [], ['/app/crossover']],
    ['Flutter vs React Native Startup Speeds on M1', [], ['/app/flutter'], []],
    ['Is Apple Silicon M1 Ready for Developers?', ['04:28 Flutter'], ['/app/flutter'], []],
    ['Big wings Flutter in the wind', [], [], ['/app/flutter']],
    ['Anaconda with PyCharm IDE on M1', [], ['/app/anaconda'], []],
    ['Houdini 18.5 sparse pyro on Apple Silicon', [], ['/app/houdini'], []],
    ['33 more games tested under Apple M1', ['19:36 - Celeste', '20:05 SOMA'], ['/app/celeste', '/game/soma'], []],
    ['Warcraft II: Battle.net Edition on M1', [], [], ['/app/battlenet']],
    ['Unreal Tournament 3 on M1', [], [], ['/app/unreal-tournament']],
    ['Native vs crossover performance benchmark', [], ['/app/crossover'], []],
    ['Play retro games on Mac using OpenEmu', [], ['/app/openemu'], []],
    ['Local AI just leveled up... Llama.cpp vs Ollama', [], ['/app/ollama'], []],
    ['Disable browser disk caching on Mac', ['07:30 Disable on Firefox'], ['/app/firefox'], []],
    ['Genshin Impact 2.0 via PlayCover', [], ['/app/genshin-impact', '/game/genshin-impact'], []],
    ['World of Warcraft: Shadowlands on M1', [], ['/game/world-of-warcraft'], []],
    ['RuneScape 3 on Apple Silicon', [], ['/app/runescape'], []],
    ['Old School RuneScape on Apple Silicon', [], [], ['/app/runescape']],
    ['Guild Wars 2 Steam - CrossOver', [], ['/app/steam', '/app/crossover'], []],
    ['Steam gets ARM64 Support for Native Apple Silicon Gaming', [], ['/app/steam'], []],
    ['Steam your vegetables on the cooktop', [], [], ['/app/steam']],
    ['Gaming on the Steam Deck and a Mac', [], [], ['/app/steam']],
    ['Command & Conquer: Red Alert (OpenRA) on M1', [], ['/app/red-alert'], []],
    ['Rise of the Tomb Raider', ['1:00 Rise of the Tomb Raider (Rosetta 2)'], [], ['/game/tomb-raider']],
    ['Shadow of the Tomb Raider', ['1:00 Shadow of the Tomb Raider (Rosetta 2)'], [], ['/game/tomb-raider']],
    ['Shadow of the Tomb Raider vs Tomb Raider (2013)', [], ['/game/tomb-raider'], []],
    ['Lockdown Your iPhone', [], [], ['/app/lockdown']],
    ['Desk Setup with Invisible Computer', [], [], ['/app/invisible']],
    ['iPhone Battery Health Tips', ['0:15 Maintaining Battery Health'], [], ['/app/battery-health']],
    ['MacBook battery guide', ['1:00 What Is Battery Health Management on macOS?'], [], ['/app/battery-health']],
    ['FIPLAB Battery Health 3 on a Mac', [], ['/app/battery-health'], []],
    ['Parallels 16 on Apple Silicon', [], ['/app/parallels-desktop'], ['/app/parallels-toolbox']],
    ['Parallels Toolbox on Apple Silicon', [], ['/app/parallels-toolbox'], ['/app/parallels-desktop']],
    ['Parallels Toolbox and Parallels 16 on Apple Silicon', [],
        ['/app/parallels-desktop', '/app/parallels-toolbox'], []],
    ['Visual Studio Code on the Mac', ['0:30 Node JS'], ['/app/vs-code', '/app/nodejs'], []],
    ['VSCode and FCPX on Mac', ['3:24 Node.js'], ['/app/vs-code', '/app/final-cut-pro', '/app/nodejs'], []],
    ['Logic vs Ableton for music production', [], ['/app/logic-pro'], []],
    ['Apple Logic board repair on a MacBook', [], [], ['/app/logic-pro']],
    ['Resolve for color grading vs Adobe Premiere', [], ['/app/davinci-resolve', '/app/premiere-pro'], []],
    ['Secret Resolve version... this will blow your mind.', [], ['/app/davinci-resolve'], []],
    ['Real-world Mix Test Comparing M1 MacBook Air Native vs Rosetta Logic Performance', [], ['/app/logic-pro'], []],
    ['$2.8bn for OLED iPads, Final Cut Features and Apple Spy Bribes!', [], ['/app/final-cut-pro'], []],
    ['We screened the final cut of the film', [], [], ['/app/final-cut-pro']],
    ['Adobe Premiere Rush tutorial', [], [], ['/app/premiere-pro']],
    ['The logic we use to resolve the problem', [], [], ['/app/logic-pro', '/app/davinci-resolve']],
    ['M1 benchmark', ['0:30 This video is supported by NordPass', '2:00 Brought to you by CleanMyMac'],
        [], ['/app/nordpass', '/app/cleanmymac']]
])( 'selects the right catalog listings for %s', async ( title, chapters, included, excluded ) => {
    const input = video( title, chapters.join( '\n' ), chapters )
    const selected = await selectorForQA.select( input, title )
    for ( const endpoint of included ) expect( selected.has( endpoint ), endpoint ).toBe( true )
    for ( const endpoint of excluded ) expect( selected.has( endpoint ), endpoint ).toBe( false )
} )

let selectorForQA
beforeAll( async () => {
    selectorForQA = await createVideoAppSelector( qaCatalog, { cachePath: null } )
    expect( selectorForQA ).not.toBeNull()
} )
afterAll( async () => { await selectorForQA?.finish() } )

it.each([
    ['UMdGvhUpDlQ', '/game/subnautica'],
    ['BT93YkhEuOM', '/game/subnautica'],
    ['2sb4WPQgf3U', '/game/subnautica'],
    ['xRPPLrlUeSA', '/game/subnautica'],
    ['erGZNjimTfg', '/game/subnautica'],
    ['r4uIQjp-cHQ', '/game/superhot'],
    ['NLdaLGr_cUo', '/game/superhot'],
    ['TIyi_xaPjHE', '/game/monument-valley'],
    ['O0uSekj1A2M', '/game/star-wars-knights-of-the-old-republic'],
    ['oy-RymBSrws', '/game/simcity'],
    ['Tw7IyUkKsR0', '/app/red-alert'],
    ['I9toiQfxpJQ', '/app/unreal-tournament'],
    ['ZpaRyXWBsxE', '/game/tomb-raider'],
    ['I6SFzFbto3g', '/game/tomb-raider'],
    ['1FYv-hoxTqU', '/game/tomb-raider'],
    ['-gW9lESmkA8', '/game/tomb-raider'],
    ['aTfK4unVz-I', '/game/tomb-raider'],
    ['WX-4e51Sx_I', '/app/lockdown'],
    ['mNa6yj3tHsA', '/app/invisible'],
    ['QJfYUmGurEI', '/app/battery-health'],
    ['8bx-w4N9G6U', '/app/battery-health'],
    ['d34p7ULZbzU', '/app/battery-health'],
    ['4udDnMKr6TU', '/app/siri'],
    ['Rc6Hxg5cj3w', '/app/siri'],
    ['KmhL-zkk2CI', '/app/siri'],
    ['OIfxbS4S-gE', '/app/siri'],
    ['TNUpzTmu1oQ', '/app/facetime'],
    ['RShO2Ov-yMg', '/app/facetime'],
    ['xSxXq4uZSJs', '/app/facetime'],
    ['s1xp47B6HEY', '/app/facetime'],
    ['6mIT8YY5vCE', '/app/touch-id'],
    ['VDKGn6BHfaQ', '/app/touch-id'],
    ['oRdMntIGYmg', '/app/touch-id'],
    ['UHjHj7jbh-k', '/app/touch-id'],
    ['V_Tb6mvHB6M', '/app/touch-id'],
    ['l5OZTt2-px4', '/app/netflix'],
    ['M_Hh6-d6-7M', '/app/netflix'],
    ['M_Hh6-d6-7M', '/app/instagram'],
    ['YnOZuNl46zY', '/app/ankerwork'],
    ['CuMEYAlcicQ', '/app/time-machine']
])( 'honors the reviewed link exclusion for %s', ( id, endpoint ) => {
    const app = qaCatalog.find( app => app.endpoint === endpoint )
    expect( app ).toBeDefined()
    const input = video( app.name, '' )
    const listing = buildVideoListingFromFetchedVideo( input, id, qaCatalog, new Set( [endpoint] ) )
    expect( listing.appLinks ).toEqual( [] )
} )
