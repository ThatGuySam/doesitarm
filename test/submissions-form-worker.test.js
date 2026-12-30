import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarkdownIt from 'markdown-it'
import { JSDOM } from 'jsdom'
import { submissionsPath, submissionTurnstileAction } from '../helpers/submission-form.js'
import { handleRequest } from '../workers/subscriptions/src/index.js'
import { makeSubscriptionsDatabase } from './helpers/subscriptions-database.js'

const origin = 'https://doesitarm.com'
const issueUrl = 'https://github.com/ThatGuySam/doesitarm/issues/123'
const ip = '203.0.113.10'
const email = 'reporter@example.test'
const allow = { limit: async () => ( { success: true } ) }
const deny = { limit: async () => ( { success: false } ) }
const payload = {
    kind: 'app',
    version: '1.2',
    name: 'Example App',
    url: 'https://example.test/app',
    evidence: 'The publisher lists arm64 support.',
    'cf-turnstile-response': 'test-token'
}
const acceptedChallenge = { success: true, hostname: 'doesitarm.com', action: submissionTurnstileAction }

function post ( body = {}, options = {} ) {
    const data = { ...payload, ...body }
    return new Request( origin + submissionsPath, {
        method: 'POST',
        headers: {
            Origin: origin,
            'CF-Connecting-IP': ip,
            ...options.headers
        },
        body: options.form ? new URLSearchParams( data ) : JSON.stringify( data )
    } )
}

function submit ( env, body, options = {} ) {
    const headers = options.form ? options.headers : { 'Content-Type': 'application/json', ...options.headers }
    return handleRequest( post( body, { ...options, headers } ), env )
}

