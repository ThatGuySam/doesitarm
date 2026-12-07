import { readFileSync } from 'node:fs'
import { parse } from 'node-html-parser'
import { expect, it } from 'vitest'

const layout = readFileSync( new URL( '../../src/layouts/default.astro', import.meta.url ), 'utf8' )
const footer = parse( layout ).querySelector( 'footer' )

it.each( [
    [ 'Claude', 'https://claude.ai/plugins/id/plugin_014pvqxWwnLHYcf5tizhcGWS' ],
    [ 'ChatGPT', 'https://chatgpt.com/plugins/plugin_asdk_app_6b0a4fd1a924819192754982e271853f' ],
] )( 'links to the official %s listing in the site footer', ( label, url ) => {
    const link = footer.querySelectorAll( 'a' ).find( anchor => anchor.getAttribute( 'href' ) === url )

    expect( link?.text.trim() ).toBe( label )
    expect( link.getAttribute( 'rel' ) ).toBe( 'noopener' )
} )
