/**
 * Typed client for the Chênh server (docs/CONTRACT.md). Every response gets a small shape check,
 * and every failure becomes an ApiError { code, message, status }.
 */
import type { SeekerSignInPayload } from '@solana-mobile/seeker-connect-react-native'
import type { Kind, Report, Unit } from '@/shared/gold'
import { API_BASE, API_TIMEOUT_MS } from './config'

// Types (names follow the contract)

export interface Source {
  endpoint: string
  fetchedAt: string
}

export interface CrossPrice {
  id: string
  symbol: string
  /** Null when CoinGecko /simple/price left that currency out. */
  vnd: number | null
  usd: number | null
  xau: number | null
  lastUpdatedAt?: string | null
}

export interface GoldRef {
  at: string
  vndPerOz: number
  usdPerOz: number
  vndPerLuong: number
  vndPerChi: number
  /** A fraction: -0.0013 = -0.13 %. */
  change24hPct: number | null
  cross: CrossPrice[]
  /** Human-readable basis of the rate (server extra, not in CONTRACT). */
  basis?: string
  source: Source
  sources?: Source[]
}

export interface GoldHistory {
  points: { t: string; vndPerLuong: number }[]
  source: Source
}

export interface SolanaGoldToken {
  symbol: string
  name: string
  mint: string
  coinId?: string
  priceUsd: number | null
  /** A fraction: priceUsd / usdPerOz - 1. */
  vsXauPct: number | null
  reserveUsd: number | null
  volume24hUsd: number | null
  /** GeckoTerminal token info: true = an authority is set, false = none, null = could not tell. */
  mintAuthority: boolean | string | null
  freezeAuthority: boolean | string | null
  gtScore: number | null
}

export interface GoldSolana {
  tokens: SolanaGoldToken[]
  /** USD per troy oz from CoinGecko /exchange_rates (server extra, not in CONTRACT). */
  usdPerOz?: number
  source: Source & { mintsFrom?: string; mintsFetchedAt?: string; xauFrom?: string }
}

export interface AuthNonce {
  payload: SeekerSignInPayload
  token: string
}

export interface AuthVerifyInput {
  token: string
  address: string
  /** base64 */
  signedMessage: string
  /** base64 */
  signature: string
}

export interface AuthSession {
  session: string
  address: string
  sgt: { mint: string } | null
  skr: string | null
  /** 'unavailable' when mainnet did not answer the SGT check (server extra). */
  seekerCheck?: 'ok' | 'unavailable' | (string & {})
  method?: string
}

/** A report before the server fills the reporter and the SGT. */
export type ReportDraft = Omit<Report, 'r' | 'sgt'>

export interface ReportBuild {
  /** base64 unsigned v0 transaction */
  tx: string
  mac: string
  report: Report
  seekerCheck?: string
}

export interface ReportSent {
  signature: string
  explorer: string
}

/** The server sends the whole shared/gold.ts Gap; pct values are fractions. */
export interface FeedPremium {
  kind: Kind
  unit: Unit
  worldValue: number
  premiumSell: number | null
  premiumSellPct: number | null
  premiumBuy?: number | null
  premiumBuyPct?: number | null
  sellBackLoss: number | null
  sellBackLossPct: number | null
  breakEvenPct: number | null
}

export interface FeedItem {
  signature: string
  /** Block time; null when the chain has not given one yet. */
  at: string | null
  path: 'A' | 'B'
  report: Report
  skr: string | null
  verifiedSeeker: boolean
  premium: FeedPremium | null
  /** Every row's premium (server extra). */
  premiums?: (FeedPremium | null)[] | null
  explorer?: string
  /** True when the shop name has the word TEST (smoke tests); such reports never vote in consensus (server extra). */
  test?: boolean
}

export interface Consensus {
  kind: Kind
  /** Null for reports sent without an area (all of them today). */
  area: string | null
  unit?: Unit
  s: number
  basis?: 'verified' | 'unverified'
  devices: number
  verifiedDevices?: number
  unverifiedReporters?: number
}

export interface Feed {
  items: FeedItem[]
  consensus: Consensus[]
  sponsor?: string
  fetchedAt: string
  /** The CoinGecko series the premiums were recomputed from; null when CoinGecko did not answer. */
  premiumSource?: Source | null
}

export interface SeekerStatus {
  sgt: { mint: string } | null
  skr: string | null
}

export interface Health {
  ok: boolean
  sponsor: string | null
  sponsorLamports: number | null
  cluster: string
}

// Errors

/** Client-side codes; server codes (from `{ error: { code } }`) pass through unchanged. */
export type ClientErrorCode = 'network' | 'timeout' | 'bad_response' | 'not_configured' | 'http_error'

export class ApiError extends Error {
  readonly code: ClientErrorCode | (string & {})
  readonly status: number

