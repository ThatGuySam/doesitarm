import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

import { buildReadmeAppList } from '~/helpers/build-app-list.js'
import { parseListingLineDates } from '~/helpers/listing-line-dates.js'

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
