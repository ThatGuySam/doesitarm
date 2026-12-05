const iconSelector = 'img[data-app-icon]'

export function observeAppIcons ( root ) {
    const images = root.querySelectorAll( iconSelector )
    const searches = root.querySelectorAll( '[data-app-icon-search]' )
    if ( !images.length && !searches.length ) return

    function markLoaded ( event ) {
        const image = event.target
        if ( image.matches?.( iconSelector ) && image.naturalWidth > 0 && !image.hasAttribute( 'data-icon-ready' ) ) {
            image.setAttribute( 'data-icon-ready', 'loaded' )
        }
    }

    function restoreFallback ( event ) {
        const image = event.target
        if ( image.matches?.( iconSelector ) ) image.removeAttribute( 'data-icon-ready' )
    }

    function checkCached ( image ) {
        if ( image.complete && image.naturalWidth > 0 && !image.hasAttribute( 'data-icon-ready' ) ) {
            image.setAttribute( 'data-icon-ready', 'cached' )
        }
    }

    root.addEventListener( 'load', markLoaded, true )
    root.addEventListener( 'error', restoreFallback, true )
    images.forEach( checkCached )

    if ( !searches.length ) return
    const observer = new MutationObserver( records => {
        for ( const { addedNodes } of records ) {
            for ( const node of addedNodes ) {
                if ( node.matches?.( iconSelector ) ) checkCached( node )
                else node.querySelectorAll?.( iconSelector ).forEach( checkCached )
            }
        }
    } )
    searches.forEach( container => {
        observer.observe( container, { childList: true, subtree: true } )
    } )
}
