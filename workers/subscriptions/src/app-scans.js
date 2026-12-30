import { ARCHITECTURE_NAMES } from '../../../helpers/scan-allowlist.js'

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

export async function findScan ( db, id ) {
    if ( typeof id !== 'string' || !uuid.test( id ) ) return null
    return db.prepare( 'SELECT * FROM app_scans WHERE id = ?' ).bind( id ).first()
}

function safeText ( value, limit ) {
    return typeof value === 'string' && value.length <= limit && !/[\\/\p{Cc}\p{Cf}]/u.test( value )
}

export async function recordScan ( db, body ) {
    const { bundleId, name, version = '', minimumMacOS = '', architectures } = body
    if ( typeof bundleId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,254}$/.test( bundleId ) ||
        !safeText( name, 120 ) || !name.trim() || !safeText( version, 80 ) || !safeText( minimumMacOS, 40 ) ||
        !Array.isArray( architectures ) || !architectures.length || architectures.length > ARCHITECTURE_NAMES.length ||
        !architectures.every( arch => ARCHITECTURE_NAMES.includes( arch ) ) ) return null

    const id = crypto.randomUUID()
    await db.prepare( `INSERT INTO app_scans (id, bundle_id, name, version, minimum_macos, architectures)
        VALUES (?, ?, ?, ?, ?, ?)` )
        .bind( id, bundleId, name.trim(), version.trim(), minimumMacOS.trim(), [...new Set( architectures )].join( ', ' ) ).run()
    return { id }
}

export function matchesScan ( submission, scan ) {
    const key = name => name.normalize( 'NFKC' ).trim().replace( /\s+/g, ' ' ).toLowerCase()
    return scan && key( submission.name ) === key( scan.name ) && ( !scan.version || submission.version === scan.version )
}
