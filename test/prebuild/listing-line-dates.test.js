import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, it, vi } from 'vitest'

import { buildReadmeAppList } from '~/helpers/build-app-list.js'
import { parseListingLineDates, prepareListingHistory } from '~/helpers/listing-line-dates.js'

const source = readFileSync( new URL( '../../README.md', import.meta.url ), 'utf8' )
const lines = source.split( '\n' )
const vsCode = lines.findIndex( line => line.startsWith( '* [VS Code]' ) )
const logic = lines.findIndex( line => line.startsWith( '* [Logic Pro]' ) )
const firefox = lines.findIndex( line => line.startsWith( '* [Firefox]' ) )

it( 'uses listing lines and omits history inherited across a shallow boundary', () => {
    const head = '69f2a8d1'
    const blame = [
        `${head} 4 ${vsCode + 1} 1\ncommitter-time 1614972577\n\t${lines[vsCode]}`,
        `${head} 5 ${logic + 1} 1\ncommitter-time 1795846643\nboundary\n\t${lines[logic]}`,
        `${head} 6 ${firefox + 1} 1\ncommitter-time 1795846643\n\t${lines[firefox]} old line`
    ].join( '\n' )
    const lineDates = parseListingLineDates( blame, source )
    const commits = [{ node: {
        committedDate: '2026-11-28T02:00:00Z',
        messageHeadline: 'Mention VS Code, Firefox and Logic Pro in unrelated tooling',
        messageBody: '',
        comments: { edges: [] }
    } }]
    const apps = buildReadmeAppList( { readmeContent: source, scanListMap: new Map(), commits, lineDates } )
    const byName = new Map( apps.map( listing => [listing.name, listing] ) )
    expect( byName.get( 'VS Code' ).lastUpdated.raw ).toBe( commits[0].node.committedDate )
    expect( byName.get( 'VS Code' ).listingUpdated ).toBe( '2021-03-05T19:29:37.000Z' )
    expect( byName.get( 'Logic Pro' ).listingUpdated ).toBeUndefined()
    expect( byName.get( 'Firefox' ).listingUpdated ).toBeUndefined()
} )


it( 'restores the history that owns a line in a shallow Git checkout', async () => {
    const dir = mkdtempSync( join( tmpdir(), 'listing-history-' ) )
    const upstream = join( dir, 'upstream' )
    const shallow = join( dir, 'shallow' )
    const git = ( cwd, ...args ) => execFileSync( 'git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] } )
    const blame = () => git( shallow, 'blame', '--line-porcelain', 'README.md' )
    const text = 'Listing entry\nHeading\n'

    try {
        git( dir, 'init', upstream )
        git( upstream, 'config', 'user.name', 'Test' )
        git( upstream, 'config', 'user.email', 'test@example.com' )
        git( upstream, 'config', 'commit.gpgsign', 'false' )
        git( upstream, 'commit', '--allow-empty', '-m', 'Start repository' )
        writeFileSync( join( upstream, 'README.md' ), 'Listing entry\n' )
        git( upstream, 'add', 'README.md' )
        git( upstream, 'commit', '-m', 'Add listing' )
        writeFileSync( join( upstream, 'README.md' ), text )
        git( upstream, 'commit', '-am', 'Add heading' )
        git( dir, 'clone', '--depth=1', pathToFileURL( upstream ).href, shallow )

        git( shallow, 'remote', 'remove', 'origin' )
        expect( parseListingLineDates( blame(), text ).has( 0 ) ).toBe( false )
        await expect( prepareListingHistory( shallow, pathToFileURL( upstream ).href ) ).resolves.toBe( true )
        expect( git( shallow, 'rev-parse', '--is-shallow-repository' ).trim() ).toBe( 'false' )
        expect( parseListingLineDates( blame(), text ).has( 0 ) ).toBe( true )
    } finally {
        rmSync( dir, { recursive: true, force: true } )
    }
} )

it( 'disables dates with a configuration hint when build history is unavailable', async () => {
    const dir = mkdtempSync( join( tmpdir(), 'listing-history-unavailable-' ) )
    const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} )

    try {
        await expect( prepareListingHistory( dir ) ).resolves.toBe( false )
        expect( warn ).toHaveBeenCalledWith( expect.stringContaining( 'VERCEL_DEEP_CLONE=true' ) )
    } finally {
        warn.mockRestore()
        rmSync( dir, { recursive: true, force: true } )
    }
} )

it( 'skips imported game lines while keeping later edits', () => {
    const imported = '8e628a0e3e74720f56ac898acf1d803865fce796'
    const edited = '69f2a8d1'
    const blame = [
        `${imported} 1 1 1\ncommitter-time 1780770856\n\tImported report`,
        `${edited} 2 2 1\ncommitter-time 1795846643\n\tEdited report`
    ].join( '\n' )
    const dates = parseListingLineDates( blame, 'Imported report\nEdited report', new Set( [imported] ) )

    expect( [...dates.keys()] ).toEqual( [1] )
} )
