// Extend the separately deployed scanner only on the site's app scanner route.
import { ScanCards as BaseCards } from './scan-view-base.js'
import { contributionPayload } from './contribution.js'
export * from './scan-view-base.js'

const saved = new WeakMap()

function appDetails ( row ) {
    const payload = contributionPayload( row )
    if ( !payload?.architectures.length || row.result.bundle_kind === 'audio_plugin' ) return
    const info = JSON.parse( payload.infoPlist )
    const name = info.CFBundleDisplayName || info.CFBundleName || payload.filename?.replace( /\.app$/i, '' )
    if ( !name ) return
    return {
        name: String( name ),
        bundleId: info.CFBundleIdentifier,
        version: String( payload.appVersion ?? '' ),
        minimumMacOS: String( info.LSMinimumSystemVersion ?? '' ),
        architectures: payload.architectures
    }
}

async function save ( details ) {
    const response = await fetch( '/api/subscriptions/app-scans', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( details )
    } )
    if ( !response.ok ) throw new Error( 'Scan unavailable' )
    return ( await response.json() ).id
}

export class ScanCards extends BaseCards {
    showComponents ( row, card, filtered ) {
        // Filters already show individual matching files. Avoid duplicate cards and IDs.
        if ( filtered ) {
            card.components?.remove()
            card.components = null
            return
        }
        if ( card.components ) return
        const disclosure = document.createElement( 'details' )
        disclosure.className = 'result-details'
        const summary = document.createElement( 'summary' )
        const children = [...row.children]
        for ( const child of children ) {
            if ( child.children ) children.push( ...child.children )
        }
        summary.textContent = children.length === 1 ? '1 bundled component' : children.length + ' bundled components'
        const list = document.createElement( 'ul' )
        const more = document.createElement( 'button' )
        more.type = 'button'
        more.className = 'quiet-button'
        more.textContent = 'Show more components'
        let index = 0
        const render = () => {
            const end = Math.min( index + 20, children.length )
            while ( index < end ) {
                const child = children[index++]
                const nested = this.create( child )
                super.patch( child, nested, performance.now() )
                list.append( nested.el )
            }
            more.hidden = index === children.length
        }
        more.addEventListener( 'click', render )
        disclosure.addEventListener( 'toggle', () => {
            if ( disclosure.open && !index ) render()
        } )
        disclosure.append( summary, list, more )
        card.components = disclosure
        card.el.querySelector( '.result-content' ).append( disclosure )
    }

    patch ( row, card, now ) {
        super.patch( row, card, now )
        if ( !row.result || card.submissionChecked ) return
        card.submissionChecked = true
        if ( row.parentBundlePath || row.status === 'canceled' ) return
        const content = card.el.querySelector( '.result-content' )
        const details = appDetails( row )
        if ( !details ) {
            if ( row.kind === 'bundle' ) {
                const note = document.createElement( 'small' )
                note.textContent = 'To submit this app, scan a complete Mac app with a bundle ID and a readable main executable.'
                content.append( note )
            }
            return
        }

        const button = document.createElement( 'button' )
        button.type = 'button'
        button.className = 'quiet-button'
        button.textContent = 'Save scan and submit app'
        button.setAttribute( 'aria-label', 'Save scan and submit app: ' + details.name )
        button.style.cssText = 'display:block;margin-block:.65rem .25rem;background:var(--gold);color:var(--darkest);max-width:100%'
        const status = document.createElement( 'small' )
        status.setAttribute( 'role', 'status' )
        status.style.overflowWrap = 'anywhere'
        status.textContent = ' Shares only this app’s bundle details and processor types.'
        const showId = id => { status.textContent = ' Scan ID: ' + id }
        if ( saved.has( row ) ) showId( saved.get( row ) )
        button.addEventListener( 'click', async () => {
            button.disabled = true
            status.textContent = ' Saving scan…'
            try {
                const id = saved.get( row ) || await save( details )
                saved.set( row, id )
                showId( id )
                location.assign( '/submit?kind=app&scanId=' + id )
            } catch {
                status.textContent = ' Couldn’t save this scan. Try again in a minute.'
            } finally {
                button.disabled = false
            }
        } )
        content.append( button, status )
    }
}
