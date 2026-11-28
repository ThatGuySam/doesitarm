import { describe, expect, it } from 'vitest'

import {
    getDeviceListingBySlug,
    getVideoListingBySlug
} from '~/helpers/site-listings.js'

describe( 'site listing fallbacks', () => {
    it( 'loads known devices from the bundled device list', () => {
        expect( getDeviceListingBySlug( '2026-macbook-air-13-inch-m5' ) ).toMatchObject({
            name: '2026 13-inch MacBook Air with M5',
            endpoint: '/device/2026-macbook-air-13-inch-m5'
        })
    })

    it( 'rebuilds known tv listings from the bundled YouTube source', async () => {
        await expect(
            getVideoListingBySlug( 'install-instagram-app-on-m1-macbook-air-apple-silicon-tutorial-i-vfbmworal6i' )
        ).resolves.toMatchObject({
            endpoint: '/tv/install-instagram-app-on-m1-macbook-air-apple-silicon-tutorial-i-vfbmworal6i'
        })
    })

    it.each([ 'apple-silicon-gaming-is-here', 'constructor', '__proto__' ])( 'returns null for unknown TV slug %s', async slug => {
        await expect(
            getVideoListingBySlug( slug )
        ).resolves.toBeNull()
    })
})
