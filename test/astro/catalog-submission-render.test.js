import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { JSDOM } from 'jsdom'
import { parse } from 'node-html-parser'
import { describe, expect, it } from 'vitest'
import CatalogSubmissionForm from '../../src/components/catalog-submission-form.astro'
import ListEndButtons from '../../components/list-end-buttons.vue'
import { submissionsPath, submissionTurnstileAction } from '../../helpers/submission-form.js'

const origin = 'https://doesitarm.com'

async function renderForm ( path ) {
    const container = await AstroContainer.create()
    const html = await container.renderToString( CatalogSubmissionForm, { request: new Request( origin + path ) } )
    return new JSDOM( html ).window.document
}

describe( 'catalog submission form', () => {
    it.each( ['app', 'correction', 'game', 'plugin'] )( 'gates the scan field for %s', async kind => {
        const root = await renderForm( '/submit?kind=' + kind )
        const input = root.querySelector( '[name=scanId]' )
        expect( input.required ).toBe( kind === 'app' )
        expect( input.disabled ).toBe( kind !== 'app' )
        expect( root.querySelector( '#app-scan' ).hidden ).toBe( kind !== 'app' )
        expect( root.querySelector( '#scan-help a' ).getAttribute( 'href' ) ).toBe( '/apple-silicon-app-test/' )
    } )

    it( 'prefills the saved ID from the scanner query string', async () => {
        const id = crypto.randomUUID()
        const root = await renderForm( '/submit?kind=app&scanId=' + id )
        expect( root.querySelector( '[name=scanId]' ).value ).toBe( id )
    } )

    it( 'renders a native form with query prefill, submit action, and labeled fields', async () => {
        const root = await renderForm( '/submit?kind=correction&name=A%26B&q=ignored&slug=a-b' )
        const form = root.querySelector( 'form' )
        expect( form.getAttribute( 'method' ) ).toBe( 'post' )
        expect( form.getAttribute( 'action' ) ).toBe( origin + submissionsPath )
        expect( form.querySelector( 'input[name=kind][checked]' ).getAttribute( 'value' ) ).toBe( 'correction' )
        expect( form.querySelector( 'input[name=slug]' ).getAttribute( 'value' ) ).toBe( 'a-b' )
        expect( form.querySelector( 'input[name=name]' ).getAttribute( 'value' ) ).toBe( 'A&B' )
        expect( form.querySelector( 'label[for=reply-email]' ).textContent ).toContain( 'optional' )
        expect( form.querySelector( 'input[type=email]' ).hasAttribute( 'required' ) ).toBe( false )
        expect( form.querySelector( 'textarea[name=evidence]' ).hasAttribute( 'required' ) ).toBe( true )
        expect( form.querySelector( 'button[type=submit]' ).textContent ).toContain( 'Send submission' )
        expect( form.querySelector( '.cf-turnstile' ).getAttribute( 'data-action' ) ).toBe( submissionTurnstileAction )
    } )

    it( 'defaults invalid kinds, ignores invalid slugs, and escapes prefilled text', async () => {
        const query = '"><script>test</script>'
        const root = await renderForm( '/submit?' + new URLSearchParams( { kind: 'invalid', q: query, slug: '../app' } ) )
        expect( root.querySelector( 'input[name=kind][checked]' ).getAttribute( 'value' ) ).toBe( 'app' )
        expect( root.querySelector( 'input[name=slug]' ) ).toBeNull()
        expect( root.querySelector( 'input[name=name]' ).getAttribute( 'value' ) ).toBe( query )
        expect( root.querySelector( 'script' ) ).toBeNull()
    } )
} )

describe( 'list-end buttons', () => {
    it.each( [
        ['app', 'Scan Apps', 'Request an App with Github'],
        ['game', 'Scan Apps', 'Request an App with Github'],
        ['plugin', 'Scan Plug-ins', 'Request a Plug-in on GitHub']
    ] )( 'server-renders all three %s choices with a prefilled form link', async ( kind, scanLabel, githubLabel ) => {
        const html = await renderToString( createSSRApp( { render: () => h( ListEndButtons, { kind, query: ' A&B ' } ) } ) )
        const [scan, github, submit] = parse( html ).querySelectorAll( '[data-list-end-buttons] a' )
        expect( scan.text ).toContain( scanLabel )
        expect( github.text ).toContain( githubLabel )
        expect( submit.text ).toBe( 'Submit on Does It ARM' )
        expect( [scan, github, submit].map( link => link.getAttribute( 'data-list-control' ) ) ).toEqual(
            ['list-scan', 'list-github', 'list-submit']
        )
        const url = new URL( submit.getAttribute( 'href' ), origin )
        expect( url.pathname ).toBe( '/submit' )
        expect( Object.fromEntries( url.searchParams ) ).toEqual( { kind, q: 'A&B' } )
    } )
} )
