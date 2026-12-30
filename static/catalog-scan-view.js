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
    patch ( row, card, now ) {
        super.patch( row, card, now )
        if ( !row.result || card.submissionChecked ) return
        card.submissionChecked = true
        const details = appDetails( row )
        if ( !details ) return

        const button = document.createElement( 'button' )
        button.type = 'button'
        button.className = 'quiet-button'
        button.textContent = 'Save scan and submit app'
        button.setAttribute( 'aria-label', 'Save scan and submit ' + details.name )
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
                location.assign( '/submit?kind=app#scan=' + id )
            } catch {
                status.textContent = ' Couldn’t save this scan. Try again in a minute.'
            } finally {
                button.disabled = false
            }
        } )
        card.el.querySelector( '.result-content' ).append( button, status )
    }
}