  constructor(code: ClientErrorCode | (string & {}), message: string, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError
}

// Shape checks

type Check = (v: unknown) => boolean
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str: Check = (v) => typeof v === 'string'
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const bool: Check = (v) => typeof v === 'boolean'
const nullable =
  (c: Check): Check =>
  (v) =>
    v === null || v === undefined || c(v)
const arr =
  (c: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(c)
const shape =
  (spec: Record<string, Check>): Check =>
  (v) =>
    isObj(v) && Object.entries(spec).every(([k, c]) => c(v[k]))
const oneOf =
  (...values: unknown[]): Check =>
  (v) =>
    values.includes(v)

const source = shape({ endpoint: str, fetchedAt: str })
const sgt = nullable(shape({ mint: str }))
const report = shape({ v: oneOf(1), t: str, u: oneOf('luong', 'chi'), rows: arr(isObj) })
const premium = shape({ kind: str, unit: str, worldValue: num })

export const checks = {
  goldRef: shape({
    at: str,
    vndPerOz: num,
    usdPerOz: num,
    vndPerLuong: num,
    vndPerChi: num,
    change24hPct: nullable(num),
    cross: arr(shape({ id: str, symbol: str })),
    source,
  }),
  goldHistory: shape({ points: arr(shape({ t: str, vndPerLuong: num })), source }),
  goldSolana: shape({ tokens: arr(shape({ symbol: str, name: str, mint: str, priceUsd: nullable(num) })), source }),
  authNonce: shape({ payload: isObj, token: str }),
  authSession: shape({ session: str, address: str, sgt, skr: nullable(str) }),
  reportBuild: shape({ tx: str, mac: str, report }),
  reportSent: shape({ signature: str, explorer: str }),
  feed: shape({
    items: arr(
      shape({
        signature: str,
        at: nullable(str),
        path: oneOf('A', 'B'),
        report,
        skr: nullable(str),
        verifiedSeeker: bool,
        premium: nullable(premium),
      }),
    ),
    consensus: arr(shape({ kind: str, area: nullable(str), s: num, devices: num })),
    fetchedAt: str,
  }),
  seeker: shape({ sgt, skr: nullable(str) }),
  health: shape({ ok: bool, sponsor: nullable(str), sponsorLamports: nullable(num), cluster: str }),
} satisfies Record<string, Check>

// Transport

export interface ApiOptions {
  base?: string
  timeoutMs?: number
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

async function request<T>(
  method: 'GET' | 'POST',
  path: string,
  check: Check,
  body?: unknown,
  opts: ApiOptions = {},
): Promise<T> {
  const base = (opts.base ?? API_BASE).replace(/\/+$/, '')
  const doFetch = opts.fetchImpl ?? fetch
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, opts.timeoutMs ?? API_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  opts.signal?.addEventListener('abort', onAbort)

  let res: Response
  try {
    res = await doFetch(base + path, {
      method,
      headers:
        body === undefined
          ? { accept: 'application/json' }
          : { accept: 'application/json', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (e) {
    if (timedOut) throw new ApiError('timeout', `Request timed out: ${method} ${path}`)
    if (opts.signal?.aborted) throw e
    throw new ApiError('network', e instanceof Error ? e.message : 'Network request failed')
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onAbort)
  }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    json = undefined
  }
  if (!res.ok) {
    const err = isObj(json) && isObj(json.error) ? json.error : null
    const code = err && typeof err.code === 'string' ? err.code : 'http_error'
    const message = err && typeof err.message === 'string' ? err.message : `HTTP ${res.status}`
    throw new ApiError(code, message, res.status)
  }
  if (!check(json)) throw new ApiError('bad_response', `Unexpected response shape from ${method} ${path}`, res.status)
  return json as T
}

function query(params: Record<string, string | number | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}

// Endpoints

export const api = {
  goldRef: (o?: ApiOptions) => request<GoldRef>('GET', '/api/gold/ref', checks.goldRef, undefined, o),

  goldHistory: (days = 30, o?: ApiOptions) => {
    const d = Math.min(90, Math.max(1, Math.round(days)))
    return request<GoldHistory>('GET', `/api/gold/history${query({ days: d })}`, checks.goldHistory, undefined, o)
  },

  goldSolana: (o?: ApiOptions) => request<GoldSolana>('GET', '/api/gold/solana', checks.goldSolana, undefined, o),

  authNonce: (address?: string, o?: ApiOptions) =>
    request<AuthNonce>('POST', '/api/auth/nonce', checks.authNonce, address ? { address } : {}, o),

  authVerify: (input: AuthVerifyInput, o?: ApiOptions) =>
    request<AuthSession>('POST', '/api/auth/verify', checks.authSession, input, o),

  reportBuild: (session: string, report: ReportDraft, o?: ApiOptions) =>
    request<ReportBuild>('POST', '/api/report/build', checks.reportBuild, { session, report }, o),

  reportSubmit: (input: { session: string; tx: string; mac: string }, o?: ApiOptions) =>
    request<ReportSent>('POST', '/api/report/submit', checks.reportSent, input, o),

  /** Path B. The report is the one whose canonical bytes the wallet signed, so it carries `r`. */
  reportAnchor: (input: { session: string; report: ReportDraft & { r?: string }; signature: string }, o?: ApiOptions) =>
    request<ReportSent>('POST', '/api/report/anchor', checks.reportSent, input, o),

  feed: (params: { kind?: Kind; area?: string; limit?: number } = {}, o?: ApiOptions) =>
    request<Feed>('GET', `/api/feed${query(params)}`, checks.feed, undefined, o),

  seeker: (address: string, o?: ApiOptions) =>
    request<SeekerStatus>('GET', `/api/seeker/${encodeURIComponent(address)}`, checks.seeker, undefined, o),

  health: (o?: ApiOptions) => request<Health>('GET', '/api/health', checks.health, undefined, o),
}
