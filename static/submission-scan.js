{
    const input = document.getElementById( 'scan-id' )
    const form = input.form
    const fields = form.elements
    const status = document.getElementById( 'scan-status' )
    let previous = {}
    let revision = 0

    async function refresh () {
        const current = ++revision
        const app = fields.kind.value === 'app'
        input.disabled = !app
        input.required = app
        document.getElementById( 'app-scan' ).hidden = !app
        for ( const [key, value] of Object.entries( previous ) ) {
            if ( fields[key].value === value ) fields[key].value = ''
        }
        previous = {}
        status.textContent = ''
        input.setCustomValidity( '' )
        if ( !app || !input.value ) return
        input.value = input.value.trim().toLowerCase()
        input.setCustomValidity( 'Enter the ID of a saved app scan.' )
        if ( input.value.length !== 36 ) return
        status.textContent = 'Checking scan…'
        try {
            const response = await fetch( '/api/subscriptions/app-scans', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify( { id: input.value } )
            } )
            if ( !response.ok ) throw new Error( 'Scan unavailable' )
            const scan = await response.json()
            if ( current !== revision ) return
            const minimum = scan.minimum_macos ? ', macOS ' + scan.minimum_macos + ' or later' : ''
            previous = {
                name: scan.name,
                version: scan.version,
                compatibility: scan.architectures + minimum
            }
            if ( !fields.evidence.value ) previous.evidence = 'Does It ARM App Scanner detected ' + scan.architectures + '.'
            for ( const [key, value] of Object.entries( previous ) ) fields[key].value = value
            status.textContent = 'Matched ' + scan.bundle_id + '. Keep the scanned name and version.'
            input.setCustomValidity( '' )
        } catch {
            if ( current === revision ) status.textContent = 'Couldn’t load this scan. Check the ID or scan again.'
        }
    }

    for ( const radio of fields.kind ) radio.addEventListener( 'change', refresh )
    input.addEventListener( 'input', refresh )
    input.value = new URLSearchParams( location.search ).get( 'scanId' ) ||
        new URLSearchParams( location.hash.slice( 1 ) ).get( 'scan' ) || input.value
    refresh()
}
