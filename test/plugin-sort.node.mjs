import assert from 'node:assert/strict'
import test from 'node:test'

import { browsePlugins } from '../helpers/plugins/browse.mjs'
import { pluginRecords, productDate } from '../helpers/plugins/catalog.mjs'
import { formatReleaseDate, releaseDateLabel } from '../helpers/plugins/release-date.mjs'
import { searchRecords } from '../helpers/plugins/search.mjs'

const record = (name, releasedOn, vendor = 'maker') => ({
    name,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    releasedOn,
    vendor: { slug: vendor, name: vendor },
    aliases: [],
    formats: ['vst3']
})
const names = records => records.map(({ name }) => name)

test('reads the selected day and basis, including older publisher-only snapshots', () => {
    const dated = { releasedOn: '2026-11-01' }
    const releases = [{ releasedOn: null }, dated, { releasedOn: '2026-10-31' }]
    assert.deepEqual(productDate({ releases }), { ...dated, releasedOnBasis: 'publisher-release' })
    assert.deepEqual(productDate({ releases: [{ releasedOn: null }] }), {
        releasedOn: null, releasedOnBasis: null
    })
    const added = { releasedOn: '2026-11-27', releasedOnBasis: 'source-obtained' }
    assert.deepEqual(productDate({ ...added, releases }), added)
    assert.equal(formatReleaseDate(dated.releasedOn), 'Nov 2026')
    assert.equal(formatReleaseDate(dated.releasedOn, true), 'Nov 1, 2026')
    assert.equal(releaseDateLabel(added.releasedOnBasis), 'Added')
    assert.equal(releaseDateLabel('asset-added'), 'File dated')
    assert.equal(releaseDateLabel('publisher-release'), '')
})

test('sorts latest first and places undated products last in alphabetical order', () => {
    const records = [
        record('Zebra', '2026-02-01'),
        record('Delta', null),
        record('Bravo', '2025-12-31'),
        record('Alpha', null),
        record('Charlie', '2026-02-01')
    ]
    assert.deepEqual(names(searchRecords(records)), ['Charlie', 'Zebra', 'Bravo', 'Alpha', 'Delta'])
    assert.deepEqual(names(searchRecords(records, { sort: 'az' })), ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Zebra'])
    assert.equal(records[0].name, 'Zebra')
})

test('takes turns by vendor on the same day while keeping each vendor alphabetical', () => {
    const day = '2025-11-01'
    const records = [
        record('Echo', day, 'big'),
        record('Bravo', day, 'big'),
        record('Delta', day, 'small'),
        record('Alpha', day, 'big'),
        record('Charlie', day, 'small'),
        record('Foxtrot', day, 'third'),
        record('Golf', '2025-10-31', 'third')
    ]
    const expected = ['Alpha', 'Charlie', 'Foxtrot', 'Bravo', 'Delta', 'Echo', 'Golf']
    assert.deepEqual(names(searchRecords(records)), expected)
    assert.deepEqual(names(searchRecords([...records].reverse())), expected)
})

test('interleaves the newest catalog day across bases with stable vendor turns', () => {
    const tied = pluginRecords.filter(record => record.releasedOn === '2026-11-27')
    const expected = ['dc1a3', 'dexed', 'ivgi2', 'mjucjr']
    for (const order of [tied, [...tied].reverse()]) {
        assert.deepEqual(searchRecords(order).map(({ slug }) => slug), expected)
    }
})

test('keeps existing relevance and tie order for text queries under either sort', () => {
    const records = [
        record('Big Echo', '2026-11-01'),
        record('Echo Hall', null),
        record('Echo Room', '2026-10-01'),
        record('Back Room', '2026-12-01', 'echo')
    ]
    const expected = ['Echo Hall', 'Echo Room', 'Big Echo', 'Back Room']
    assert.deepEqual(names(searchRecords(records, { text: 'echo' })), expected)
    assert.deepEqual(names(searchRecords(records, { text: 'echo', sort: 'az' })), expected)
})

test('keeps A–Z and filters shareable across redirects and pages', () => {
    const browse = (params = '', page) => browsePlugins(new URLSearchParams(params), page)
    const recent = browse()
    const alphabetical = browse('sort=az')
    assert.equal(recent.pathname, '/audio-plugins')
    assert.equal(recent.products[0].slug, 'dc1a3')
    assert.equal(alphabetical.products[0].slug, '3bandeq')
    assert.equal(alphabetical.nextPage, '/audio-plugins/page/2?sort=az')
    assert.equal(browse('sort=az', '2').previousPage, '/audio-plugins?sort=az')
    assert.equal(browse('sort=az&q=format:vst3').pathname, '/audio-plugins?q=format%3Avst3&sort=az')
    assert.deepEqual(browse('sort=az&format=vst3'), { redirect: '/audio-plugins?q=format%3Avst3&sort=az' })
    assert.deepEqual(browse('sort=az&q=vst3', '2'), { redirect: '/audio-plugins?q=format%3Avst3&sort=az' })
    assert.equal(browse('sort=recent').pathname, '/audio-plugins')
})