describe( 'catalog submissions', () => {
    let database
    let sqlite
    let env
    let challenge
    let github
    let sendEmail

    beforeEach( () => {
        ( { database, sqlite } = makeSubscriptionsDatabase() )
        challenge = vi.fn( () => Response.json( acceptedChallenge ) )
        github = vi.fn( () => Response.json( { html_url: issueUrl }, { status: 201 } ) )
        sendEmail = vi.fn( async () => {} )
        env = {
            SUBSCRIPTIONS_DB: database,
            INTEREST_IP_RATE_LIMIT: allow,
            INTEREST_EMAIL_RATE_LIMIT: allow,
            TURNSTILE_SECRET: 'test-secret',
            SERVICE_EMAIL: { send: sendEmail },
            SERVICE_NOTIFY_FROM: 'service@example.test',
            SERVICE_NOTIFY_TO: 'maintainer@example.test',
            GITHUB_ISSUES_TOKEN: 'test-github-token'
        }
        vi.stubGlobal( 'fetch', ( url, options ) => {
            if ( url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify' ) return challenge( options )
            if ( url === 'https://api.github.com/repos/ThatGuySam/doesitarm/issues' ) return github( options )
            throw new Error( 'Unexpected network request' )
        } )
    } )

    async function scan ( data ) {
        return handleRequest( new Request( origin + '/api/subscriptions/app-scans', {
            method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
            body: JSON.stringify( data )
        } ), env )
    }

    beforeEach( async () => {
        const result = await scan( { name: payload.name, version: payload.version, bundleId: 'org.example.App',
            architectures: ['arm64'], minimumMacOS: '13.0', path: '/private/path' } )
        payload.scanId = ( await result.json() ).id
    } )

    it( 'links the saved bundle to the form and private email only', async () => {
        expect( payload.scanId ).toMatch( /^[a-f0-9-]{36}$/ )
        const saved = await ( await scan( { id: payload.scanId } ) ).json()
        expect( saved ).toMatchObject( { bundle_id: 'org.example.App', architectures: 'arm64' } )
        expect( saved ).not.toHaveProperty( 'path' )
        expect( ( await submit( env, {}, { form: true } ) ).status ).toBe( 200 )
        expect( rows()[0].scan_id ).toBe( payload.scanId )
        expect( sendEmail.mock.calls[0][0].text ).toContain( payload.scanId )
        expect( github.mock.calls[0][0].body ).not.toContain( payload.scanId )
    } )

    it( 'requires a saved matching scan only for apps', async () => {
        for ( const body of [{ scanId: undefined }, { scanId: 'bad' }, { scanId: crypto.randomUUID() },
            { name: 'Wrong' }, { version: '2' }] ) {
            expect( ( await submit( env, body ) ).status ).toBe( 422 )
        }
        expect( ( await scan( { name: 'Bad', architectures: [] } ) ).status ).toBe( 422 )
        expect( rows() ).toHaveLength( 0 )
        expect( challenge ).not.toHaveBeenCalled()
        expect( ( await submit( env, { kind: 'game', scanId: undefined } ) ).status ).toBe( 200 )
        expect( rows()[0].scan_id ).toBeNull()
    } )

    afterEach( () => {
        sqlite.close()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    } )

    function rows () {
        return sqlite.prepare( 'SELECT * FROM submissions ORDER BY id' ).all()
    }

    const credentialedUrl = new URL( 'https://example.test/' )
    credentialedUrl.username = 'fixture-user'

    it.each( [
        { kind: 'unknown' },
        { kind: { toString: 'app' } },
        { name: ' \u0000 ' },
        { name: 'S'.repeat( 121 ) },
        { evidence: '' },
        { evidence: 'S'.repeat( 1201 ) },
        { version: [] },
        { compatibility: 'S'.repeat( 501 ) },
        { url: 'javascript:alert(1)' },
        { url: credentialedUrl.href },
        { url: 'https://' },
        { slug: '../outside' },
        { email: 'invalid email' }
    ] )( 'rejects invalid values before external calls', async fields => {
        expect( ( await submit( env, fields ) ).status ).toBe( 422 )
        expect( rows() ).toHaveLength( 0 )
        expect( challenge ).not.toHaveBeenCalled()
        expect( github ).not.toHaveBeenCalled()
        expect( sendEmail ).not.toHaveBeenCalled()
    } )

    it( 'caps the streamed body and accepts URL-encoded non-ASCII text at the field limit', async () => {
        expect( ( await submit( env, { evidence: 'x'.repeat( 50 * 1024 ) } ) ).status ).toBe( 413 )
        const response = await submit( env, { evidence: '音'.repeat( 1200 ) }, { form: true } )
        expect( response.status ).toBe( 200 )
        expect( rows()[0].evidence ).toHaveLength( 1200 )
    } )

    it.each( [
        { success: false },
        { ...acceptedChallenge, hostname: 'elsewhere.example' },
        { ...acceptedChallenge, action: 'wrong-action' }
    ] )( 'rejects an unverified Turnstile response', async result => {
        challenge.mockReturnValueOnce( Response.json( result ) )
        const response = await submit( env, {}, { form: true } )
        expect( response.status ).toBe( 403 )
        expect( await response.text() ).toContain( 'Could not check that you’re human' )
        expect( rows() ).toHaveLength( 0 )
        expect( github ).not.toHaveBeenCalled()
        expect( sendEmail ).not.toHaveBeenCalled()
    } )

    it( 'requires a Turnstile token and secret', async () => {
        expect( ( await submit( env, { 'cf-turnstile-response': '' } ) ).status ).toBe( 403 )
        delete env.TURNSTILE_SECRET
        vi.spyOn( console, 'error' ).mockImplementation( () => {} )
        expect( ( await submit( env ) ).status ).toBe( 503 )
        expect( rows() ).toHaveLength( 0 )
        expect( challenge ).not.toHaveBeenCalled()
    } )

    it( 'returns a generic success to the honeypot without storing or delivering anything', async () => {
        const response = await submit( env, { website: 'spam', kind: 'wrong' } )
        expect( await response.json() ).toEqual( { ok: true, message: 'Thanks, we got it' } )
        expect( rows() ).toHaveLength( 0 )
        expect( challenge ).not.toHaveBeenCalled()
        expect( sendEmail ).not.toHaveBeenCalled()
        expect( github ).not.toHaveBeenCalled()
    } )

    it( 'requires a trusted Origin and applies the existing IP and email rate limits', async () => {
        expect( ( await submit( env, {}, { headers: { Origin: 'https://elsewhere.example' } } ) ).status ).toBe( 403 )
        const fromIp = await submit( { ...env, INTEREST_IP_RATE_LIMIT: deny } )
        expect( fromIp.status ).toBe( 429 )
        expect( fromIp.headers.get( 'Retry-After' ) ).toBe( '60' )
        const fromEmail = await submit( { ...env, INTEREST_EMAIL_RATE_LIMIT: deny }, { email } )
        expect( fromEmail.status ).toBe( 429 )
        expect( rows() ).toHaveLength( 0 )
        expect( challenge ).not.toHaveBeenCalled()
    } )

    it( 'stores a sanitized submission and emails the maintainer privately', async () => {
        const response = await submit( env, {
            kind: 'correction', name: '  Example \u0000 App\n ', slug: 'example-app',
            email, version: '1.0', compatibility: 'Native'
        }, { form: true } )
        expect( response.status ).toBe( 200 )
        expect( response.headers.get( 'X-Robots-Tag' ) ).toBe( 'noindex' )
        expect( await response.text() ).toContain( `href="${ issueUrl }"` )
        expect( rows() ).toHaveLength( 1 )
        expect( rows()[0] ).toMatchObject( {
            kind: 'correction', name: 'Example App', email, listing_slug: 'example-app',
            issue_url: issueUrl, issue_status: 'issue_created',
            ip_hash: expect.stringMatching( /^[\da-f]{64}$/ ),
            email_sent_at: expect.any( String )
        } )
        expect( JSON.stringify( rows() ) ).not.toContain( ip )
        expect( sendEmail ).toHaveBeenCalledWith( expect.objectContaining( {
            to: env.SERVICE_NOTIFY_TO, replyTo: email,
            text: expect.stringContaining( payload.evidence )
        } ) )
        expect( challenge.mock.calls[0][0].body.get( 'remoteip' ) ).toBe( ip )
    } )

    it( 'dedupes concurrent requests by kind, normalized name and IP for 24 hours', async () => {
        const [first, simultaneous] = await Promise.all( [
            submit( env ),
            submit( env, { name: ' example  APP ' } )
        ] )
        expect( [first.status, simultaneous.status] ).toEqual( [200, 200] )
        expect( rows() ).toHaveLength( 1 )
        expect( sendEmail ).toHaveBeenCalledTimes( 1 )
        expect( github ).toHaveBeenCalledTimes( 1 )
        expect( await ( await submit( env ) ).json() ).toMatchObject( { issueUrl } )

        await submit( env, { kind: 'plugin' } )
        await submit( env, {}, { headers: { 'CF-Connecting-IP': '203.0.113.20' } } )
        sqlite.exec( "UPDATE submissions SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-25 hours') WHERE id = 1" )
        await submit( env )
        expect( rows() ).toHaveLength( 4 )
        expect( sendEmail ).toHaveBeenCalledTimes( 4 )
    } )

    it( 'stores and emails submissions when there is no GitHub token', async () => {
        delete env.GITHUB_ISSUES_TOKEN
        const response = await submit( env )
        expect( await response.json() ).toEqual( { ok: true, message: 'Thanks, we got it' } )
        expect( rows()[0] ).toMatchObject( { issue_status: 'issue_pending', issue_attempted_at: null } )
        expect( sendEmail.mock.calls[0][0] ).not.toHaveProperty( 'replyTo' )
        expect( github ).not.toHaveBeenCalled()
    } )

    it( 'logs email failure and still creates the GitHub issue', async () => {
        const log = vi.spyOn( console, 'error' ).mockImplementation( () => {} )
        sendEmail.mockRejectedValueOnce( new Error( 'binding unavailable' ) )
        expect( await ( await submit( env ) ).json() ).toMatchObject( { ok: true, issueUrl } )
        expect( rows()[0] ).toMatchObject( { email_sent_at: null, issue_status: 'issue_created' } )
        expect( log ).toHaveBeenCalledWith( expect.stringContaining( 'email delivery' ), 1 )
    } )

    it( 'logs GitHub failure and still emails the maintainer', async () => {
        const log = vi.spyOn( console, 'error' ).mockImplementation( () => {} )
        github.mockReturnValueOnce( new Response( null, { status: 403 } ) )
        expect( await ( await submit( env ) ).json() ).toEqual( { ok: true, message: 'Thanks, we got it' } )
        expect( rows()[0] ).toMatchObject( {
            issue_status: 'issue_pending', issue_attempted_at: expect.any( String ), email_sent_at: expect.any( String )
        } )
        expect( log ).toHaveBeenCalledWith( expect.stringContaining( 'GitHub request failed' ), 1, 403 )
    } )

    it.each( [
        { minutes: 1, count: 9 },
        { minutes: 120, count: 39 }
    ] )( 'atomically enforces the rolling GitHub quota and delivers email above it', async ( { minutes, count } ) => {
        const seed = sqlite.prepare( `
            INSERT INTO submissions (kind, name, name_key, product_url, evidence, ip_hash, issue_attempted_at)
            VALUES ('game', 'seed', 'seed', '', '', '', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?))
        ` )
        for ( let attempt = 0; attempt < count; attempt++ ) seed.run( `-${ minutes } minutes` )

        const responses = await Promise.all( [submit( env ), submit( env, { kind: 'game', name: 'Another App' } )] )
        expect( responses.map( response => response.status ) ).toEqual( [200, 200] )
        expect( github ).toHaveBeenCalledTimes( 1 )
        expect( sendEmail ).toHaveBeenCalledTimes( 2 )
        expect( rows().slice( -2 ).map( row => row.issue_status ).sort() ).toEqual( ['issue_created', 'issue_pending'] )
    } )

    it( 'keeps mentions, HTML, links, fences, email and IP out of active public markup', async () => {
        await submit( env, {
            kind: 'plugin', name: 'Example @user', email,
            url: `https://example.test/?contact=${ email }`,
            evidence: `\`\`\`\n@another <script>bad()</script> [link](https://example.test) ${ email } ${ ip }\n` +
                '長'.repeat( 1000 )
        } )
        const { title, body, labels } = JSON.parse( github.mock.calls[0][0].body )
        const { window } = new JSDOM( new MarkdownIt( { html: true, linkify: true } ).render( body ) )
        expect( labels ).toEqual( ['New Plug-in Request', 'submitted-via-form'] )
        expect( title ).toBe( 'New Plug-in Request: Example user' )
        expect( body ).toContain( '### Official download or product page' )
        expect( body ).toContain( '### What you tried' )
        expect( body ).not.toMatch( /@|<script>|reporter@example\.test|203\.0\.113\.10/ )
        expect( window.document.querySelector( 'a, script' ) ).toBeNull()
        expect( [...window.document.querySelectorAll( 'pre code' )].some( code =>
            code.textContent.includes( '[link](https://example.test)' ) ) ).toBe( true )
        window.close()
    } )
} )
