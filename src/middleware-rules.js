import catalogListingAliases from '../data/catalog-listing-aliases.json' with { type: 'json' }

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
    // Listings renamed from their scan names in the unreported scan audit (PR #1163)
    [ '/app/115',                               { to: '/app/115-desktop',                                status: 301 } ],
    [ '/app/apachedirectorystudio',             { to: '/app/apache-directory-studio',                    status: 301 } ],
    [ '/app/avidemux28app',                     { to: '/app/avidemux',                                   status: 301 } ],
    [ '/app/browserstacklocal',                 { to: '/app/browserstack-local',                         status: 301 } ],
    [ '/app/camera-settings',                   { to: '/app/logitech-camera-settings',                   status: 301 } ],
    [ '/app/cheat-engine-73',                   { to: '/app/cheat-engine',                               status: 301 } ],
    [ '/app/corel-font-manager-2021',           { to: '/app/corel-font-manager',                         status: 301 } ],
    [ '/app/corel-photo-paint-2021',            { to: '/app/corel-photo-paint',                          status: 301 } ],
    [ '/app/covenant-eyes',                     { to: '/app/victory-shield-covenant-eyes',               status: 301 } ],
    [ '/app/cradlehub',                         { to: '/app/cradle-hub',                                 status: 301 } ],
    [ '/app/crealityprint',                     { to: '/app/creality-print',                             status: 301 } ],
    [ '/app/democracy3',                        { to: '/app/democracy-3',                                status: 301 } ],
    [ '/app/deskcover-pro',                     { to: '/app/deskcover',                                  status: 301 } ],
    [ '/app/eclipse-inst',                      { to: '/app/eclipse-installer',                          status: 301 } ],
    [ '/app/eso',                               { to: '/app/the-elder-scrolls-online-eso',               status: 301 } ],
    [ '/app/icons8',                            { to: '/app/pichon-icons8',                              status: 301 } ],
    [ '/app/jetdrivetoolbox',                   { to: '/app/jetdrive-toolbox',                           status: 301 } ],
    [ '/app/kingsoft-kdocs-mac',                { to: '/app/kingsoft-kdocs',                             status: 301 } ],
    [ '/app/libreelec',                         { to: '/app/libreelec-usb-sd-creator',                   status: 301 } ],
    [ '/app/loupe-browser-6',                   { to: '/app/loupe-browser',                              status: 301 } ],
    [ '/app/maltego-4121',                      { to: '/app/maltego',                                    status: 301 } ],
    [ '/app/mocha-pro-20205',                   { to: '/app/mocha-pro',                                  status: 301 } ],
    [ '/app/movavi-video-converter-22-premium', { to: '/app/movavi-video-converter',                     status: 301 } ],
    [ '/app/movavi-video-converter-21-premium', { to: '/app/movavi-video-converter',                     status: 301 } ],
    [ '/app/outline',                           { to: '/app/outline-client',                             status: 301 } ],
    [ '/app/philharmonik-2',                    { to: '/app/miroslav-philharmonik-2',                    status: 301 } ],
    [ '/app/photoscapex',                       { to: '/app/photoscape-x',                               status: 301 } ],
    [ '/app/pico8',                             { to: '/app/pico-8',                                     status: 301 } ],
    [ '/app/retroactive-right-click-to-open',   { to: '/app/retroactive',                                status: 301 } ],
    [ '/app/secondlife',                        { to: '/app/second-life-viewer',                         status: 301 } ],
    [ '/app/slicer-41120210226',                { to: '/app/3d-slicer-slicer',                           status: 301 } ],
    [ '/app/smartreporter-demo',                { to: '/app/smartreporter',                              status: 301 } ],
    [ '/app/soapui-572',                        { to: '/app/soapui',                                     status: 301 } ],
    [ '/app/sqlitestudio',                      { to: '/app/letos-sqlitestudio',                         status: 301 } ],
    [ '/app/stonesoft-vpn-client',              { to: '/app/forcepoint-vpn-client-stonesoft-vpn-client', status: 301 } ],
    [ '/app/timeular',                          { to: '/app/early-timeular',                             status: 301 } ],
    [ '/app/touchbarnyancat',                   { to: '/app/touchbar-nyancat',                           status: 301 } ],
    [ '/app/tutanota-desktop',                  { to: '/app/tuta-mail-tutanota-desktop',                 status: 301 } ],
    [ '/app/vcv-rack-2-free',                   { to: '/app/vcv-rack',                                   status: 301 } ],
    [ '/app/welinkmeeting',                     { to: '/app/huawei-cloud-meeting-welinkmeeting',         status: 301 } ],
    [ '/app/ytd',                               { to: '/app/ytd-video-downloader',                       status: 301 } ],
    // Listings renamed or merged in the GitHub notification backlog update
    [ '/app/imazing-2',                         { to: '/app/digidna-imazing',                            status: 301 } ],
    [ '/app/creative-cloud',                    { to: '/app/adobe-creative-cloud',                       status: 301 } ],
    [ '/app/sonos-s1-controller',               { to: '/app/sonos',                                      status: 301 } ],
    [ '/app/oversightinstaller',                { to: '/app/oversight',                                  status: 301 } ],
    [ '/app/oversight-installer',               { to: '/app/oversight',                                  status: 301 } ],
    [ '/device/apple-silicon-imac', { to: '/device/m1-imac/',                     status: 307 } ],
    [ '/kind/entertainment',        { to: '/kind/entertainment-and-media-apps/',   status: 301 } ],
    [ '/kind/photo-tools',          { to: '/kind/photo-and-graphic-tools/',        status: 301 } ],
    [ '/%E3%80%82',                 { to: '/',                                    status: 301 } ],
    [ '/\u3002',                    { to: '/',                                    status: 301 } ],
])

