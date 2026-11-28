const REDIRECTS = new Map([
    [ '/categories',                { to: '/categories/',                         status: 301 } ],
    [ '/games',                     { to: '/games/',                              status: 301 } ],
    [ '/app/node',                  { to: '/app/nodejs',                          status: 301 } ],
    [ '/app/git',                   { to: '/app/git-version-control',             status: 301 } ],
    [ '/app/electron',              { to: '/app/electron-framework',              status: 301 } ],
    [ '/app/vectornator',           { to: '/app/linearity-curve',                 status: 301 } ],
    [ '/app/obs-studio',            { to: '/app/obs/',                           status: 301 } ],
    [ '/app/obs-studio/',           { to: '/app/obs/',                           status: 301 } ],
    [ '/app/visual-studio-code',    { to: '/app/vs-code/',                       status: 301 } ],
    [ '/app/visual-studio-code/',   { to: '/app/vs-code/',                       status: 301 } ],
    [ '/device/apple-silicon-imac', { to: '/device/m1-imac/',                     status: 307 } ],
    [ '/kind/entertainment',        { to: '/kind/entertainment-and-media-apps/',   status: 301 } ],
    [ '/kind/photo-tools',          { to: '/kind/photo-and-graphic-tools/',        status: 301 } ],
    [ '/%E3%80%82',                 { to: '/',                                    status: 301 } ],
    [ '/\u3002',                    { to: '/',                                    status: 301 } ],
])

// Audio plug-in directory URLs have no trailing slash: /audio-plugins, /audio-plugins/page/2, /plugin/<slug>
const PLUGIN_SLASH_PATTERN = /^(\/audio-plugins(?:\/page\/\d+)?|\/plugin\/[^/]+)\/+$/

export function getRedirectRule ( pathname ) {
    const slashed = pathname.match( PLUGIN_SLASH_PATTERN )

    if ( slashed ) return { to: slashed[1], status: 301 }

    return REDIRECTS.get( pathname ) || null
}

export function isProductionHostname ( hostname ) {
    return [
        'doesitarm.com',
        'www.doesitarm.com'
    ].includes( hostname )
}
