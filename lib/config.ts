/**
 * App-wide config. The API base is the Chênh server on Vercel; EXPO_PUBLIC_API_BASE overrides it at build time
 * (for a local or preview server).
 */
export const API_BASE_DEFAULT = 'https://chenh-api.vercel.app'

// Expo inlines EXPO_PUBLIC_* only on direct `process.env.X` access, so keep this exact form.
const fromEnv = process.env.EXPO_PUBLIC_API_BASE

export const API_BASE: string = (fromEnv && fromEnv.trim() ? fromEnv.trim() : API_BASE_DEFAULT).replace(/\/+$/, '')

/** The server's host name, shown in Settings (the e2e approves a signature only when it reads the test server). */
export const API_HOST: string = API_BASE.replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, '')

/** Default request timeout for the Chênh API. */
export const API_TIMEOUT_MS = 15_000

/** The attribution guide pairs the words "Data provided by CoinGecko" with a link to coingecko.com. */
export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com'
export const GECKOTERMINAL_ATTRIBUTION_URL = 'https://www.geckoterminal.com'
