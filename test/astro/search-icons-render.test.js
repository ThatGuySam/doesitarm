import { JSDOM } from 'jsdom'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'

import Search from '../../components/search-stork.vue'

const iconBase = '/icon-preview/img'
const hash = 'a'.repeat( 64 )
const appIcons = {
    firefox: { sha256: hash, status: 'approved' },
    slack: { sha256: hash, status: 'review' }
}

async function renderSearch ( items, props = {} ) {
    const kindPage = { items, nextPage: '', previousPage: '' }
    const html = await renderToString( createSSRApp( {
        render: () => h( Search, { kindPage, ...props } )
    } ) )
    return new JSDOM( html ).window.document
}

describe( 'app icons in search rows', () => {
    it( 'preserves the default desktop-only emoji slot and heading', async () => {
        const root = await renderSearch( [ { slug: 'firefox', endpoint: '/app/firefox', name: 'Firefox' } ] )
        const row = root.querySelector( '[data-app-slug=firefox]' )
        expect( row.querySelector( 'h3' ).textContent ).toBe( 'Firefox' )
        expect( row.querySelector( '.rounded-full.hidden' ).classList.contains( 'md:flex' ) ).toBe( true )
        expect( row.querySelector( 'img' ) ).toBeNull()
    } )

    it( 'renders a 48px lazy icon next to the title at phone widths and has a 2x source', async () => {
        const root = await renderSearch( [ { slug: 'firefox', endpoint: '/app/firefox', name: 'Firefox' } ], { appIcons, iconBase } )
        const row = root.querySelector( '[data-app-slug=firefox]' )
        const image = row.querySelector( 'img' )
        expect( image.getAttribute( 'src' ) ).toBe( `${ iconBase }/${ hash }/64.webp` )
        expect( image.getAttribute( 'srcset' ) ).toBe( `${ iconBase }/${ hash }/128.webp 2x` )
        expect( image.getAttribute( 'alt' ) ).toBe( '' )
        expect( image.getAttribute( 'width' ) ).toBe( '48' )
        expect( image.getAttribute( 'height' ) ).toBe( '48' )
        expect( image.getAttribute( 'loading' ) ).toBe( 'lazy' )
        expect( image.classList.contains( 'hidden' ) ).toBe( false )
        expect( image.parentNode.classList.contains( 'flex' ) ).toBe( true )
        expect( image.parentNode.querySelector( 'h3' ).textContent ).toBe( 'Firefox' )
        expect( row.querySelector( '.rounded-full' ) ).toBeNull()
    } )

    it( 'handles Stork-style result slugs, badges review images, and leaves other results visible', async () => {
        const root = await renderSearch( [
            { slug: '/app/slack/', endpoint: '/app/slack/', name: 'Slack' },
            { slug: 'unmatched', endpoint: '/app/unmatched', name: 'Unmatched' },
            { slug: 'slack', endpoint: '/game/slack', name: 'Slack the Game' }
        ], { appIcons, iconBase } )
        const [review, unmatched, game] = root.querySelectorAll( '[data-app-slug]' )
        expect( review.querySelector( 'img' ) ).toBeTruthy()
        expect( review.textContent ).toContain( 'Needs review' )
        expect( unmatched.querySelector( 'h3' ).textContent ).toBe( 'Unmatched' )
        expect( unmatched.querySelector( 'img' ) ).toBeNull()
        expect( game.querySelector( 'img' ) ).toBeNull()
    } )
} )
