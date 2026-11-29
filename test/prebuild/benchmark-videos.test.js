import { describe, expect, it } from 'vitest'

import { isMacVideo, selectBenchmarkVideos } from '~/helpers/benchmark-videos.js'

const video = ( name, tags = [], chapters = [] ) => ({
    name, tags, timestamps: chapters.map( fullText => ({ fullText }) )
})

describe( 'benchmark videos', () => {
    it( 'keeps Mac and Apple Silicon titles and drops general tech ones', () => {
        expect( isMacVideo( video( 'helldivers 2 | macbook pro m4 max — performance benchmark' ) ) ).toBe( true )
        expect( isMacVideo( video( 'The M6 Mac mini Had Me Checking My Numbers' ) ) ).toBe( true )
        expect( isMacVideo( video( 'M5 Ultra… Apple Wasn’t Messing Around' ) ) ).toBe( true )
        expect( isMacVideo( video( 'M1 MacBook Pro - Diva Beta Test in Logic Pro X' ) ) ).toBe( true )

        expect( isMacVideo( video( 'iPhone Duo. I got hands on. Erm...' ) ) ).toBe( false )
        expect( isMacVideo( video( '128GB AI Desktops… HUGE Price difference (ACTUALLY Tested)' ) ) ).toBe( false )
        expect( isMacVideo( video( '8 RTX Pro 6000’s Wasn’t What I Expected' ) ) ).toBe( false )
    } )

    it( 'puts stated tests ahead of reviews and how-tos even when their tags say benchmark', () => {
        const videos = [
            video( 'iPhone Duo. I got hands on. Erm...', [ 'benchmark' ] ),
            video( 'Tiny Mac, HUGE Upgrade! | M6 Mac Mini', [ 'benchmark' ] ),
            video( 'How to render in Logic Pro on a Mac', [ 'benchmark' ] ),
            video( 'Cyberpunk 2077 — MacBook Pro M5 FPS Performance Test' ),
            video( 'Audio plugins on Mac', [], [ '02:00 Buffer setup', '08:50 Track count test' ] ),
            video( 'M5 vs M4 in Logic Pro' ),
            video( 'Watch this before buying a Mac', [], [ '08:54 M4 vs M6 Mac mini' ] )
        ]

        const { macVideos, heroVideo } = selectBenchmarkVideos( videos )

        expect( heroVideo ).toBe( videos[3] )
        expect( macVideos ).toEqual( [...videos.slice( 3, 6 ), videos[1], videos[2], videos[6]] )
    } )

    it( 'ranks demonstrated game performance above hardware opinions and event reactions', () => {
        const opinions = [
            video( "The M6 Mac mini is all the Mac you'll ever need", [], [ '3:00 Mac mini test' ] ),
            video( 'MacBook Neo: UNBOXING | M5 vs M4' ),
            video( 'Apple "Peek Performance" Event Reaction | Mac Studio' ),
            video( 'M6 MacBook Pro will have the same performance!' )
        ]
        const games = [
            video( 'Tales of Arise on M4 Max - 4K High Gameplay & Boss Fight Performance' ),
            video( 'Atelier Yumia on M4 Max - Memory Leak Fix & 1440p Performance Comparison' )
        ]

        expect( selectBenchmarkVideos( [...opinions, ...games] ).macVideos ).toEqual( [...games, ...opinions] )
    } )

    it( 'falls back to the newest Mac video, then the newest video', () => {
        const noBenchmarks = [ video( 'iPhone Duo' ), video( 'M6 Mac mini review' ) ]
        const noMacs = [ video( 'iPhone Duo' ), video( 'RTX Pro 6000' ) ]

        expect( selectBenchmarkVideos( noBenchmarks ).heroVideo ).toBe( noBenchmarks[1] )
        expect( selectBenchmarkVideos( noMacs ).heroVideo ).toBe( noMacs[0] )
    } )
} )
