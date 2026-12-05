import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { afterEach, expect, it, vi } from 'vitest'

import { observeAppIcons } from '../../helpers/app-icon-image.js'

const css = readFileSync( new URL( '../../assets/css/app-icons.css', import.meta.url ), 'utf8' )
const markup = '<img class="app-icon-image" data-app-icon width="48" height="48" loading="lazy" alt="">'
    + '<span class="app-icon-fallback">📱</span>'

function setup ( html ) {
    const { document, Event, MutationObserver, getComputedStyle } = new JSDOM( `<style>${ css }</style>${ html }` ).window
    vi.stubGlobal( 'MutationObserver', MutationObserver )
    return { document, Event, getComputedStyle }
}

function imageState ( image, { complete, width } ) {
    Object.defineProperties( image, {
        complete: { configurable: true, value: complete },
        naturalWidth: { configurable: true, value: width }
    } )
}

afterEach( () => vi.unstubAllGlobals() )

it( 'keeps the row fallback visible during loading and restores it if the image fails', () => {
    const { document, Event, getComputedStyle } = setup( markup )
    const image = document.querySelector( 'img' )
    const fallback = image.nextElementSibling
    imageState( image, { complete: false, width: 0 } )
    observeAppIcons( document )

    expect( getComputedStyle( image ).opacity ).toBe( '0' )
    expect( getComputedStyle( fallback ).opacity ).not.toBe( '0' )
    image.dispatchEvent( new Event( 'error' ) )
    expect( image.hasAttribute( 'data-icon-ready' ) ).toBe( false )

    imageState( image, { complete: true, width: 64 } )
    image.dispatchEvent( new Event( 'load' ) )
    expect( image.getAttribute( 'data-icon-ready' ) ).toBe( 'loaded' )
    expect( getComputedStyle( image ).opacity ).toBe( '1' )
    expect( getComputedStyle( image ).transition ).toBe( 'opacity 200ms cubic-bezier(0.23, 1, 0.32, 1)' )
    expect( getComputedStyle( fallback ).opacity ).toBe( '0' )

    imageState( image, { complete: true, width: 0 } )
    image.dispatchEvent( new Event( 'error' ) )
    expect( getComputedStyle( image ).opacity ).toBe( '0' )
    expect( getComputedStyle( fallback ).opacity ).not.toBe( '0' )
    expect( image.getAttribute( 'width' ) ).toBe( '48' )
    expect( image.getAttribute( 'height' ) ).toBe( '48' )
} )

it( 'shows complete images immediately for SSR and checks cached and loading search rows', async () => {
    const { document, Event, getComputedStyle } = setup( markup + '<div data-app-icon-search></div>' )
    const first = document.querySelector( 'img' )
    imageState( first, { complete: true, width: 64 } )
    observeAppIcons( document )
    expect( first.getAttribute( 'data-icon-ready' ) ).toBe( 'cached' )
    expect( getComputedStyle( first ).transition ).toBe( 'none' )
    first.dispatchEvent( new Event( 'load' ) )
    expect( first.getAttribute( 'data-icon-ready' ) ).toBe( 'cached' )

    const search = document.querySelector( '[data-app-icon-search]' )
    search.innerHTML = '<div>' + markup + '</div><div>' + markup + '</div><div>' + markup + '</div>'
    const [cached, delayed, broken] = search.querySelectorAll( 'img' )
    imageState( cached, { complete: true, width: 64 } )
    imageState( delayed, { complete: false, width: 0 } )
    imageState( broken, { complete: true, width: 0 } )
    await Promise.resolve()
    expect( cached.getAttribute( 'data-icon-ready' ) ).toBe( 'cached' )
    expect( delayed.hasAttribute( 'data-icon-ready' ) ).toBe( false )
    expect( broken.hasAttribute( 'data-icon-ready' ) ).toBe( false )

    imageState( delayed, { complete: true, width: 64 } )
    delayed.dispatchEvent( new Event( 'load' ) )
    expect( delayed.getAttribute( 'data-icon-ready' ) ).toBe( 'loaded' )
} )

it( 'disables the icon and fallback transitions when reduced motion is requested', () => {
    const { document } = setup( markup )
    const reduced = Array.from( document.styleSheets[0].cssRules )
        .find( rule => rule.media?.mediaText === '(prefers-reduced-motion: reduce)' )
    expect( reduced.cssRules[0].selectorText ).toContain( '.app-icon-image + .app-icon-fallback' )
    expect( reduced.cssRules[0].style.transition ).toBe( 'none' )
} )
