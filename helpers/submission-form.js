export const submissionsPath = '/api/subscriptions/submissions'
export const submissionTurnstileAction = 'catalog-submission'

export const submissionKinds = {
    app: 'App',
    plugin: 'Plug-in',
    game: 'Game',
    correction: 'Fix a listing'
}

export const submissionLimits = {
    name: 120,
    url: 512,
    version: 80,
    compatibility: 500,
    evidence: 1200,
    email: 254,
    slug: 160
}

export const submissionSlugPattern = /^[a-z0-9]+(?:[-_.][a-z0-9]+)*$/i

export function submissionHref ( { kind, name, q, slug } ) {
    const params = new URLSearchParams( { kind } )
    if ( name ) params.set( 'name', name.slice( 0, submissionLimits.name ) )
    if ( q?.trim() ) params.set( 'q', q.trim().slice( 0, submissionLimits.name ) )
    if ( slug ) params.set( 'slug', slug )
    return `/submit?${ params }`
}
