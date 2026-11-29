import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const runGit = promisify( execFile )
const root = new URL( '../', import.meta.url )

export async function prepareListingHistory ( cwd = root, remote = 'origin' ) {
    const probe = { cwd, timeout: 2_000 }
    try {
        const shallow = async () => ( await runGit( 'git', ['rev-parse', '--is-shallow-repository'], probe ) ).stdout.trim()
        if ( await shallow() === 'false' ) return true
        const { stdout } = await runGit( 'git', ['rev-parse', 'HEAD'], probe )
        await runGit( 'git', ['fetch', '--unshallow', '--no-tags', remote, stdout.trim()], {
            cwd,
            timeout: 45_000,
            killSignal: 'SIGKILL',
            env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
        } )
        if ( await shallow() === 'false' ) return true
    } catch {
        // The host may strip Git metadata or deny access to the clone remote.
    }

    console.warn( '[Listing dates] History unavailable. Dates are hidden. On Vercel, set VERCEL_DEEP_CLONE=true for doesitarm-api in Production and redeploy.' )
    return false
}

export async function loadListingLineDates ( path, source ) {
    try {
        const { stdout } = await runGit( 'git', [
            'blame', '--line-porcelain', '-w', '-M', 'HEAD', '--', path
        ], { cwd: root, maxBuffer: 4 * 1024 * 1024 } )
        return parseListingLineDates( stdout, source )
    } catch {
        // Some build environments omit Git history.
        return new Map()
    }
}

export function parseListingLineDates ( blame, source ) {
    const dates = new Map()
    const lines = source.split( /\r?\n/u )
    let index, timestamp, boundary
    for ( const line of blame.split( '\n' ) ) {
        const header = /^[0-9a-f]+ \d+ (\d+)(?: \d+)?$/u.exec( line )
        if ( header ) {
            index = Number( header[1] ) - 1
            timestamp = undefined
            boundary = false
        } else if ( line.startsWith( 'committer-time ' ) ) {
            timestamp = Number( line.slice( 'committer-time '.length ) )
        } else if ( line === 'boundary' ) {
            // The earliest available commit in a shallow clone can inherit older lines.
            boundary = true
        } else if ( line.startsWith( '\t' ) && !boundary && timestamp !== undefined && line.slice( 1 ) === lines[index] ) {
            dates.set( index, new Date( timestamp * 1000 ).toISOString() )
        }
    }
    return dates
}

export function listingUpdatedAt ( dates, [start, end] ) {
    let latest
    for ( let index = start; index < end; index++ ) {
        const date = dates.get( index )
        if ( date && ( !latest || date > latest ) ) latest = date
    }
    return latest
}
