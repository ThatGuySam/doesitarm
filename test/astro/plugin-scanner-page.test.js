import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { expect, it, vi } from 'vitest'

import PluginScanner from '~/src/pages/plugin-scanner.astro'

const origin = 'https://doesitarm.com'

vi.mock( '~/src/layouts/default.astro', async () => {
    const { createComponent, markHTMLString, renderSlot } = await import( 'astro/runtime/server/index.js' )
    const { PageHead } = await import( '~/helpers/config-node.js' )
    return {
        default: createComponent( async ( result, { headOptions }, slots ) => {
            const head = new PageHead( { domain: origin, ...headOptions } )
            return markHTMLString( head.allHeadMarkup
                + await renderSlot( result, slots.head )
                + await renderSlot( result, slots.default ) )
        } )
    }
} )

it.each( [ '', '?scanner=next', '?scanner=stable' ] )( 'renders the public plug-in scanner and waitlist at /plugin-scanner%s', async query => {
    const container = await AstroContainer.create()
    const response = await container.renderToResponse( PluginScanner, {
        request: new Request( `${ origin }/plugin-scanner${ query }` )
    } )
    const page = parse( await response.text() )
    const scanner = page.querySelector( '.dia-scanner[data-plugin-page]' )
    const card = page.querySelector( '#desktop-waitlist [data-svc-card="desktop-plugin-scanner"]' )

    expect( response.status ).toBe( 200 )
    expect( response.headers.get( 'Cache-Control' ) ).toBe( 's-maxage=1, stale-while-revalidate' )
    expect( response.headers.has( 'X-Robots-Tag' ) ).toBe( false )
    expect( page.querySelector( 'meta[name="robots"]' ) ).toBeNull()
    expect( page.querySelector( 'link[rel="canonical"]' )?.getAttribute( 'href' ) ).toBe( 'https://doesitarm.com/plugin-scanner' )
    expect( page.querySelector( 'script[src="/scanner-preference.js"]' ) ).toBeNull()
    expect( page.querySelector( 'script[src="/scanner-next/app.js"]' ) ).toBeTruthy()
    expect( scanner?.querySelector( 'h1' )?.text ).toBe( 'Audio plug-in scanner' )
    expect( scanner?.querySelector( '#drop-zone' ) ).toBeTruthy()
    expect( card?.getAttribute( 'data-svc-experiment' ) ).toBe( 'desktop-plugin-scanner-v1' )
    const form = card?.querySelector( 'form[data-svc-form]' )
    expect( form?.querySelector( 'input[name="offer"]' )?.getAttribute( 'value' ) ).toBe( 'desktop-plugin-scanner' )
    expect( form?.querySelector( 'input[name="kind"]' )?.getAttribute( 'value' ) ).toBe( 'waitlist' )
    expect( form?.querySelector( 'input[name="email"][required]' ) ).toBeTruthy()
    expect( form?.querySelector( 'input[name="daw"]' )?.hasAttribute( 'required' ) ).toBe( false )
    expect( form?.querySelector( '[data-svc-turnstile]' ) ).toBeTruthy()
} )
