// Shared by the initial directory render and the hydrated search component.
import { defaultPluginSort } from './browse-state.mjs'

export const formatLabels = {
    auv2: 'AU (AUv2)',
    auv3: 'AUv3',
    vst2: 'VST2',
    vst3: 'VST3',
    clap: 'CLAP',
    aax: 'AAX',
    standalone: 'Standalone'
}

// Chip values for the format kind. A group chip stands for several stored formats.
export const formatChips = {
    au: { label: 'AU', formats: ['auv2', 'auv3'] },
    auv2: { label: 'AU (AUv2)', formats: ['auv2'] },
    auv3: { label: 'AUv3', formats: ['auv3'] },
    vst: { label: 'VST', formats: ['vst2', 'vst3'] },
    vst2: { label: 'VST2', formats: ['vst2'] },
    vst3: { label: 'VST3', formats: ['vst3'] },
    clap: { label: 'CLAP', formats: ['clap'] },
    aax: { label: 'AAX', formats: ['aax'] },
    standalone: { label: 'Standalone', formats: ['standalone'] }
}

// Status chips match the verdict of the highlighted release.
export const statusChips = {
    native: { label: 'Native Support', icon: '✅', verdicts: ['native', 'universal', 'separate-downloads'] },
    universal: { label: 'Universal', icon: '✅', verdicts: ['universal'] },
    'apple-silicon': { label: 'Apple Silicon only', icon: '✅', verdicts: ['native'] },
    'intel-only': { label: 'Intel-only', icon: '🔶', verdicts: ['intel-only', 'legacy'] },
    mixed: { label: 'Mixed', icon: '⚠️', verdicts: ['mixed'] }
}

const formatWords = new Map([['app', 'standalone'], ['au2', 'auv2'], ['au3', 'auv3']])
const statusWords = new Map([
    ['intel', 'intel-only'], ['intelonly', 'intel-only'], ['arm', 'apple-silicon'], ['arm-only', 'apple-silicon'],
    ['apple-silicon-only', 'apple-silicon'], ['applesilicon', 'apple-silicon'], ['varies', 'mixed']
])
const bareStatusWords = new Set(['native', 'universal', 'intel-only', 'mixed', 'intel'])
// Words that become chips only when typed as plain words.
const bareFormats = new Set(Object.keys(formatChips))

export const kindOrder = ['status', 'format', 'vendor']
export const kindLabels = { format: 'Format', vendor: 'Vendor', status: 'Status' }

export const quickButtons = Object.entries(statusChips).map(([value, chip]) => ({
    label: `${chip.icon} ${chip.label}`,
    query: `status:${value}`,
    chip: { kind: 'status', value }
}))

