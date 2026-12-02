import { appListingPath } from './subscription-interests.js'

export const appIconBase = '/app-icon'
export const appIconMapPath = '/app-icons.json'
export const appIconHashPattern = /^[a-f0-9]{64}$/

export function appIconSlug ( endpoint ) {
    return appListingPath.exec( endpoint?.replace( /\/$/, '' ) )?.[1]
}
