import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import vueRenderer from '@astrojs/vue/server.js'
import { JSDOM } from 'jsdom'
import { afterEach, expect, it, vi } from 'vitest'

import IconPreview from '../../src/pages/icon-preview.astro'

const { env } = vi.hoisted( () => ( { env: {} } ) )
vi.mock( 'cloudflare:workers', () => ( { env } ) )
vi.mock( '~/src/layouts/default.astro', async () => {
    const { createComponent, markHTMLString, renderSlotToString } = await import( 'astro/runtime/server/index.js' )
    return {
        default: createComponent( async ( result, _props, slots ) => markHTMLString(
            `<html><head>${ await renderSlotToString( result, slots.head ) }</head>`
            + `<body><main>${ await renderSlotToString( result, slots.default ) }</main></body></html>`
        ) )
    }
} )

const origin = 'https://doesitarm.com'
const preview = '/icon-preview'
const hash = 'a'.repeat( 64 )
const key = 'local-fixture-key'
const lastRun = { at: '2026-12-02T15:30:00.000Z', status: 'partial' }

const app = ( slug, name ) => ( { slug, name, text: 'Native support', endpoint: `/app/${ slug }` } )

function fakeBindings () {
    env.ICON_PREVIEW_KEY = key
    env.ICONS = { fetch: vi.fn( () => Response.json( { lastRun, apps: [
        { slug: 'zulu', sha256: hash, status: 'approved' },
        { slug: 'review', sha256: hash, status: 'review' },
        { slug: 'alpha', sha256: hash, status: 'approved' },
        { slug: 'unmatched', sha256: hash, status: 'approved' },
        { slug: 'bad-hash', sha256: '../unexpected', status: 'approved' },
        { slug: 'excluded', sha256: hash, status: 'excluded' }
    ] } ) ) }
    vi.stubGlobal( 'fetch', vi.fn( () => Response.json( [
        app( 'zulu', 'Zulu' ), app( 'bad-hash', 'Bad hash' ), app( 'review', 'In review' ),
        app( 'alpha', 'Alpha <example>' ), app( 'excluded', 'Excluded' ), app( 'no-icon', 'No icon' )
    ] ) ) )
}

afterEach( () => {
    vi.unstubAllGlobals()
    delete env.ICON_PREVIEW_KEY
    delete env.ICONS
} )

async function render ( path = preview, cookie = `icon_preview=${ key }` ) {
    const container = await AstroContainer.create( { resolve: async specifier => specifier } )
    container.addServerRenderer( { name: '@astrojs/vue', renderer: vueRenderer } )
    container.addClientRenderer( { name: '@astrojs/vue', entrypoint: '@astrojs/vue/client.js' } )
    const request = new Request( origin + path, { headers: { Cookie: cookie } } )
    return container.renderToResponse( IconPreview, { request } )
}

it( 'renders the site layout and searchable approved icons in catalog name order', async () => {
    fakeBindings()
    const response = await render()
    const root = new JSDOM( await response.text() ).window.document
    expect( response.status ).toBe( 200 )
    expect( response.headers.get( 'Cache-Control' ) ).toBe( 'no-store' )
    expect( response.headers.get( 'X-Robots-Tag' ) ).toBe( 'noindex, nofollow' )
    expect( root.querySelector( 'meta[name=robots]' ).getAttribute( 'content' ) ).toBe( 'noindex, nofollow' )
    expect( root.querySelector( 'main h1' ).textContent ).toBe( 'App icon preview' )
    expect( root.querySelector( 'header' ).textContent ).toContain( '2 apps with icons' )
    expect( root.querySelector( 'header time' ).getAttribute( 'datetime' ) ).toBe( lastRun.at )
    expect( root.querySelector( 'header' ).textContent ).toContain( '(partial)' )
    expect( root.querySelector( 'input[type=search]' ) ).toBeTruthy()
    expect( root.querySelector( 'astro-island[client=load]' ) ).toBeTruthy()
    expect( Array.from( root.querySelectorAll( '[data-app-slug] h3' ), title => title.textContent ) ).toEqual( ['Alpha <example>', 'Zulu'] )
    expect( root.querySelectorAll( `[data-app-slug] img[src="${ preview }/img/${ hash }/64.webp"]` ) ).toHaveLength( 2 )
    expect( env.ICONS.fetch ).toHaveBeenCalledWith( 'https://icons.internal/manifest.json' )
    expect( fetch ).toHaveBeenCalledWith( 'https://api.doesitarm.com/app-list.json', expect.anything() )
} )

it( 'includes review rows and their badges when requested', async () => {
    fakeBindings()
    const response = await render( `${ preview }?show=review` )
    const root = new JSDOM( await response.text() ).window.document
    expect( root.querySelector( 'header' ).textContent ).toContain( '3 apps with icons' )
    expect( Array.from( root.querySelectorAll( '[data-app-slug] h3' ), title => title.textContent ) ).toEqual( ['Alpha <example>', 'In review', 'Zulu'] )
    expect( root.querySelector( '[data-app-slug=review]' ).textContent ).toContain( 'Needs review' )
    expect( root.querySelector( '[data-app-slug=alpha]' ).textContent ).not.toContain( 'Needs review' )
} )

it( 'fails closed when Astro renders the route directly without valid access', async () => {
    fakeBindings()
    for ( const [path, cookie] of [[preview, 'icon_preview=wrong'], ['/%69con-preview'], [`${ preview }?key=wrong`]] ) {
        const response = await render( path, cookie )
        expect( response.status, path ).toBe( 404 )
        expect( response.headers.get( 'Cache-Control' ) ).toBe( 'no-store' )
        expect( response.headers.get( 'X-Robots-Tag' ) ).toBe( 'noindex, nofollow' )
        expect( await response.text() ).toBe( '' )
    }
    expect( env.ICONS.fetch ).not.toHaveBeenCalled()
    expect( fetch ).not.toHaveBeenCalled()
} )

it( 'renders an unavailable state if the icons service is down', async () => {
    fakeBindings()
    env.ICONS.fetch.mockResolvedValue( new Response( null, { status: 503 } ) )
    const response = await render()
    const root = new JSDOM( await response.text() ).window.document
    expect( response.status ).toBe( 503 )
    expect( root.body.textContent ).toContain( 'The icon preview is temporarily unavailable.' )
    expect( root.querySelector( '[data-app-slug]' ) ).toBeNull()
} )
