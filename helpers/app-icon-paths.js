import { appListingPath } from './subscription-interests.js'

export const appIconBase = '/app-icon'
export const appIconMapPath = '/app-icons.json'
export const appIconHashPattern = /^[a-f0-9]{64}$/

export function appIconSlug ( endpoint ) {
    if ( typeof endpoint === 'string' ) return appListingPath.exec( endpoint.replace( /\/$/, '' ) )?.[1]
}

export function appIconHash ( map, endpoint ) {
    const slug = appIconSlug( endpoint )
    return slug && Object.hasOwn( map, slug ) ? map[slug] : undefined
}