// Audio plug-in directory URLs have no trailing slash: /audio-plugins, /audio-plugins/page/2, /plugin/<slug>
const PLUGIN_SLASH_PATTERN = /^(\/audio-plugins(?:\/page\/\d+)?|\/plugin\/[^/]+)\/+$/

// Old listing URLs with a current compatibility page for the same product or game.
export const legacyListingRedirects = new Map([
    ...Object.entries( catalogListingAliases ).flatMap( ([from, to]) => [
        [from, to],
        [`${ from }/benchmarks`, `${ to }/benchmarks`]
    ] ),
    [ '/app/applepibaker', '/app/applepi-baker' ],
    [ '/app/ausweisapp2', '/app/ausweisapp' ],
    [ '/app/bitwig-studio/benchmarks', '/app/bitwig-studio' ],
    [ '/app/exodus/benchmarks', '/app/exodus' ],
    [ '/app/pluraleyes-4', '/app/maxon-pluraleyes' ],
    [ '/app/rust/benchmarks', '/app/rust' ],
    [ '/app/soapui-571', '/app/soapui' ],
    [ '/app/work/benchmarks', '/app/work' ],
    [ '/game/american-truck-simulator', '/app/american-truck-simulator' ],
    [ '/game/baldurs-gate-3', '/tv/baldurs-gate-3-on-apple-m1-performance-review-i-bzfj7ukg86k' ],
    [ '/game/baldurs-gate-3/benchmarks', '/tv/baldurs-gate-3-on-apple-m1-performance-review-i-bzfj7ukg86k' ],
    [ '/game/bastion', '/tv/bastion-m1-apple-silicon-macbook-air-2020-i-c3dnd3kuv-o' ],
    [ '/game/batman-arkham-city', '/tv/batman-arkham-city-60-fps-m1-apple-silicon-macbook-air-2020-benchmark-and-gameplay-i-t2xpvjhcfxa' ],
    [ '/game/batman-arkham-city/benchmarks', '/tv/batman-arkham-city-60-fps-m1-apple-silicon-macbook-air-2020-benchmark-and-gameplay-i-t2xpvjhcfxa' ],
    [ '/game/bioshock-2-remastered', '/tv/bioshock-2-remastered-60-fps-smooth-on-m1-macbook-air-apple-silicon-gameplay-i-2suumfue24u' ],
    [ '/game/bioshock-remastered', '/tv/bioshock-remastered-macbook-pro-m5-14-inch-or-16gb-fps-performance-test-i-0lifgb2kdli' ],
    [ '/game/borderlands-2', '/tv/borderlands-2-on-apple-silicon-macbook-air-m1-gaming-benchmark-i-th3cc717ce4' ],
    [ '/game/borderlands-3', '/tv/borderlands-3-m1-apple-silicon-macbook-air-2020-multiplayer-fps-gameplay-and-benchmark-i-migpcli1tng' ],
    [ '/game/borderlands-3/benchmarks', '/tv/borderlands-3-m1-apple-silicon-macbook-air-2020-multiplayer-fps-gameplay-and-benchmark-i-migpcli1tng' ],
    [ '/game/cities-skylines', '/tv/cities-skylines-m1-apple-silicon-macbook-air-2020-benchmark-and-gameplay-i-idskzuscqwq' ],
    [ '/game/cities-skylines/benchmarks', '/tv/cities-skylines-m1-apple-silicon-macbook-air-2020-benchmark-and-gameplay-i-idskzuscqwq' ],
    [ '/game/civilization-beyond-earth', '/tv/civilization-beyond-earth-m1-apple-silicon-macbook-air-2020-gameplay-and-benchmark-i-gwsqh4olxyk' ],
    [ '/game/civilization-v', '/tv/civilization-v-m1-apple-silicon-macbook-air-2020-strategy-gameplay-benchmark-i-pssgeigyvho' ],
    [ '/game/civilization-vi', '/tv/civilization-vi-on-apple-silicon-macbook-air-m1-benchmark-i-rrlvhwf2fzg' ],
    [ '/game/civilization-vi/benchmarks', '/tv/civilization-vi-on-apple-silicon-macbook-air-m1-benchmark-i-rrlvhwf2fzg' ],
    [ '/game/command-and-conquer-red-alert-3', '/tv/command-and-conquer-red-alert-3-apple-silicon-crossoverwine-macbook-air-2020-gameplay-i-tw7iyukksr0' ],
    [ '/game/company-of-heroes-2', '/tv/company-of-heroes-2-m1-apple-silicon-macbook-air-2020-real-time-strategy-gameplay-i-w-mrgy5sguw' ],
    [ '/game/crusader-kings-iii', '/tv/crusader-kings-iii-rosetta-2-m1-apple-silicon-mac-macbook-air-2020-i-th2zlcdbh3o' ],
    [ '/game/crysis', '/tv/crysis-m1-apple-silicon-crossoverwine-macbook-air-2020-i-30aev1cyym' ],
    [ '/game/csgo', '/tv/csgo-opengl-rosetta-2-mac-studio-m1-ultra-48-gpu-cores-64-gb-ram-i-4x3scbzrzpi' ],
    [ '/game/csgo/benchmarks', '/tv/csgo-opengl-rosetta-2-mac-studio-m1-ultra-48-gpu-cores-64-gb-ram-i-4x3scbzrzpi' ],
    [ '/game/deus-ex-mankind-divided', '/tv/deus-ex-mankind-divided-m1-apple-silicon-macbook-air-2020-gameplay-and-benchmark-i-ntzqiertc8s' ],
    [ '/game/deus-ex-mankind-divided/benchmarks', '/tv/deus-ex-mankind-divided-m1-apple-silicon-macbook-air-2020-gameplay-and-benchmark-i-ntzqiertc8s' ],
    [ '/game/devil-may-cry-5', '/tv/devil-may-cry-5-m1-apple-silicon-crossoverwine-macbook-air-2020-i-3efceuhrtfq' ],
    [ '/game/diablo-3', '/tv/diablo-iii-rosetta-2-macbook-pro-2021-m1-max-32-gb-i-lewud0gk3tm' ],
    [ '/game/dirt-4', '/tv/dirt-4-rosetta-2-m1-apple-silicon-mac-macbook-air-2020-i-mguulqe27tk' ],
    [ '/game/dirt-rally', '/tv/dirt-rally-mac-m1-playable-60fps-mac-mini-m1-8gb-i-kkrexw8vczu' ],
    [ '/game/dirt-rally/benchmarks', '/tv/dirt-rally-mac-m1-playable-60fps-mac-mini-m1-8gb-i-kkrexw8vczu' ],
    [ '/game/disco-elysium', '/tv/disco-elysium-m1-apple-silicon-macbook-air-2020-i-z9ib458puks' ],
    [ '/game/divinity-original-sin', '/game/divinity-original-sin-1' ],
    [ '/game/divinity-original-sin-ii', '/tv/divinity-original-sin-2-m1-apple-silicon-macbook-air-2020-rpg-gameplay-i-40lhb1yvkac' ],
    [ '/game/dosbox', '/app/dosbox' ],
    [ '/game/dota-2', '/tv/dota-2-on-apple-silicon-macbook-air-m1-gaming-benchmark-i-wvgjwfdwai8' ],
    [ '/game/dota-2/benchmarks', '/tv/dota-2-on-apple-silicon-macbook-air-m1-gaming-benchmark-i-wvgjwfdwai8' ],
    [ '/game/dragon-quest-xi', '/tv/dragon-quest-11-4k-performance-test-on-m4-max-bright-vs-dark-areas-i-gack4-stcoq' ],
    [ '/game/dying-light', '/app/dyinglightgame' ],
    [ '/game/dying-light/benchmarks', '/tv/dying-light-m1-apple-silicon-macbook-air-2020-i-rrbu-mgunya' ],
    [ '/game/euro-truck-simulator-2', '/tv/euro-truck-simulator-2-on-m4-max-1440p-all-settings-gameplay-i-n2ouxwwqfsc' ],
    [ '/game/euro-truck-simulator-2/benchmarks', '/tv/euro-truck-simulator-2-on-m4-max-1440p-all-settings-gameplay-i-n2ouxwwqfsc' ],
    [ '/game/f1-2017', '/tv/f1-2017-m1-apple-silicon-macbook-air-2020-i-p8pqsafk-4y' ],
    [ '/game/final-fantasy-xiv', '/app/final-fantasy-xiv-online' ],
    [ '/game/firewatch', '/tv/firewatch-m1-apple-silicon-macbook-air-2020-walking-simulator-gameplay-i-renxconrlly' ],
    [ '/game/fortnite', '/tv/fortnite-on-apple-silicon-macbook-air-m1-benchmark-i-gyxav9ou81u' ],
    [ '/game/frostpunk', '/tv/frostpunk-now-on-macos-m1-apple-silicon-macbook-air-2020-i-28pvmhgxxc' ],
    [ '/game/frostpunk/benchmarks', '/tv/frostpunk-now-on-macos-m1-apple-silicon-macbook-air-2020-i-28pvmhgxxc' ],
    [ '/game/grand-theft-auto-v', '/tv/grand-theft-auto-v-parallels-vs-crossover-m1-mac-macbook-air-2020-i-qhf9lcrvhz0' ],
    [ '/game/grand-theft-auto-v/benchmarks', '/tv/grand-theft-auto-v-parallels-vs-crossover-m1-mac-macbook-air-2020-i-qhf9lcrvhz0' ],
    [ '/game/grim-fandango-remastered', '/app/grim-fandango-remastered' ],
    [ '/game/guild-wars-2', '/tv/guild-wars-2-steam-crossover-macbook-pro-2021-m1-max-32-gb-i-uji7zgt2kuo' ],
    [ '/game/guild-wars-2/benchmarks', '/tv/guild-wars-2-steam-crossover-macbook-pro-2021-m1-max-32-gb-i-uji7zgt2kuo' ],
    [ '/game/hades', '/tv/hades-macbook-pro-m5-14-inch-or-16gb-fps-performance-test-i-q5sph8cbrsi' ],
    [ '/game/hearts-of-iron-4', '/tv/hearts-of-iron-iv-m1-apple-silicon-macbook-air-2020-grand-strategy-gameplay-i-fufv90injlk' ],
    [ '/game/hearts-of-iron-iv', '/tv/hearts-of-iron-iv-m1-apple-silicon-macbook-air-2020-grand-strategy-gameplay-i-fufv90injlk' ],
    [ '/game/heroes-of-the-storm', '/tv/heroes-of-the-storm-m1-apple-silicon-macbook-air-2020-i-4d6qxyjmu8m' ],
    [ '/game/hollow-knight', '/tv/hollow-knight-m1-apple-silicon-macbook-air-2020-i-6fzbwt7indy' ],
    [ '/game/house-flipper', '/app/house-flipper-game' ],
    [ '/game/league-of-legends', '/tv/league-of-legends-on-apple-silicon-macbook-air-m1-gaming-benchmark-i-dg2lxzcorvy' ],
    [ '/game/league-of-legends/benchmarks', '/tv/league-of-legends-on-apple-silicon-macbook-air-m1-gaming-benchmark-i-dg2lxzcorvy' ],
    [ '/game/mad-max', '/tv/mad-max-m1-apple-silicon-macbook-air-2020-gameplay-i-4pw6pv4a4m' ],
    [ '/game/medieval-ii-total-war', '/game/total-war-medieval-ii-definitive-edition' ],
    [ '/game/metro-last-light-redux', '/tv/metro-last-light-redux-m1-apple-silicon-macbook-air-2020-i-mamoh19na' ],
    [ '/game/middle-earth-shadow-of-mordor', '/tv/middle-earth-shadow-of-mordor-m1-apple-silicon-macbook-air-2020-benchmark-and-gameplay-i-9lzwa7reddm' ],
    [ '/game/middle-earth-shadow-of-mordor/benchmarks', '/tv/middle-earth-shadow-of-mordor-m1-apple-silicon-macbook-air-2020-benchmark-and-gameplay-i-9lzwa7reddm' ],
    [ '/game/old-school-runescape', '/tv/old-school-runescape-on-apple-silicon-m1-macbook-air-benchmarks-i-n0z8a0cxzb0' ],
    [ '/game/parkitect', '/tv/parkitect-m1-apple-silicon-macbook-air-2020-theme-park-management-gameplay-i-lvtubbiwuc' ],
    [ '/game/parkitect/benchmarks', '/tv/parkitect-m1-apple-silicon-macbook-air-2020-theme-park-management-gameplay-i-lvtubbiwuc' ],
    [ '/game/path-of-exile', '/tv/path-of-exile-60-fps-m1-update-patch-m1-apple-silicon-macbook-air-2020-i-r1dgvbkxmfy' ],
    [ '/game/path-of-exile/benchmarks', '/tv/path-of-exile-60-fps-m1-update-patch-m1-apple-silicon-macbook-air-2020-i-r1dgvbkxmfy' ],
    [ '/game/pillars-of-eternity-ii-deadfire', '/tv/pillars-of-eternity-ii-deadfire-m1-apple-silicon-macbook-air-2020-rpg-gameplay-i-cjolcuhg-qi' ],
    [ '/game/rise-of-the-tomb-raider', '/tv/rise-of-the-tomb-raider-on-macbook-air-m4-24gb-ram-or-13-inch-mac-gaming-fps-and-performance-i-i6sfzfbto3g' ],
    [ '/game/rocket-league', '/tv/rocket-league-online-multiplayer-crossover-21-heroic-m1-apple-silicon-mac-macbook-air-2020-i-ylios2cwhe' ],
    [ '/game/rocket-league/benchmarks', '/tv/rocket-league-online-multiplayer-crossover-21-heroic-m1-apple-silicon-mac-macbook-air-2020-i-ylios2cwhe' ],
    [ '/game/runescape', '/app/runescape' ],
    [ '/game/rust', '/tv/rust-on-apple-silicon-macbook-air-m1-gaming-benchmark-i-wcsqh7pui98' ],
])

const goneListingPath = '/app/adobe-zii-2021-617'

export function getGoneResponse ( pathname ) {
    if ( pathname.replace( /\/$/, '' ) !== goneListingPath ) return null

    return new Response( 'This listing has been removed.', {
        status: 410,
        headers: { 'Cache-Control': 'no-store' }
    } )
}

export function getRedirectRule ( pathname ) {
    const slashed = pathname.match( PLUGIN_SLASH_PATTERN )

    if ( slashed ) return { to: slashed[1], status: 301 }

    const rule = REDIRECTS.get( pathname )
    if ( rule ) return rule

    const destination = legacyListingRedirects.get( pathname.replace( /\/$/, '' ) )
    return destination ? { to: destination, status: 301 } : null
}

export function isProductionHostname ( hostname ) {
    return [
        'doesitarm.com',
        'www.doesitarm.com'
    ].includes( hostname )
}
