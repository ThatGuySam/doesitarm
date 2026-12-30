// Exercise the deployed scanner with a local fixture. Never send the listing form.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'

const origin = 'https://doesitarm.com'
const scanner = origin + '/apple-silicon-app-test/'
const live = process.argv.includes( '--live-save' )
const browser = await chromium.launch( { executablePath: process.env.CHROMIUM || '/usr/bin/chromium' } )
try {
    const page = await browser.newPage( { viewport: { width: 390, height: 850 } } )
    const errors = []
    page.on( 'pageerror', error => errors.push( error.message ) )
    await page.route( origin + '/api/subscriptions/submissions', route => route.abort() )
    if ( !live ) {
        const script = path => route => route.fulfill( { path, contentType: 'application/javascript' } )
        for ( const module of ['results-list', 'plugin-result', 'bundle-kind', 'notifications'] ) {
            await page.route( scanner + module + '.js', script( 'scanner/web/public/' + module + '.js' ) )
        }
        await page.route( scanner + 'scan-view.js', script( 'static/catalog-scan-view.js' ) )
        await page.route( origin + '/submission-scan.js', script( 'static/submission-scan.js' ) )
        let saved
        await page.route( origin + '/api/subscriptions/app-scans', route => {
            const data = route.request().postDataJSON()
            if ( !data.id ) {
                saved = { id: crypto.randomUUID(), name: data.name, version: data.version, bundle_id: data.bundleId,
                    minimum_macos: data.minimumMacOS, architectures: data.architectures.join( ', ' ) }
            } else assert.equal( data.id, saved.id )
            return route.fulfill( { json: saved } )
        } )
    }
    await page.goto( scanner, { waitUntil: 'domcontentloaded' } )
    const fixture = path => execFileSync( 'unzip', ['-p', 'scanner/fixtures/stored.zip', 'Fixture.app/Contents/' + path] )
    await page.evaluate( async ( { plist, binary } ) => {
        const store = await navigator.storage.getDirectory()
        const dir = ( parent, name ) => parent.getDirectoryHandle( name, { create: true } )
        async function write ( parent, name, bytes ) {
            const file = await parent.getFileHandle( name, { create: true } )
            const writer = await file.createWritable()
            await writer.write( bytes )
            await writer.close()
        }
        async function app ( parent, name ) {
            const contents = await dir( await dir( parent, name + '.app' ), 'Contents' )
            await write( contents, 'Info.plist', plist.replace( 'Scanner Fixture', name ) )
            await write( await dir( contents, 'MacOS' ), 'FixtureBinary', new Uint8Array( binary ) )
            return contents
        }
        const root = await dir( store, 'Applications' )
        const helpers = await dir( await app( root, 'Scanner Fixture' ), 'Helpers' )
        for ( let i = 0; i < 32; i++ ) await app( helpers, 'Helper ' + i )
        window.showDirectoryPicker = async () => root
        document.getElementById( 'choose-folder' ).click()
    }, { plist: fixture( 'Info.plist' ).toString(), binary: [...fixture( 'MacOS/FixtureBinary' )] } )
    try {
        await page.waitForFunction( () => document.querySelector( '#results-count' ).textContent.includes( '33 of 33 finished' ),
            null, { timeout: 15000 } )
        const rows = page.locator( '#scan-results > li' )
        assert.equal( await rows.count(), 1 )
        assert.match( await rows.locator( 'h3' ).innerText(), /Scanner Fixture\.app$/ )
        const button = page.getByText( 'Save scan and submit app', { exact: true } )
        assert( await button.isVisible() )
        await page.getByText( '32 bundled components' ).click()
        await page.getByText( 'Show more components' ).click()
        assert.equal( await rows.locator( 'li.result' ).count(), 32 )
        assert.equal( await button.count(), 1 )
        assert( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ) )
        await button.click()
        await page.waitForURL( /\/submit\?kind=app&scanId=/, { waitUntil: 'domcontentloaded' } )
        const id = new URL( page.url() ).searchParams.get( 'scanId' )
        assert.match( id, /^[a-f0-9-]{36}$/ )
        await page.waitForFunction( () => document.getElementById( 'scan-status' )?.textContent.includes( 'org.doesitarm.fixture' ) )
        assert.equal( await page.inputValue( '#scan-id' ), id )
        assert.equal( await page.inputValue( '#product-name' ), 'Scanner Fixture' )
        assert.equal( await page.inputValue( '#product-version' ), '4.2' )
        assert.match( await page.inputValue( '#product-compatibility' ), /arm64e, x86_64, macOS 11.0/ )
        assert.deepEqual( errors, [] )
        console.log( 'Passed: one main app, 32 nested helpers, one action, matching scanId and prefilled app.' )
    } catch ( error ) {
        console.error( errors, await page.locator( 'body' ).innerText().then( text => text.slice( 0, 1200 ) ) )
        throw error
    }
} finally {
    await browser.close()
}
