import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

import PluginSearch from '../../components/plugin-search.vue'
import { pluginRecords, pluginVendors, productBySlug, productSummary } from '../../helpers/plugins/catalog.mjs'
import HostPlugins from '../../src/components/listing-parts/host-plugins.astro'
import BuildTable from '../../src/components/plugins/build-table.astro'
import ProductHosts from '../../src/components/plugins/product-hosts.astro'
import PluginPage from '../../src/pages/plugin/[slug].astro'

vi.mock('~/src/layouts/default.astro', async () => {
    const { createComponent, markHTMLString, renderSlot } = await import('astro/runtime/server/index.js')
    return {
        default: createComponent(async (result, _props, slots) => markHTMLString(
            await renderSlot(result, slots.default)
        ))
    }
})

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
    const records = pluginRecords.filter(record => ['dc1a3', 'dexed', 'tal-dub'].includes(record.slug))
    const renderDirectory = async props => parse(await renderToString(createSSRApp(PluginSearch, {
        records, vendors: pluginVendors, ...props
    })))

    it('shows the sort choice and dates in the server-rendered directory', async () => {
        const html = await renderDirectory({ initialSort: 'az' })
        const sort = html.querySelector('label select')
        expect(sort.parentNode.text).toContain('Sort by')
        expect(sort.querySelector('option[selected]').getAttribute('value')).toBe('az')
        expect(html.querySelector('[data-app-slug="dexed"]').text).toMatch(/v1\.1\.1\s*·\s*Nov 2026/)
        expect(html.querySelector('[data-app-slug="dexed"] time').getAttribute('datetime')).toBe('2026-11-27')
        const asset = html.querySelector('[data-app-slug="tal-dub"] time')
        expect(asset.getAttribute('datetime')).toBe('2009-04-20')
        expect(asset.parentNode.text).toContain('File dated Apr 2009')
        const obtained = html.querySelector('[data-app-slug="dc1a3"] time')
        expect(obtained.getAttribute('datetime')).toBe('2026-11-27')
        expect(obtained.parentNode.text).toMatch(/^\s*·\s*Added Nov 2026\s*$/)
    })

    it.each([
        ['dexed', 'Updated Nov 27, 2026'],
        ['tal-dub', 'File dated Apr 20, 2009'],
        ['dc1a3', 'Added Nov 27, 2026'],
    ])('labels the date on the %s product page', async (slug, label) => {
        const container = await AstroContainer.create()
        const html = parse(await container.renderToString(PluginPage, {
            params: { slug },
            request: new Request(`https://doesitarm.com/plugin/${slug}`),
        }))
        expect(html.querySelector('header time')?.parentNode.text.trim()).toBe(label)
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
