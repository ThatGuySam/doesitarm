<template>
    <div
        ref="search-container"
        class="search-container w-full space-y-4"
    >
        <slot name="before-search" />

        <div
            ref="search-input"
            class="search-input relative space-y-4"
        >
            <div>
                <input
                    id="search"
                    ref="search"
                    v-model="text"
                    :autofocus="autofocus"
                    aria-label="Type here to Search"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-controls="plugin-suggestions"
                    :aria-expanded="suggestionsOpen ? 'true' : 'false'"
                    :aria-activedescendant="activeSuggestion >= 0 && suggestionsOpen ? `plugin-suggestion-${ activeSuggestion }` : null"
                    aria-describedby="plugin-search-help"
                    class="appearance-none w-full text-white font-hairline sm:text-5xl outline-none bg-transparent p-3"
                    type="search"
                    placeholder="Type to Search"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    enterkeyhint="search"
                    @input="handleInput"
                    @keydown="handleKeydown"
                    @focus="focused = true"
                    @blur="handleBlur"
                >
                <div class="search-input-separator border-white border-t-2" />

                <ul
                    v-show="suggestionsOpen"
                    id="plugin-suggestions"
                    role="listbox"
                    aria-label="Filter suggestions"
                    class="suggestions absolute inset-x-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-gray-700 bg-darker shadow-lg"
                >
                    <li
                        v-for="(suggestion, index) in suggestions"
                        :id="`plugin-suggestion-${ index }`"
                        :key="`${ suggestion.kind }-${ suggestion.value }`"
                        role="option"
                        :aria-selected="index === activeSuggestion ? 'true' : 'false'"
                        :class="[
                            'flex cursor-pointer items-baseline justify-between gap-3 px-4 py-3 text-sm',
                            index === activeSuggestion ? 'bg-darkest text-white' : 'text-gray-300'
                        ]"
                        @mousedown.prevent="applySuggestion(suggestion)"
                        @mousemove="activeSuggestion = index"
                    >
                        <span class="min-w-0 break-words">{{ suggestion.label }}</span>
                        <span class="shrink-0 text-xs opacity-60">{{ suggestion.hint }}</span>
                    </li>
                </ul>
            </div>

            <p
                id="plugin-search-help"
                class="sr-only"
            >
                Type a plug-in or vendor name. Type a format such as vst3, a status such as intel-only, or a vendor name to add a filter chip. Press Enter or choose a suggestion to add it. Backspace on an empty box removes the last chip.
            </p>

            <ul
                v-if="chips.length > 0"
                class="chips flex flex-wrap gap-2"
                aria-label="Active filters"
            >
                <li
                    v-for="chip in chips"
                    :key="`${ chip.kind }-${ chip.value }`"
                >
                    <button
                        type="button"
                        class="chip inline-flex max-w-full items-center gap-1 rounded-lg border-2 border-white border-opacity-50 bg-darkest py-1 pl-2 pr-1 text-xs focus:outline-none"
                        :aria-label="`Remove ${ kindLabels[ chip.kind ] } filter ${ labelFor( chip ) }`"
                        @click="removeChip( chip )"
                    >
                        <span class="opacity-60">{{ kindLabels[ chip.kind ] }}:</span>
                        <span class="min-w-0 break-words font-bold">{{ labelFor( chip ) }}</span>
                        <span
                            class="chip-x inline-flex h-6 w-6 items-center justify-center rounded-md"
                            aria-hidden="true"
                        >✕</span>
                    </button>
                </li>
            </ul>

            <div class="quick-buttons flex flex-wrap gap-2">
                <button
                    v-for="button in quickButtons"
                    :key="button.query"
                    type="button"
                    :class="[
                        'inline-block text-xs rounded-lg py-1 px-2',
                        'border-2 border-white focus:outline-none',
                        hasChip( button.chip ) ? 'border-opacity-50 bg-darkest' : 'border-opacity-0 neumorphic-shadow-inner'
                    ]"
                    :aria-label="`Filter list by ${ button.label }`"
                    :aria-pressed="hasChip( button.chip ) ? 'true' : 'false'"
                    @click="toggleChip( button.chip )"
                >
                    {{ button.label }}
                </button>
            </div>

            <label class="inline-flex items-center gap-2 text-sm">
                Sort by
                <select
                    v-model="displaySort"
                    :disabled="hasSearchText"
                    class="plugin-sort rounded-md border border-gray-700 bg-darker px-2 py-1 text-sm text-white"
                >
                    <option value="recent">Recently updated</option>
                    <option value="az">A–Z</option>
                    <option
                        v-if="hasSearchText"
                        value="relevance"
                    >Relevance</option>
                </select>
            </label>
        </div>

        <div class="slot-wrapper">
            <slot />
        </div>

        <p
            class="sr-only"
            role="status"
            aria-live="polite"
        >
            {{ statusMessage }}
        </p>

        <div
            ref="results-container"
            class="search-container relative divide-y divide-gray-700 w-full rounded-lg border border-gray-700 bg-gradient-to-br from-darker to-dark my-8 px-5"
        >
            <template v-if="listings.length === 0">
                <div class="text-center py-4">
                    <span>No plug-ins found for</span>
                    <span
                        v-for="term in userTerms"
                        :key="term"
                        class="font-bold border rounded px-1 pb-1 mx-1 break-words"
                    >{{ term }}</span>
                </div>

                <div class="w-full flex flex-wrap justify-center gap-3 p-6">
                    <button
                        type="button"
                        class="px-3 py-2 rounded-md text-sm leading-5 font-bold focus:outline-none focus:text-white focus:bg-gray-700 transition duration-150 ease-in-out text-gray-300 hover:bg-darker hover:neumorphic-shadow"
                        @click="clearAll"
                    >
                        Clear filters
                    </button>
                    <LinkButton
                        href="/"
                        :class="[
                            'px-3 py-2 rounded-md text-sm pointer-events-auto focus:outline-none focus:text-white focus:bg-gray-700 transition duration-150 ease-in-out',
                            'text-gray-300 hover:bg-darker hover:neumorphic-shadow'
                        ]"
                        :class-groups="{
                            shadow: 'hover:neumorphic-shadow',
                            bg: 'hover:bg-darker',
                        }"
                        label="🌎 Search Everything"
                    />
                </div>

                <div class="w-full flex flex-col items-center gap-4 pb-6 px-6">
                    <p class="text-center">
                        Not listed? Scan your copy or request it below.
                    </p>
                    <ListEndButtons
                        kind="plugin"
                        :query="text"
                    />
                </div>
            </template>

            <ul
                v-for="(listingsChunk, chunkIndex) in chunkedListings"
                :key="`listings-chunk-${ chunkIndex }`"
                class="listings-container divide-y divide-gray-700"
            >
                <li
                    v-for="listing in listingsChunk"
                    :key="listing.slug"
                    :data-app-slug="listing.slug"
                    class="relative"
                >
                    <a
                        :href="listing.endpoint"
                        class="flex flex-col justify-center inset-x-0 hover:bg-darkest border-2 border-white border-opacity-0 hover:border-opacity-50 focus:outline-none focus:bg-gray-50 duration-300 ease-in-out rounded-lg space-y-2 -mx-5 pl-5 md:pl-20 pr-6 md:pr-64 py-5"
                        style="transition-property: border;"
                    >
                        <div class="absolute hidden left-0 h-12 w-12 rounded-full md:flex items-center justify-center bg-darker">
                            🎛️
                        </div>

                        <h3>{{ listing.name }}</h3>

                        <div class="text-sm leading-5 font-bold">
                            {{ listing.headline }}<span
                                v-if="listing.releasedOn"
                                class="font-normal opacity-75"
                            > · <template v-if="listing.datedVersion">{{ listing.datedVersion }} · </template><template
                                v-if="listing.releasedOnBasis !== 'publisher-release'"
                            >{{ releaseDateLabel( listing.releasedOnBasis ) + ' ' }}</template><time :datetime="listing.releasedOn">{{ formatReleaseDate( listing.releasedOn ) }}</time></span>
                        </div>

                        <div class="text-xs leading-5 font-light opacity-75">
                            {{ listing.vendor.name }} · {{ formatNames( listing ) }}
                        </div>
                    </a>

                    <div class="search-item-options relative md:absolute md:inset-0 w-full pointer-events-none">
                        <div class="search-item-options-container h-full flex justify-center md:justify-end items-center pb-4 md:py-4 md:px-4">
                            <LinkButton
                                :href="listing.endpoint"
                                :class="[
                                    'px-3 py-2 rounded-md text-sm pointer-events-auto focus:outline-none focus:text-white focus:bg-gray-700 transition duration-150 ease-in-out',
                                    'text-gray-300 hover:bg-darker hover:neumorphic-shadow'
                                ]"
                                :class-groups="{
                                    shadow: 'hover:neumorphic-shadow',
                                    bg: 'hover:bg-darker',
                                }"
                                label="Details »"
                            />
                        </div>
                    </div>
                </li>

                <li
                    v-if="showingInitialList && chunkIndex === chunkedListings.length - 1 && ( pageLinks.previousPage || pageLinks.nextPage )"
                    class="list-navigation"
                >
                    <nav
                        class="pagination w-full flex gap-6 justify-center py-4"
                        aria-label="Plug-in directory pages"
                    >
                        <LinkButton
                            v-if="pageLinks.previousPage"
                            :href="pageLinks.previousPage"
                            :class="[
                                'w-32 justify-end',
                                'rounded-md text-sm pointer-events-auto focus:outline-none focus:text-white focus:bg-gray-700 transition duration-150 ease-in-out px-3 py-2',
                                'text-gray-300 hover:bg-darker hover:neumorphic-shadow'
                            ]"
                            :class-groups="{
                                shadow: 'hover:neumorphic-shadow',
                                bg: 'hover:bg-darker',
                            }"
                            label="← Previous"
                        />

                        <LinkButton
                            v-if="pageLinks.nextPage"
                            :href="pageLinks.nextPage"
                            :class="[
                                'w-32',
                                'px-3 py-2 rounded-md text-sm pointer-events-auto focus:outline-none focus:text-white focus:bg-gray-700 transition duration-150 ease-in-out',
                                'text-gray-300 hover:bg-darker hover:neumorphic-shadow'
                            ]"
                            :class-groups="{
                                shadow: 'hover:neumorphic-shadow',
                                bg: 'hover:bg-darker',
                            }"
                            label="Next →"
                        />
                    </nav>
                </li>
            </ul>
        </div>

        <div
            v-if="listings.length > 0"
            class="list-end-area flex justify-center py-6"
        >
            <ListEndButtons
                kind="plugin"
                :query="text"
            />
        </div>
    </div>
