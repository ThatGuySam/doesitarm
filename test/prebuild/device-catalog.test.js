import { describe, expect, it } from 'vitest'

import {
    deviceCatalog,
    getListedDeviceListings
} from '~/helpers/device-catalog.js'
import buildDeviceList from '~/helpers/build-device-list.js'

function makeEditorialWordSet ( device ) {
    const pageText = [
        device.name,
        device.description,
        device.seoTitle,
        device.seoDescription,
        ...device.intro,
        ...device.facts.flatMap( fact => [ fact.label, fact.value ] ),
        device.comparison.heading,
        device.comparison.body,
        device.decisionGuide.heading,
        device.decisionGuide.summary,
        ...device.decisionGuide.points,
        device.buyerProfile.primaryReason,
        device.buyerProfile.evidenceSummary,
        ...device.buyerProfile.useCases.flatMap( useCase => [
            useCase.label,
            useCase.description
        ] ),
        ...device.buyerProfile.appCategories.flatMap( category => [
            category.label,
            category.description
        ] )
    ].join( ' ' ).toLowerCase()

    return new Set( pageText.match( /[a-z0-9]+/gu ) )
}

function jaccardSimilarity ( leftWords, rightWords ) {
    const intersectionSize = Array.from( leftWords )
        .filter( word => rightWords.has( word ) )
        .length
    const unionSize = new Set( [
        ...leftWords,
        ...rightWords
    ] ).size

    return intersectionSize / unionSize
}

describe( 'Apple silicon device catalog', () => {
    it( 'lists the six Mac models Apple introduced in 2026', () => {
        const listedDevices = getListedDeviceListings()

        expect( deviceCatalog.schemaVersion ).toBe( 2 )
        expect( deviceCatalog.lastReviewed ).toBe( '2026-07-25' )
        expect( deviceCatalog.buyerIntentMethodology.lastResearched ).toBe( '2026-07-25' )
        expect( listedDevices ).toHaveLength( 6 )
        expect( listedDevices.map( device => device.slug ) ).toEqual([
            '2026-macbook-neo-a18-pro',
            '2026-macbook-air-13-inch-m5',
            '2026-macbook-air-15-inch-m5',
            '2026-macbook-pro-14-inch-m5-pro-m5-max',
            '2026-macbook-pro-16-inch-m5-pro-m5-max',
            '2026-mac-studio-m5-max-m5-ultra'
        ])
        expect( new Set( listedDevices.flatMap( device => device.chips ) ) ).toEqual(
            new Set( [ 'A18 Pro', 'M5', 'M5 Pro', 'M5 Max', 'M5 Ultra' ] )
        )
    })

    it( 'uses the checked-in JSON instead of a remote device endpoint', async () => {
        await expect( buildDeviceList() ).resolves.toEqual( getListedDeviceListings() )
    })

    it( 'keeps every fact traceable to official Apple sources', () => {
        for ( const device of getListedDeviceListings() ) {
            expect( device.releaseYear ).toBe( 2026 )
            expect( device.facts.length ).toBeGreaterThanOrEqual( 8 )
            expect( device.officialSources.length ).toBeGreaterThanOrEqual( 2 )
            expect( device.decisionGuide.points.length ).toBeGreaterThanOrEqual( 3 )

            for ( const source of device.officialSources ) {
                const sourceUrl = new URL( source.url )

                expect( sourceUrl.hostname.endsWith( 'apple.com' ) ).toBe( true )
            }
        }
    })

    it( 'gives each indexable page unique metadata and substantive model facts', () => {
        const listedDevices = getListedDeviceListings()

        expect( new Set( listedDevices.map( device => device.seoTitle ) ).size ).toBe( listedDevices.length )
        expect( new Set( listedDevices.map( device => device.seoDescription ) ).size ).toBe( listedDevices.length )
        expect( new Set( listedDevices.map( device => device.description ) ).size ).toBe( listedDevices.length )
    })

    it( 'defines sourced, device-specific buyer profiles and app mixes', () => {
        const listedDevices = getListedDeviceListings()
        const featuredAppSets = listedDevices.map( device => {
            const profile = device.buyerProfile

            expect( profile.primaryReason.length ).toBeGreaterThan( 40 )
            expect( profile.evidenceSummary.length ).toBeGreaterThan( 80 )
            expect( profile.useCases ).toHaveLength( 4 )
            expect( profile.appCategories ).toHaveLength( 4 )
            expect( profile.featuredAppSlugs ).toHaveLength( 8 )
            expect( profile.researchSources.length ).toBeGreaterThanOrEqual( 2 )
            expect( new Set( profile.featuredAppSlugs ).size ).toBe( 8 )

            for ( const category of profile.appCategories ) {
                expect( Number.isInteger( category.rotationOffset ) ).toBe( true )
                expect( category.rotationOffset ).toBeGreaterThanOrEqual( 0 )
                expect( category.rotationOffset ).toBeLessThanOrEqual( 2 )
            }

            for ( const source of profile.researchSources ) {
                expect( new URL( source.url ).protocol ).toBe( 'https:' )
            }

            return new Set( profile.featuredAppSlugs )
        } )

        for ( const [ leftIndex, leftSet ] of featuredAppSets.entries() ) {
            for ( const rightSet of featuredAppSets.slice( leftIndex + 1 ) ) {
                const sharedAppCount = [ ...leftSet ]
                    .filter( slug => rightSet.has( slug ) )
                    .length

                expect( sharedAppCount ).toBeLessThanOrEqual( 2 )
            }
        }
    })

    it( 'keeps editorial page copy below the project similarity guard', () => {
        const listedDevices = getListedDeviceListings()
        const maximumProjectSimilarity = 0.7

        for ( const [ leftIndex, leftDevice ] of listedDevices.entries() ) {
            for ( const rightDevice of listedDevices.slice( leftIndex + 1 ) ) {
                const similarity = jaccardSimilarity(
                    makeEditorialWordSet( leftDevice ),
                    makeEditorialWordSet( rightDevice )
                )

                expect(
                    similarity,
                    `${ leftDevice.slug } is too similar to ${ rightDevice.slug }`
                ).toBeLessThan( maximumProjectSimilarity )
            }
        }
    })
})
