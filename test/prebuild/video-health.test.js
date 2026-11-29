import { afterEach, expect, it, vi } from 'vitest'

import { hasVideoCompatibilityPanel, verifyVideoLinkStatuses } from '../../scripts/video-health.mjs'

afterEach( () => vi.unstubAllGlobals() )

it( 'requires the watch page to render a compatibility section', () => {
    expect( hasVideoCompatibilityPanel( '<section class="panel" data-video-compatibility><a href="/app/autocad">AutoCAD</a></section>' ) ).toBe( true )
    expect( hasVideoCompatibilityPanel( '<section><p>data-video-compatibility</p></section>' ) ).toBe( false )
} )

it.each([
    [[{ endpoint: '/app/autocad', status: 'native', listingUpdated: '2026-11-20T17:00:00Z' }], true],
    [[{ endpoint: '/app/autocad', status: 'native', listingUpdated: '2026-11-20T17:00:00Z' }, { endpoint: '/app/parallels-desktop' }], false],
    [[], false]
])( 'requires statuses even after a page with no links: %j', async ( appLinks, healthy ) => {
    vi.stubGlobal( 'fetch', vi.fn()
        .mockResolvedValueOnce( Response.json( { items: [{ appLinks: [] }], summary: { total: 2, listingDatesEnabled: true } } ) )
        .mockResolvedValueOnce( Response.json( { items: [{ appLinks }] } ) ) )
    const check = verifyVideoLinkStatuses( 'https://api.doesitarm.com' )
    if ( healthy ) await expect( check ).resolves.toBeUndefined()
    else await expect( check ).rejects.toThrow( 'missing verified video link statuses' )
} )

it.each([
    [true, '2026-11-20T17:00:00Z', true],
    [true, 'invalid date', false],
    [true, undefined, false],
    [false, undefined, false],
    [undefined, undefined, false]
])( 'requires a verified date when enabled=%s and the link date is %s', async ( listingDatesEnabled, listingUpdated, healthy ) => {
    vi.stubGlobal( 'fetch', vi.fn()
        .mockResolvedValueOnce( Response.json( { items: [{ appLinks: [] }], summary: { total: 2, listingDatesEnabled } } ) )
        .mockResolvedValueOnce( Response.json( {
            items: [{ appLinks: [{ endpoint: '/app/autocad', status: 'native', listingUpdated }] }]
        } ) ) )

    const check = verifyVideoLinkStatuses( 'https://api.doesitarm.com' )
    if ( healthy ) await expect( check ).resolves.toBeUndefined()
    else await expect( check ).rejects.toThrow( listingDatesEnabled
        ? 'Listing dates are enabled but the TV API has no dated listings'
        : 'Listing dates are disabled in the production TV API' )
} )