</template>

<script>
import scrollIntoView from 'scroll-into-view-if-needed'

import LinkButton from '~/components/link-button.vue'
import ListEndButtons from '~/components/list-end-buttons.vue'
import { browsePageLinks, browsePath, defaultPluginSort, normalizePluginSort } from '~/helpers/plugins/browse-state.mjs'
import { formatReleaseDate, releaseDateLabel } from '~/helpers/plugins/release-date.mjs'
import {
    chipKey,
    chipLabel,
    formatLabels,
    kindLabels,
    parseQuery,
    quickButtons,
    searchRecords,
    serializeQuery,
    suggest
} from '~/helpers/plugins/search.mjs'

export default {
    components: {
        LinkButton,
        ListEndButtons
    },
    props: {
        records: {
            type: Array,
            required: true
        },
        vendors: {
            type: Array,
            required: true
        },
        initialQuery: {
            type: String,
            default: ''
        },
        initialSort: {
            type: String,
            default: defaultPluginSort
        },
        page: {
            type: Number,
            default: 1
        },
        pageSize: {
            type: Number,
            default: 24
        },
        autofocus: {
            type: Boolean,
            default: false
        }
    },
    data () {
        const { chips, text } = parseQuery( this.initialQuery, { vendors: this.vendors } )

        return {
            chips,
            text,
            sort: this.initialSort,
            currentPage: this.page,
            focused: false,
            activeSuggestion: -1,
            suggestionsDismissed: false,
            kindLabels,
            quickButtons
        }
    },
    computed: {
        displaySort: {
            get () {
                return this.hasSearchText ? 'relevance' : this.sort
            },
            set ( value ) {
                this.sort = normalizePluginSort( value )
                this.currentPage = 1
            }
        },
        hasSearchText () {
            return this.text.trim().length > 0
        },
        hasAnyUserTerms () {
            return this.chips.length > 0 || this.hasSearchText
        },
        showingInitialList () {
            return !this.hasAnyUserTerms
        },
        pageLinks () {
            return browsePageLinks( this.currentPage, Math.ceil( this.records.length / this.pageSize ), this.sort )
        },
        listings () {
            const results = searchRecords( this.records, { chips: this.chips, text: this.text, sort: this.sort } )
            if ( this.hasAnyUserTerms ) return results

            const start = ( this.currentPage - 1 ) * this.pageSize

            return results.slice( start, start + this.pageSize )
        },
        // Chunk results to avoid having a parent node with more than 60 child nodes.
        chunkedListings () {
            const listings = [ ...this.listings ]
            const size = 25
            const chunks = []

            while ( listings.length > 0 ) chunks.push( listings.splice( 0, size ) )

            return chunks
        },
        userTerms () {
            return [
                ...this.chips.map( chip => `${ kindLabels[ chip.kind ] }: ${ this.labelFor( chip ) }` ),
                ...this.text.trim().split( /\s+/ ).filter( Boolean )
            ]
        },
        suggestions () {
            if ( !this.focused || this.suggestionsDismissed ) return []
            if ( /\s$/.test( this.text ) ) return []

            return suggest( this.text, { vendors: this.vendors, chips: this.chips } )
        },
        suggestionsOpen () {
            return this.suggestions.length > 0
        },
        statusMessage () {
            if ( !this.hasAnyUserTerms ) return ''

            return `${ this.listings.length } ${ this.listings.length === 1 ? 'plug-in' : 'plug-ins' } found`
        },
        browseUrl () {
            const query = serializeQuery( { chips: this.chips, text: this.text } )

            return browsePath( this.currentPage, query, this.sort )
        }
    },
    watch: {
        browseUrl ( target ) {
            this.syncUrl( target )
        },
        suggestions () {
            this.activeSuggestion = -1
        }
    },
    methods: {
        formatReleaseDate,
        labelFor ( chip ) {
            return chipLabel( chip, this.vendors )
        },
        formatNames ( listing ) {
            return listing.formats.map( format => formatLabels[ format ] ).join(' · ')
        },
        hasChip ( chip ) {
            return this.chips.some( existing => chipKey( existing ) === chipKey( chip ) )
        },
        addChip ( chip ) {
            if ( !this.hasChip( chip ) ) this.chips = [ ...this.chips, chip ]
        },
        removeChip ( chip ) {
            this.chips = this.chips.filter( existing => chipKey( existing ) !== chipKey( chip ) )
            this.$refs.search?.focus()
        },
        toggleChip ( chip ) {
            if ( this.hasChip( chip ) ) {
                this.chips = this.chips.filter( existing => chipKey( existing ) !== chipKey( chip ) )
                return
            }

            this.addChip( chip )
        },
        clearAll () {
            this.chips = []
            this.text = ''
            this.$refs.search?.focus()
        },
        // Words that spell a format, status, or vendor become chips once the word is finished.
        commitText ( { commitLast } ) {
            const parsed = parseQuery( this.text, { vendors: this.vendors, commitLast } )

            if ( parsed.chips.length === 0 ) return false

            parsed.chips.forEach( chip => this.addChip( chip ) )
            this.text = parsed.text.length > 0 && /\s$/.test( this.text ) ? `${ parsed.text } ` : parsed.text

            return true
        },
        applySuggestion ( suggestion ) {
            const words = this.text.split( /(\s+)/ )

            // Drop the word being typed, keep everything before it.
            while ( words.length && words[ words.length - 1 ].trim() === '' && words.length > 1 ) words.pop()
            words.pop()
            this.text = words.join( '' )
            this.addChip( { kind: suggestion.kind, value: suggestion.value } )
            this.suggestionsDismissed = false
            this.$refs.search?.focus()
        },
        handleInput () {
            this.focused = true
            this.suggestionsDismissed = false
            this.commitText( { commitLast: false } )
            this.scrollInputToTop()
        },
        handleBlur () {
            this.focused = false
        },
        handleKeydown ( event ) {
            this.focused = true
            const count = this.suggestions.length

            if ( event.key === 'ArrowDown' && count > 0 ) {
                event.preventDefault()
                this.activeSuggestion = ( this.activeSuggestion + 1 ) % count
                return
            }

            if ( event.key === 'ArrowUp' && count > 0 ) {
                event.preventDefault()
                this.activeSuggestion = ( this.activeSuggestion - 1 + count ) % count
                return
            }

            if ( event.key === 'Enter' ) {
                event.preventDefault()

                if ( this.activeSuggestion >= 0 && count > 0 ) {
                    this.applySuggestion( this.suggestions[ this.activeSuggestion ] )
                    return
                }

                this.commitText( { commitLast: true } )
                return
            }

            if ( event.key === 'Escape' ) {
                if ( this.suggestionsOpen ) {
                    event.preventDefault()
                    this.suggestionsDismissed = true
                    return
                }
            }

            if ( event.key === 'Backspace' && this.text.length === 0 && this.chips.length > 0 ) {
                this.chips = this.chips.slice( 0, -1 )
            }
        },
        scrollInputToTop () {
            scrollIntoView( this.$refs[ 'search-input' ], {
                block: 'nearest',
                behavior: 'smooth'
            } )
        },
        syncUrl ( target ) {
            if ( typeof window === 'undefined' ) return

            try {
                window.history.replaceState( window.history.state, '', target )
            } catch {}
        }
    }
}
</script>

<style scoped>
.plugin-sort {
    color-scheme: dark;
}

.chip:focus-visible,
.quick-buttons button:focus-visible,
.plugin-sort:focus-visible,
.suggestions {
    outline: 2px solid oklch(83% 0.09 280);
    outline-offset: 2px;
}

.chip:hover .chip-x,
.chip:focus-visible .chip-x {
    background: rgb(255 255 255 / 0.15);
}

.suggestions {
    outline: none;
}

.chips button {
    min-block-size: 2.25rem;
}

.quick-buttons button {
    min-block-size: 2rem;
}
</style>
