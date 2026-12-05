// @vitest-environment jsdom
import { createApp, h } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'

import Search from '../../components/search-stork.vue'

vi.mock( 'scroll-into-view-if-needed', () => ( { default: () => {} } ) )

afterEach( () => vi.unstubAllGlobals() )

it( 'fetches the map once when searching and uses it for apps outside the initial list', async () => {
    const hash = 'a'.repeat( 64 )
    const fetch = vi.fn( async () => Response.json( { firefox: hash } ) )
    vi.stubGlobal( 'fetch', fetch )
    const resultRows = [
        { endpoint: '/app/firefox/', slug: 'firefox', name: 'Firefox' },
        { endpoint: '/game/firefox/', slug: 'firefox-game', name: 'Firefox game' }
    ]
    const runQuery = vi.fn( async () => resultRows )
    const SearchWithResults = { ...Search, methods: { ...Search.methods, runPagefindQuery: runQuery, runStorkQuery: runQuery } }
    const root = document.createElement( 'div' )
    document.body.append( root )
    const app = createApp( {
        render: () => h( SearchWithResults, {
            iconBase: '/app-icon',
            kindPage: { items: [], nextPage: '', previousPage: '' }
        }, { default: () => h( 'div' ) } )
    } )
    app.mount( root )

    try {
        expect( fetch ).not.toHaveBeenCalled()
        const input = root.querySelector( 'input[type=search]' )
        for ( const [index, query] of ['firefox', 'fire'].entries() ) {
            input.value = query
            input.dispatchEvent( new Event( 'input' ) )
            input.dispatchEvent( new KeyboardEvent( 'keyup' ) )
            await vi.waitFor( () => {
                expect( runQuery ).toHaveBeenCalledTimes( index + 1 )
                const appRow = root.querySelector( '[data-app-slug=firefox]' )
                const gameRow = root.querySelector( '[data-app-slug=firefox-game]' )
                expect( appRow.querySelector( 'img' ).getAttribute( 'src' ) ).toBe( `/app-icon/${ hash }/64.webp` )
                expect( appRow.querySelector( '.app-icon-fallback' ) ).toBeTruthy()
                expect( gameRow.querySelector( 'img' ) ).toBeNull()
            } )
        }
        expect( fetch ).toHaveBeenCalledExactlyOnceWith( '/app-icons.json' )
    } finally {
        app.unmount()
        root.remove()
    }
} )
