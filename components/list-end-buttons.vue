<template>
    <div
        class="grid gap-3 sm:flex sm:flex-wrap justify-center"
        data-list-end-buttons
    >
        <LinkButton
            v-for="link in links"
            :key="link.control"
            :href="link.href"
            :data-list-control="link.control"
            class="text-xs min-h-11 justify-center text-center"
            :label="link.label"
            @click="track(link.control)"
            @auxclick.middle="track(link.control)"
        />
    </div>
</template>

<script>

import LinkButton from './link-button.vue'
import { sendEvent } from '~/helpers/service-cards-browser.js'
import { submissionHref } from '~/helpers/submission-form.js'

export default {
    components: {
        LinkButton,
    },
    props: {
        query: {
            type: String,
            required: true,
        },
        kind: {
            type: String,
            default: 'app',
        },
    },
    computed: {
        links () {
            const submit = {
                label: 'Submit on Does It ARM',
                href: submissionHref( { kind: this.kind, q: this.query } ),
                control: 'list-submit'
            }
            if ( this.kind === 'plugin' ) {
                const params = new URLSearchParams({
                    template: 'plugin-request.yml',
                    labels: 'New Plug-in Request',
                })

                if ( this.query.trim().length > 0 ) params.set( 'plugin-name', this.query.trim() )

                return [
                    {
                        label: '🧪 Scan Plug-ins',
                        href: '/plugin-scanner/',
                        control: 'list-scan'
                    },
                    {
                        label: '🙋 Request a Plug-in on GitHub',
                        href: `https://github.com/ThatGuySam/doesitarm/issues/new?${ params.toString() }`,
                        control: 'list-github'
                    },
                    submit
                ]
            }

            return [
                {
                    label: '🧪 Scan Apps',
                    href: '/apple-silicon-app-test/',
                    control: 'list-scan'
                },
                {
                    label: '🙋 Request an App with Github',
                    href: `https://github.com/ThatGuySam/doesitarm/issues?${ new URLSearchParams( { q: `is:issue ${ this.query }` } ) }`,
                    control: 'list-github'
                },
                submit
            ]
        }
    },
    methods: {
        track ( control ) {
            sendEvent( 'click', 'list-end', this.kind, control )
        }
    }
}

</script>
