// Works out what an app request is still missing and writes the bot's reply.
// Used by .github/workflows/app-request-check.yaml.
// Issue text is untrusted: it is only ever read as text here, never run, and
// nothing the submitter wrote is copied into the reply.

export const MARKER = '<!-- does-it-arm-request-check -->'

const REPO_URL = 'https://github.com/ThatGuySam/doesitarm'
const URL_PATTERN = /https?:\/\/[^\s<>)\]]+/gi

function stripComments ( text ) {
    // Repeat so a comment split around another comment can't survive one pass
    let current = String( text || '' )
    let previous
    do {
        previous = current
        current = current.replace( /<!--[\s\S]*?-->/g, '' )
    } while ( current !== previous )
    return current
}

// Turns "### Heading" blocks from an issue form into [ heading, answer ] pairs
export function parseSections ( body ) {
    return stripComments( body )
        .replace( /\r/g, '' )
        .split( /^#{2,4} +/m )
        .slice( 1 )
        .map( block => {
            const [ heading, ...rest ] = block.split( '\n' )
            const answer = rest.join( '\n' ).trim()
            return [ heading.trim().toLowerCase(), /^_?no response_?$/i.test( answer ) ? '' : answer ]
        } )
}

function findAnswer ( sections, words ) {
    const match = sections.find( ( [ heading ] ) => words.some( word => heading.includes( word ) ) )
    return match ? match[ 1 ] : null
}

export function isAppRequest ( { title = '', body = '', labels = [] } ) {
    if ( labels.some( label => [ 'New App Request', 'App Update' ].includes( label ) ) ) return true
    // Requests opened by an agent through the API carry the form's text but no label
    return /official name of the app/i.test( body || '' ) || /\bapp request\b/i.test( title )
}

const hasUrl = text => ( text || '' ).match( URL_PATTERN ) !== null
const hasVersion = text => /(^|[^\d.])v?\d+(\.\d+)+|\b(version|build|v)[\s:]*\d+/i.test( text || '' )

// A link to one version, not a page that always shows the newest one
function hasVersionedUrl ( text ) {
    return ( ( text || '' ).match( URL_PATTERN ) || [] ).some( url => {
        if ( /\/latest\b/i.test( url ) ) return false
        return /\/releases\/tag\/|\d+[._-]\d+/i.test( url ) || /changelog|release|whats-?new|history/i.test( url )
    } )
}

// Something to look at. "It's arm64" typed out is a claim, so it doesn't count
function hasProof ( text ) {
    return /!\[[^\]]*\]\(|<img\s|user-attachments|user-images\.githubusercontent/i.test( text || '' )
        || /doesitarm\.com\/(apple-silicon-app-test|app-test)\S*[?#/]\w/i.test( text || '' )
}

export function findMissing ( { body = '' } ) {
    const text = stripComments( body )
    const sections = parseSections( body )
    const download = findAnswer( sections, [ 'download' ] )

    return {
        download: !hasUrl( download === null ? text : download ),
        version: !hasVersion( text ),
        release: !hasVersionedUrl( text ),
        proof: !hasProof( text )
    }
}

const ASKS = {
    download: 'A link to the official download page',
    version: 'The exact version you checked, like `1.2.3`',
    release: 'A link to that version\'s release or release notes, not a "latest" link',
    proof: 'A screenshot of that version in the [Apple Silicon App Test](https://doesitarm.com/apple-silicon-app-test/), showing the app name, version and result. It runs in your browser and your app is never uploaded'
}

export function buildReply ( missing ) {
    const asks = Object.keys( ASKS ).filter( key => missing[ key ] )
    const signature = '-- Sincerely, 🦾 Does It ARM Bot'

    if ( asks.length === 0 ) {
        return [
            MARKER,
            '**Thanks for the App Request!!**',
            'I found a download page, a version, release notes and some proof, so there\'s nothing else you need to add right now. Next, it gets reviewed by a person.',
            `Here's [how apps get prioritized](${ REPO_URL }/blob/master/docs/how-apps-get-prioritized.md). If you or your agent want to help while you wait, you can [help check a listing](${ REPO_URL }/blob/master/docs/help-check-a-listing.md).`,
            signature
        ].join( '\n\n' )
    }

    return [
        MARKER,
        '**Thanks for the App Request!!**',
        'Here\'s what I couldn\'t find yet:',
        asks.map( key => `- [ ] ${ ASKS[ key ] }` ).join( '\n' ),
        'Edit your request to add these and I\'ll update this list. You can hand this to your agent too, as long as the links and screenshots are real. If you just use the app and can\'t get something, say so and we\'ll work with what you have.',
        `Requests with everything included get looked at sooner. Here's [how apps get prioritized](${ REPO_URL }/blob/master/docs/how-apps-get-prioritized.md).`,
        'I\'m only a script, so if I missed something that\'s already there, no need to add it again.',
        signature
    ].join( '\n\n' )
}

// Posts one reply per issue. Later edits update that same reply.
export async function run ( { github, context } ) {
    const { issue, action } = context.payload
    const target = { owner: context.repo.owner, repo: context.repo.repo, issue_number: issue.number }
    const labels = issue.labels.map( label => label.name )
    const title = issue.title || ''
    const body = issue.body || ''

    if ( issue.pull_request || !isAppRequest( { title, body, labels } ) ) return 'skipped: not an app request'

    const comments = await github.paginate( github.rest.issues.listComments, { ...target, per_page: 100 } )
    const existing = comments.find( comment => comment.user?.type === 'Bot' && comment.body?.includes( MARKER ) )
    const reply = buildReply( findMissing( { body } ) )

    if ( existing ) {
        if ( existing.body === reply ) return 'unchanged'
        await github.rest.issues.updateComment( { owner: target.owner, repo: target.repo, comment_id: existing.id, body: reply } )
        return 'updated'
    }

    // Editing an older request should not start a new conversation
    if ( action !== 'opened' ) return 'skipped: no earlier reply'

    if ( labels.length === 0 && !/\bupdate\b/i.test( title ) ) {
        await github.rest.issues.addLabels( { ...target, labels: [ 'New App Request' ] } )
    }
    await github.rest.issues.createComment( { ...target, body: reply } )
    return 'created'
}
