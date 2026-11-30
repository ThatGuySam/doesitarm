import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { describe, expect, it } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

import PluginSearch from '../../components/plugin-search.vue'
import { pluginRecords, pluginVendors, productBySlug, productSummary } from '../../helpers/plugins/catalog.mjs'
import HostPlugins from '../../src/components/listing-parts/host-plugins.astro'
import BuildTable from '../../src/components/plugins/build-table.astro'
import ProductHosts from '../../src/components/plugins/product-hosts.astro'

describe('plug-in evidence markup', () => {
    it('renders an Intel-only AAX build separately from Universal Audio Units', async () => {
        const container = await AstroContainer.create()
        const product = productBySlug.get('proteus')
        const html = await container.renderToString(BuildTable, { props: { release: productSummary(product).release } })
        const rows = parse(html).querySelectorAll('tbody tr')
        const aax = rows.find(row => row.querySelector('th').text.includes('AAX'))
        const au = rows.find(row => row.querySelector('th').text.includes('AU (AUv2)'))
        expect(aax.querySelector('td').text).toContain('Intel-only')
        expect(au.querySelector('td').text).toContain('Universal')
        expect(aax.querySelector('time').getAttribute('datetime')).toBe('2026-11-27')
        expect(aax.querySelector('code').text).toMatch(/^[a-f0-9]{64}$/)
        expect(aax.querySelector('a').getAttribute('href')).toBe('https://github.com/GuitarML/Proteus/releases/tag/v1.2')
    })

    it('shows format support on plug-in listings without claiming that the plug-in passed', async () => {
        const container = await AstroContainer.create()
        const html = await container.renderToString(ProductHosts, { props: { product: productBySlug.get('dexed') } })
        expect(html).toContain('AU (AUv2) format loads in')
        expect(html).toContain('href="/app/logic-pro"')
        expect(html).toContain('Loading this plug-in in these hosts is unverified.')
        expect(html).not.toContain('Verified hosts')
    })

    it('omits the host section when there are no exact qualifying results', async () => {
        const container = await AstroContainer.create()
        const html = await container.renderToString(HostPlugins, { props: { endpoint: '/app/ableton' } })
        expect(html.trim()).toBe('')
    })
})


describe('plug-in release date markup', () => {
    const records = pluginRecords.filter(record => ['dexed', 'tal-dub'].includes(record.slug))
    const renderDirectory = async props => parse(await renderToString(createSSRApp(PluginSearch, {
        records, vendors: pluginVendors, ...props
    })))

    it('shows the sort choice and dates in the server-rendered directory', async () => {
        const html = await renderDirectory({ initialSort: 'az' })
        const sort = html.querySelector('label select')
        expect(sort.parentNode.text).toContain('Sort by')
        expect(sort.querySelector('option[selected]').getAttribute('value')).toBe('az')
        expect(html.querySelector('[data-app-slug="dexed"]').text).toMatch(/v1\.1\.1\s*·\s*Nov 2026/)
        expect(html.querySelector('time').getAttribute('datetime')).toBe('2026-11-27')
        expect(html.querySelector('[data-app-slug="tal-dub"] time')).toBeNull()
    })

    it('reflects relevance while searching by name', async () => {
        const html = await renderDirectory({ initialSort: 'az', initialQuery: 'dexed' })
        const sort = html.querySelector('label select')
        expect(sort.hasAttribute('disabled')).toBe(true)
        expect(sort.querySelector('option[selected]').text).toBe('Relevance')
        expect(html.querySelector('[data-app-slug="dexed"]')).not.toBeNull()
        expect(html.querySelector('[data-app-slug="tal-dub"]')).toBeNull()
    })
})
