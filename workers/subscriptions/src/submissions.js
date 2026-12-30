import { submissionKinds, submissionLimits, submissionSlugPattern } from '../../../helpers/submission-form.js'

const githubIssuesUrl = 'https://api.github.com/repos/ThatGuySam/doesitarm/issues'
export const issueUrlPattern = /^https:\/\/github\.com\/ThatGuySam\/doesitarm\/issues\/[1-9]\d*$/

export function parseCatalogSubmission ( body ) {
    if ( typeof body.kind !== 'string' || !Object.hasOwn( submissionKinds, body.kind ) ) return null

    const fields = {}
    for ( const [field, maximum] of Object.entries( submissionLimits ) ) {
        const value = body[field] ?? ''
        if ( typeof value !== 'string' || value.length > maximum ) return null
        fields[field] = value.replace( /\r\n?/g, '\n' )
            .replace( /[\p{Cc}\p{Cf}]/gu, character => character === '\n' || character === '\t' ? character : '' )
            .trim()
    }

    fields.name = fields.name.replace( /\s+/g, ' ' )
    if ( !fields.name || !fields.evidence || !/^https?:\/\//i.test( fields.url ) || /\s/.test( fields.url ) ) return null

    const product = URL.parse( fields.url )
    if ( !product || product.username || product.password ) return null
    if ( fields.slug && !submissionSlugPattern.test( fields.slug ) ) return null

    return { ...fields, kind: body.kind, slug: body.kind === 'correction' ? fields.slug : '' }
}

export async function hashSubmissionIp ( connection, secret ) {
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey( 'raw', encoder.encode( secret ), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'] )
    const digest = await crypto.subtle.sign( 'HMAC', key, encoder.encode( `catalog-submission:${ connection }` ) )
    return Array.from( new Uint8Array( digest ), byte => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' )
}

export async function saveSubmission ( database, submission, ipHash ) {
    const nameKey = submission.name.normalize( 'NFKC' ).toLowerCase()
    // One conditional write on D1's primary so concurrent requests cannot both insert.
    const row = await database.prepare( `
        INSERT INTO submissions (kind, name, name_key, product_url, version, compatibility, evidence, email, listing_slug, ip_hash, scan_id)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11
        WHERE NOT EXISTS (
            SELECT 1 FROM submissions WHERE kind = ?1 AND name_key = ?3 AND ip_hash = ?10
            AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')
        )
        RETURNING id
    ` ).bind( submission.kind, submission.name, nameKey, submission.url, submission.version,
        submission.compatibility, submission.evidence, submission.email, submission.slug, ipHash, submission.scan?.id ?? null ).first()

    if ( row ) return row

    const existing = await database.prepare( `
        SELECT issue_url FROM submissions WHERE kind = ?1 AND name_key = ?2 AND ip_hash = ?3
        ORDER BY created_at DESC LIMIT 1
    ` ).bind( submission.kind, nameKey, ipHash ).first()
    return { issueUrl: existing?.issue_url }
}

function publicText ( value, { email }, remoteIp ) {
    let text = value
    for ( const privateValue of [email, remoteIp].filter( Boolean ) ) {
        text = text.replaceAll( new RegExp( RegExp.escape( privateValue ), 'gi' ), '[redacted]' )
    }

    return text.replace( /[\w.+%-]+@(?:[\w-]+\.)+[\w-]+/g, '[redacted]' )
        .replace( /(?:<[^<>\n]*>|\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[\da-f]*:[\da-f:]*:[\da-f:.]+\b)/gi, match =>
            match.startsWith( '<' ) ? match.replace( /</g, '‹' ).replace( />/g, '›' ) : '[redacted]' )
        .replace( /[@`]/g, character => character === '@' ? '' : '′' )
}

export function makeSubmissionIssue ( submission, remoteIp ) {
    const { kind, name, url, version, evidence, compatibility, slug } = submission
    const field = ( label, value ) => {
        const text = publicText( value, submission, remoteIp )
        // Fenced plain text keeps pasted links and GitHub references inert.
        return `### ${ label }\n\n${ text ? '```text\n' + text + '\n```' : '_Not provided_' }`
    }
    const context = [version && `Version: ${ version }`, compatibility,
        slug && `Listing slug: ${ slug }`, kind === 'game' && 'Request type: Game'].filter( Boolean ).join( '\n' )
    const label = kind === 'plugin' ? 'New Plug-in Request' : kind === 'correction' ? 'App Update' : 'New App Request'
    const title = publicText( name, submission, remoteIp ).replace( /[#<>\[\]]/g, '' ).trim() || submissionKinds[kind]
    const fields = kind === 'plugin' ? [
        field( 'Plug-in name', name ),
        field( 'Vendor or developer', '' ),
        field( 'Formats you use or that the vendor offers', '' ),
        field( 'Version you tested or looked at', version ),
        field( 'Official download or product page', url ),
        field( 'Apple Silicon status, if you know it', compatibility || 'Unknown' ),
        field( 'What you tried', evidence ),
        field( 'Host or DAW and version', '' ),
        field( 'Additional context', '' )
    ] : [
        field( 'The official name of the app', name ),
        field( 'Is there a supported version available on a stable release channel?', '' ),
        field( 'Proposed App Status', '🔶 Unknown, more info needed' ),
        field( 'Proposed App Category', '' ),
        field( 'Related Issue Tracker Links or discussion', evidence ),
        field( 'An Official App Download Page', url ),
        field( 'Full Screenshot with the App and Activity Monitor(if self reporting) or Silicon Info', '' ),
        field( 'Additional Context', context )
    ]

    return { title: `${ label }: ${ title }`, body: fields.join( '\n\n' ), labels: [label, 'submitted-via-form'] }
}

export async function createSubmissionIssue ( env, id, submission, remoteIp ) {
    const token = env.GITHUB_ISSUES_TOKEN?.trim()
    if ( !token ) return

    const database = env.SUBSCRIPTIONS_DB
    try {
        // Reserve attempts atomically across isolates. Failed attempts also consume quota.
        const reserved = await database.prepare( `
            UPDATE submissions SET issue_attempted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE id = ?1 AND issue_attempted_at IS NULL
            AND (SELECT count(*) FROM submissions
                WHERE issue_attempted_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')) < 10
            AND (SELECT count(*) FROM submissions
                WHERE issue_attempted_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')) < 40
            RETURNING id
        ` ).bind( id ).first()
        if ( !reserved ) return

        const response = await fetch( githubIssuesUrl, {
            method: 'POST',
            headers: {
                Accept: 'application/vnd.github+json',
                Authorization: `Bearer ${ token }`,
                'Content-Type': 'application/json',
                'User-Agent': 'Does-It-ARM-submissions',
                'X-GitHub-Api-Version': '2022-11-28'
            },
            body: JSON.stringify( makeSubmissionIssue( submission, remoteIp ) ),
            redirect: 'error',
            signal: AbortSignal.timeout( 8000 )
        } )
        if ( response.status !== 201 ) {
            console.error( 'Submission GitHub request failed.', id, response.status )
            return
        }

        const { html_url: issueUrl } = await response.json()
        if ( typeof issueUrl !== 'string' || !issueUrlPattern.test( issueUrl ) ) {
            console.error( 'Submission GitHub response had no valid issue link.', id )
            return
        }

        try {
            await database.prepare( `
                UPDATE submissions SET issue_status = 'issue_created', issue_url = ?2 WHERE id = ?1
            ` ).bind( id, issueUrl ).run()
        } catch {
            console.error( 'Submission GitHub link could not be saved.', id )
        }
        return issueUrl
    } catch {
        console.error( 'Submission GitHub delivery failed.', id )
    }
}

export async function notifySubmission ( env, id, submission ) {
    const to = env.SERVICE_NOTIFY_TO?.trim()
    const from = env.SERVICE_NOTIFY_FROM?.trim()
    if ( !env.SERVICE_EMAIL || !to || !from ) {
        console.warn( 'Submission email skipped: notification is not configured.', id )
        return
    }

    try {
        await env.SERVICE_EMAIL.send( {
            from: { email: from, name: 'Does It ARM' },
            to,
            ...( submission.email ? { replyTo: submission.email } : {} ),
            subject: `Does It ARM submission #${ id } (${ submissionKinds[submission.kind] })`,
            text: [
                submission.name,
                ...( submission.scan ? [
                    `Scan ID: ${ submission.scan.id }`,
                    `Bundle ID: ${ submission.scan.bundle_id }`,
                    `Architectures: ${ submission.scan.architectures }`,
                    `Minimum macOS: ${ submission.scan.minimum_macos || '–' }`
                ] : [] ),
                `Product page: ${ submission.url }`,
                `Listing slug: ${ submission.slug || '–' }`,
                `Version: ${ submission.version || '–' }`,
                `Apple Silicon / Rosetta: ${ submission.compatibility || '–' }`,
                `Reply email: ${ submission.email || '–' }`,
                '',
                'What they tried or where they saw it',
                submission.evidence
            ].join( '\n' )
        } )
        await env.SUBSCRIPTIONS_DB.prepare( `
            UPDATE submissions SET email_sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?1
        ` ).bind( id ).run()
    } catch {
        console.error( 'Submission email delivery or recording failed.', id )
    }
}
