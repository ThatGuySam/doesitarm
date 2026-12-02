import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import vueRenderer from '@astrojs/vue/server.js'
import { JSDOM } from 'jsdom'
import { afterEach, expect, it, vi } from 'vitest'

import Home from '../../src/pages/index.astro'
import App from '../../src/pages/app/[...appPath].astro'
import Kind from '../../src/pages/kind/[...kindPath].astro'
import Device from '../../src/pages/device/[...devicePath].astro'

const { env, app, kindPage, devicePage } = vi.hoisted( () => {
    const listing = ( slug, name, path = 'app' ) => ({
        slug, name, endpoint: `/${ path }/${ slug }`, text: '✅ Yes, Native Apple Silicon Support', status: 'native',
        category: { slug: 'productivity-tools' }, relatedLinks: [], relatedVideos: []
    })
    const app = listing( 'sample', 'Sample' )
    const kindPage = {
        items: [app, listing( 'unmatched', 'Unmatched' ), listing( 'sample', 'Sample game', 'game' )],
        nextPage: '', previousPage: '', summary: { total: 3, sampleNamesShort: 'Sample' }
    }
    const devicePage = {
        ...kindPage,
        items: [...kindPage.items, ...Array.from( { length: 10 }, ( _, i ) => listing( `device-app-${ i }`, `App ${ i }` ) )]
    }
    return { env: {}, app, kindPage, devicePage }
} )

vi.mock( 'cloudflare:workers', () => ( { env } ) )
vi.mock( '~/helpers/api/client.js', () => ( {
    getListing: vi.fn( async ( type, slug ) => type === 'kind' ? kindPage : slug === app.slug ? app : kindPage.items[1] ),
    DoesItAPI: Object.assign( () => ( { get: async () => null } ), { kind: { app: () => ( { get: async () => kindPage } ) } } )
} ) )
vi.mock( '~/helpers/device-app-curation.js', () => ( { getCuratedDeviceAppPage: async () => devicePage } ) )
vi.mock( '~/src/layouts/default.astro', async () => {
    const { createComponent, markHTMLString, renderSlotToString } = await import( 'astro/runtime/server/index.js' )
    return { default: createComponent( async ( result, _props, slots ) => markHTMLString(
        '<main>' + await renderSlotToString( result, slots.default ) + '</main>'
    ) ) }
} )

const hash = 'a'.repeat( 64 )
const iconSrc = `/app-icon/${ hash }/64.webp`

function supplyIcons () {
    env.ICONS = { fetch: vi.fn( () => Response.json( { apps: [
        { slug: 'sample', sha256: hash },
        { slug: 'unlisted', sha256: hash },
        { slug: 'device-app-9', sha256: hash }
    ] } ) ) }
}

afterEach( () => { delete env.ICONS } )

async function render ( component, path ) {
    const container = await AstroContainer.create( { resolve: async specifier => specifier } )
    container.addServerRenderer( { name: '@astrojs/vue', renderer: vueRenderer } )
    container.addClientRenderer( { name: '@astrojs/vue', entrypoint: '@astrojs/vue/client.js' } )
    const response = await container.renderToResponse( component, { request: new Request( 'https://doesitarm.com' + path ) } )
    expect( response.status, path ).toBe( 200 )
    return new JSDOM( await response.text() ).window.document
}

it.each( [
    ['home', Home, '/'],
    ['app kind', Kind, '/kind/app/'],
    ['category', Kind, '/kind/productivity-tools/'],
    ['device', Device, '/device/2026-macbook-neo-a18-pro']
] )( 'renders approved icons and keeps the emoji fallback in the %s list', async ( _name, component, path ) => {
    supplyIcons()
    const root = await render( component, path )
    const [appRow, unmatched, game] = root.querySelectorAll( '[data-app-slug]' )
    const image = appRow.querySelector( 'img[data-app-icon]' )
    expect( image.getAttribute( 'src' ) ).toBe( iconSrc )
    expect( image.getAttribute( 'srcset' ) ).toBe( `/app-icon/${ hash }/128.webp 2x` )
    expect( image.getAttribute( 'loading' ) ).toBe( 'lazy' )
    expect( image.getAttribute( 'alt' ) ).toBe( '' )
    expect( image.getAttribute( 'width' ) ).toBe( '48' )
    expect( image.getAttribute( 'height' ) ).toBe( '48' )
    expect( appRow.querySelector( '.app-icon-fallback' ).textContent.trim() ).toBeTruthy()
    expect( unmatched.querySelector( 'img' ) ).toBeNull()
    expect( unmatched.querySelector( '.rounded-full.hidden' ) ).toBeTruthy()
    expect( game.querySelector( 'img' ) ).toBeNull()
    const hydratedProps = root.querySelector( 'astro-island[client=load][props*="appIcons"]' ).getAttribute( 'props' )
    expect( JSON.parse( hydratedProps ).appIcons ).toEqual( [0, { sample: [0, hash] }] )
} )

it( 'renders a 64 pixel app heading icon and leaves an app without an icon unchanged', async () => {
    supplyIcons()
    const root = await render( App, '/app/sample/' )
    const heading = root.querySelector( 'header.listing-answer h1' )
    const image = heading.previousElementSibling
    expect( heading.textContent ).toContain( 'Sample' )
    expect( image.getAttribute( 'src' ) ).toBe( iconSrc )
    expect( image.getAttribute( 'srcset' ) ).toBe( `/app-icon/${ hash }/128.webp 2x` )
    expect( image.getAttribute( 'width' ) ).toBe( '64' )
    expect( image.getAttribute( 'height' ) ).toBe( '64' )
    expect( image.getAttribute( 'alt' ) ).toBe( '' )
    expect( image.getAttribute( 'loading' ) ).toBe( 'lazy' )
    expect( root.querySelector( '.listing-actions [data-app-icon]' ) ).toBeNull()

    const unmatched = await render( App, '/app/unmatched/' )
    expect( unmatched.querySelector( 'header.listing-answer h1' ).textContent ).toContain( 'Unmatched' )
    expect( unmatched.querySelector( 'header.listing-answer img' ) ).toBeNull()
} )

it( 'renders the home list and app page when the binding is absent or fails', async () => {
    for ( const ICONS of [undefined, { fetch: async () => { throw Error( 'offline' ) } }] ) {
        env.ICONS = ICONS
        const home = await render( Home, '/' )
        expect( home.querySelector( '[data-app-slug=sample] h3' ).textContent ).toBe( 'Sample' )
        expect( home.querySelector( '[data-app-slug=sample] .rounded-full.hidden' ) ).toBeTruthy()
        expect( home.querySelector( '[data-app-slug=sample] img' ) ).toBeNull()
        const app = await render( App, '/app/sample/' )
        expect( app.querySelector( 'header.listing-answer h1' ).textContent ).toContain( 'Sample' )
        expect( app.querySelector( 'header.listing-answer img' ) ).toBeNull()
    }
} )
