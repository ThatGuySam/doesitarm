import { describe, expect, it, vi } from 'vitest'

import { buildReply, findMissing, isAppRequest, MARKER, run } from '../../.github/scripts/app-request-check.mjs'

const complete = `### The official name of the app

Example

### Which version did you check?

1.2.3

### Release or release notes for that version

https://github.com/example/example/releases/tag/v1.2.3

### An Official App Download Page

https://example.com/download

### App scan or other proof

![scan](https://github.com/user-attachments/assets/abc)
`

const context = ( action, issue ) => ( {
    repo: { owner: 'o', repo: 'r' },
    payload: { action, issue: { number: 1, title: 'Example', labels: [], ...issue } }
} )

function fakeGithub ( comments = [] ) {
    return {
        paginate: async () => comments,
        rest: { issues: { listComments: vi.fn(), createComment: vi.fn(), updateComment: vi.fn(), addLabels: vi.fn() } }
    }
}

describe( 'app request check', () => {
    it( 'finds nothing missing in a complete request', () => {
        expect( findMissing( { body: complete } ) ).toEqual( { download: false, version: false, release: false, proof: false } )
        expect( buildReply( findMissing( { body: complete } ) ) ).not.toContain( '- [ ]' )
    } )

    it( 'lists only what is missing', () => {
        const body = complete.replace( /!\[scan\].*/, '_No response_' )
        const reply = buildReply( findMissing( { body } ) )
        expect( reply.match( /- \[ \]/g ) ).toHaveLength( 1 )
        expect( reply ).toContain( 'Apple Silicon App Test' )
    } )

    it( 'does not accept a latest link as a version\'s release', () => {
        const body = complete.replace( '/tag/v1.2.3', '/latest' )
        expect( findMissing( { body } ).release ).toBe( true )
    } )

    it( 'asks for a scan when proof is only typed out', () => {
        const body = complete.replace( /!\[scan\].*/, '`lipo -archs Example` returned `x86_64 arm64`' )
        expect( findMissing( { body } ).proof ).toBe( true )
    } )

    it( 'recognizes form text without a label and ignores other issues', () => {
        expect( isAppRequest( { body: complete } ) ).toBe( true )
        expect( isAppRequest( { title: 'Search is broken', body: 'The page is blank' } ) ).toBe( false )
    } )

    it( 'labels and replies once to a new unlabeled request', async () => {
        const github = fakeGithub()
        expect( await run( { github, context: context( 'opened', { body: complete } ) } ) ).toBe( 'created' )
        expect( github.rest.issues.addLabels ).toHaveBeenCalledTimes( 1 )
        expect( github.rest.issues.createComment ).toHaveBeenCalledTimes( 1 )
    } )

    it( 'updates its own reply on edit and never starts one on an old request', async () => {
        const mine = fakeGithub( [ { id: 7, user: { type: 'Bot' }, body: `${ MARKER } old` } ] )
        expect( await run( { github: mine, context: context( 'edited', { body: complete } ) } ) ).toBe( 'updated' )
        const old = fakeGithub( [ { id: 8, user: { type: 'User' }, body: MARKER } ] )
        expect( await run( { github: old, context: context( 'edited', { body: complete } ) } ) ).toBe( 'skipped: no earlier reply' )
        expect( old.rest.issues.createComment ).not.toHaveBeenCalled()
    } )
} )
