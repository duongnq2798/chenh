/**
 * App-wide config. The API base comes from EXPO_PUBLIC_API_BASE at build time.
 * The fallback is a placeholder on the reserved `.invalid` TLD, so a build without the env var fails loudly
 * instead of calling somebody else's server. The lead replaces it once the Vercel project exists.
 */
export const API_BASE_PLACEHOLDER = 'https://chenh-api-not-configured.invalid'

// Expo inlines EXPO_PUBLIC_* only on direct `process.env.X` access, so keep this exact form.
const fromEnv = process.env.EXPO_PUBLIC_API_BASE

export const API_BASE: string = (fromEnv && fromEnv.trim() ? fromEnv.trim() : API_BASE_PLACEHOLDER).replace(/\/+$/, '')

export const API_BASE_IS_PLACEHOLDER = API_BASE === API_BASE_PLACEHOLDER

/** Default request timeout for the Chênh API. */
export const API_TIMEOUT_MS = 15_000

export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api'
export const GECKOTERMINAL_ATTRIBUTION_URL = 'https://www.geckoterminal.com'