export const normalize = text => String(text ?? '').toLowerCase().normalize('NFKD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

export function chipLabel ({ kind, value }, vendors = []) {
    if (kind === 'format') return formatChips[value]?.label ?? value
    if (kind === 'status') return statusChips[value]?.label ?? value
    return vendors.find(vendor => vendor.slug === value)?.name ?? value
}

export const chipKey = chip => `${chip.kind}:${chip.value}`

export function chipFromValue (kind, raw, vendors = []) {
    const value = String(raw ?? '').trim().replace(/^"|"$/g, '')
    const lower = value.toLowerCase()
    if (kind === 'format') {
        const key = formatWords.get(lower) ?? lower
        return Object.hasOwn(formatChips, key) ? { kind, value: key } : null
    }
    if (kind === 'status') {
        const key = statusWords.get(lower) ?? lower
        return Object.hasOwn(statusChips, key) ? { kind, value: key } : null
    }
    if (kind === 'vendor') {
        const wanted = normalize(value)
        if (!wanted) return null
        const match = vendors.find(vendor => vendor.slug === lower || normalize(vendor.name) === wanted || normalize(vendor.slug) === wanted)
        return match ? { kind, value: match.slug } : null
    }
    return null
}

const kindAliases = { format: 'format', fmt: 'format', vendor: 'vendor', by: 'vendor', status: 'status', arch: 'status' }

// Split on spaces, keeping "quoted phrases" and key:"quoted phrases" together.
export function tokenize (query) {
    return [...String(query ?? '').matchAll(/(?:[^\s"]+:)?"[^"]*"|\S+/g)].map(match => match[0])
}

/**
 * Turn a query string into chips and remaining free text.
 * `key:value` tokens (format:, vendor:, status:) become chips when the value is valid and
 * stay as text when it is not. With `commitLast` false, the final unfinished word stays
 * text so that typing never converts a prefix mid-word. Bare format/status words and
 * exact vendor names become chips as soon as they are followed by a space.
 */
export function parseQuery (query, { vendors = [], commitLast = true } = {}) {
    const chips = []
    const text = []
    const tokens = tokenize(query)
    const endsOpen = !commitLast && !/\s$/.test(String(query ?? '')) && tokens.length > 0
    const add = chip => { if (!chips.some(existing => chipKey(existing) === chipKey(chip))) chips.push(chip) }

    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index]
        const open = endsOpen && index === tokens.length - 1
        const keyed = token.match(/^([a-z]+):(.*)$/i)
        if (keyed && Object.hasOwn(kindAliases, keyed[1].toLowerCase())) {
            const chip = chipFromValue(kindAliases[keyed[1].toLowerCase()], keyed[2], vendors)
            if (chip && !open) { add(chip); continue }
            text.push(token)
            continue
        }
        if (!open) {
            const lower = token.toLowerCase()
            if (bareFormats.has(lower) || formatWords.has(lower)) { add({ kind: 'format', value: formatWords.get(lower) ?? lower }); continue }
            const status = bareStatusWords.has(lower) ? statusWords.get(lower) ?? lower : null
            if (status) { add({ kind: 'status', value: status }); continue }
            // Longest run of words that spells a vendor name, e.g. native instruments.
            let taken = 0
            for (let length = Math.min(4, tokens.length - index - (endsOpen ? 1 : 0)); length >= 1 && !taken; length--) {
                const phrase = tokens.slice(index, index + length).join(' ')
                if (phrase.includes('"') || /:/.test(phrase)) continue
                const chip = chipFromValue('vendor', phrase, vendors)
                if (chip && (length > 1 || normalize(phrase).length >= 3)) { add(chip); taken = length }
            }
            if (taken) { index += taken - 1; continue }
        }
        text.push(token)
    }
    return { chips, text: text.join(' ') }
}

export function serializeQuery ({ chips = [], text = '' }) {
    const parts = chips.map(chip => {
        const value = chip.value
        return `${chip.kind}:${/\s/.test(value) ? `"${value}"` : value}`
    })
    const free = String(text ?? '').trim()
    return [...parts, free].filter(Boolean).join(' ')
}

export function suggest (typed, { vendors = [], chips = [], limit = 8 } = {}) {
    const word = normalize(String(typed ?? '').split(/\s+/).pop())
    if (!word) return []
    const taken = new Set(chips.map(chipKey))
    const found = []
    const push = (chip, label, hint) => {
        if (!taken.has(chipKey(chip))) found.push({ ...chip, label, hint })
    }
    for (const [value, chip] of Object.entries(formatChips)) {
        if (normalize(value).startsWith(word) || normalize(chip.label).startsWith(word)) push({ kind: 'format', value }, chip.label, 'Format')
    }
    for (const [value, chip] of Object.entries(statusChips)) {
        if (normalize(value).startsWith(word) || normalize(chip.label).startsWith(word)) push({ kind: 'status', value }, chip.label, 'Status')
    }
    const vendorMatches = vendors.map(vendor => {
        const name = normalize(vendor.name)
        const rank = name.startsWith(word) ? 0 : name.split(' ').some(part => part.startsWith(word)) ? 1 : name.includes(word) && word.length >= 3 ? 2 : -1
        return { vendor, rank }
    }).filter(({ rank }) => rank >= 0).sort((a, b) => a.rank - b.rank || b.vendor.count - a.vendor.count || a.vendor.name.localeCompare(b.vendor.name, 'en'))
    for (const { vendor } of vendorMatches) push({ kind: 'vendor', value: vendor.slug }, vendor.name, `Vendor · ${vendor.count} plug-in${vendor.count === 1 ? '' : 's'}`)
    return found.slice(0, limit)
}

// Records are the compact product projection built by catalog.mjs.
function verdictFor (record, chips) {
    const wanted = chips.filter(chip => chip.kind === 'format').flatMap(chip => formatChips[chip.value].formats)
    const pool = wanted.length ? wanted.filter(format => record.formatVerdicts[format]) : []
    const verdicts = new Set((pool.length ? pool : Object.keys(record.formatVerdicts).filter(format => format !== 'standalone')).map(format => record.formatVerdicts[format]))
    if (!verdicts.size) return record.verdict
    return verdicts.size === 1 ? [...verdicts][0] : 'mixed'
}

export function matchesChips (record, chips) {
    const formatGroups = chips.filter(chip => chip.kind === 'format')
    if (!formatGroups.every(chip => formatChips[chip.value].formats.some(format => record.formats.includes(format)))) return false
    const vendorChips = chips.filter(chip => chip.kind === 'vendor')
    if (vendorChips.length && !vendorChips.some(chip => chip.value === record.vendor.slug)) return false
    const statusList = chips.filter(chip => chip.kind === 'status')
    if (statusList.length) {
        const verdict = verdictFor(record, chips)
        if (!statusList.some(chip => statusChips[chip.value].verdicts.includes(verdict))) return false
    }
    return true
}

export function textRank (record, text) {
    const words = normalize(text).split(' ').filter(Boolean)
    if (!words.length) return 0
    const name = normalize(record.name)
    const names = [name, ...record.aliases.map(normalize)]
    const haystack = [...names, normalize(record.vendor.name)].join(' ')
    if (!words.every(word => haystack.includes(word))) return -1
    const phrase = words.join(' ')
    if (names.some(candidate => candidate.startsWith(phrase))) return 1
    if (names.some(candidate => candidate.includes(phrase))) return 2
    if (words.every(word => names.some(candidate => candidate.includes(word)))) return 3
    return 4
}

function sortRecords (records, sort) {
    const alphabetical = records.sort((a, b) =>
        a.name.localeCompare(b.name, 'en') || a.slug.localeCompare(b.slug, 'en'))
    if (sort === 'az') return alphabetical

    const byDate = new Map()
    const undated = []
    for (const record of alphabetical) {
        if (!record.releasedOn) {
            undated.push(record)
            continue
        }
        if (!byDate.has(record.releasedOn)) byDate.set(record.releasedOn, new Map())
        const byVendor = byDate.get(record.releasedOn)
        if (!byVendor.has(record.vendor.slug)) byVendor.set(record.vendor.slug, [])
        byVendor.get(record.vendor.slug).push(record)
    }

    const dated = [...byDate.keys()].sort().reverse().flatMap(date => {
        const rounds = []
        // Each vendor takes a turn in the order of its first alphabetical record.
        for (const queue of byDate.get(date).values()) {
            queue.forEach((record, index) => (rounds[index] ??= []).push(record))
        }
        return rounds.flat()
    })
    return [...dated, ...undated]
}

export function searchRecords (records, { chips = [], text = '', sort = defaultPluginSort } = {}) {
    const filtered = records.filter(record => matchesChips(record, chips))
    if (!String(text ?? '').trim()) return sortRecords(filtered, sort)

    const matched = []
    filtered.forEach((record, index) => {
        const rank = textRank(record, text)
        if (rank >= 0) matched.push({ record, rank, index })
    })
    return matched.sort((a, b) => a.rank - b.rank || a.index - b.index).map(({ record }) => record)
}

// Old ?format= &arch= &vendor= links become one q string for a 301.
export function legacyQuery (params, vendors) {
    const tokens = []
    for (const [param, kind] of [['format', 'format'], ['arch', 'status'], ['vendor', 'vendor']]) {
        const raw = params.get(param)
        if (!raw) continue
        const chip = chipFromValue(kind, raw, vendors)
        if (!chip) return null
        tokens.push(chipKey(chip))
    }
    return tokens.join(' ')
}
