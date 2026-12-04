/**
 * CoinGecko Pro client (server only). TTLs follow research/seeker/BRIEF.md §4.1.
 * Nothing from here is written onchain, and nothing is kept longer than 24 h (in-memory cache only).
 */
import { cached, onClearCache } from './cache'
import { env } from './env'

export const CG_BASE = 'https://pro-api.coingecko.com/api/v3'

export class UpstreamError extends Error {
  constructor(
    public status: number,
    public path: string,
  ) {
    super(`CoinGecko HTTP ${status} on ${path}`)
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * After a failed call, the same path is not asked again for this long: every attempt can cost a credit from the
 * shared monthly budget, and without this each incoming request during an outage or a 429 would make up to
 * three more upstream calls.
 */
export const FAIL_BACKOFF_MS = 15_000
const failedUntil = new Map<string, { until: number; err: unknown }>()
onClearCache(() => {
  failedUntil.clear()
  budgetFailUntil = 0
})

/** One GET with timeout and a small retry on 429/5xx. The key goes only in the header. */
async function getJson<T>(path: string, { timeoutMs = 12_000, retries = 2 } = {}): Promise<T> {
  const key = env.coingeckoKey()
  const failed = failedUntil.get(path)
  if (failed && failed.until > Date.now()) throw failed.err
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(CG_BASE + path, {
        headers: { accept: 'application/json', 'x-cg-pro-api-key': key },
        signal: ctrl.signal,
        cache: 'no-store',
      })
      if (res.status === 429 || res.status >= 500) {
        lastErr = new UpstreamError(res.status, path)
        if (attempt < retries) await sleep(400 * 2 ** attempt)
        continue
      }
      if (!res.ok) throw new UpstreamError(res.status, path)
      failedUntil.delete(path)
      return (await res.json()) as T
    } catch (e) {
      lastErr = e
      if (e instanceof UpstreamError && e.status < 500 && e.status !== 429) break
      if (attempt < retries) await sleep(300 * 2 ** attempt)
    } finally {
      clearTimeout(timer)
    }
  }
  // Only UpstreamError leaves this module, so routes map it to a 502 and never echo a raw fetch error.
  const err = lastErr instanceof UpstreamError ? lastErr : new UpstreamError(0, path)
  if (failedUntil.size > 200) failedUntil.clear()
  failedUntil.set(path, { until: Date.now() + FAIL_BACKOFF_MS, err })
  throw err
}

/* ---------- budget guard ---------- */

const LOW_BUDGET = 20_000
let budgetFailUntil = 0

/** 2 when the key has fewer than 20k monthly calls left, else 1. Checked at most hourly. */
export async function ttlFactor(): Promise<number> {
  if (Date.now() < budgetFailUntil) return 1
  try {
    const key = await cached('cg:/key', 60 * 60_000, () =>
      getJson<{ current_remaining_monthly_calls?: number }>('/key', { retries: 0 }),
    )
    const left = key.current_remaining_monthly_calls
    return typeof left === 'number' && left < LOW_BUDGET ? 2 : 1
  } catch {
    budgetFailUntil = Date.now() + 5 * 60_000
    return 1
  }
}

export interface Fetched<T> {
  data: T
  fetchedAt: string
  endpoint: string
}

/** Cached GET. `endpoint` is the path without query values that could vary, for source lines. */
export async function cg<T>(path: string, baseTtlMs: number, endpoint = path.split('?')[0]): Promise<Fetched<T>> {
  const factor = await ttlFactor()
  return cached(`cg:${path}`, baseTtlMs * factor, async () => ({
    data: await getJson<T>(path),
    fetchedAt: new Date().toISOString(),
    endpoint,
  }))
}

/** Cache-Control for a route whose data has this base TTL. */
export async function cacheHeader(baseTtlS: number): Promise<string> {
  const s = baseTtlS * (await ttlFactor())
  return `public, s-maxage=${s}, stale-while-revalidate=${s * 2}`
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

/* ---------- world reference ---------- */

interface Rate {
  value: number
}
export async function exchangeRates() {
  const r = await cg<{ rates: Record<string, Rate> }>('/exchange_rates', 60_000)
  const vnd = num(r.data.rates?.vnd?.value)
  const xau = num(r.data.rates?.xau?.value)
  const usd = num(r.data.rates?.usd?.value)
  if (!vnd || !xau || !usd) throw new UpstreamError(502, '/exchange_rates')
  return { vndPerBtc: vnd, xauPerBtc: xau, usdPerBtc: usd, fetchedAt: r.fetchedAt, endpoint: r.endpoint }
}

export const CROSS_IDS = ['pax-gold', 'tether-gold', 'tether-gold-tokens', 'usd-coin', 'seeker'] as const

type SimplePrice = Record<string, Record<string, number | undefined>>
export async function simplePrice() {
  return cg<SimplePrice>(
    `/simple/price?ids=${CROSS_IDS.join(',')}&vs_currencies=vnd,usd,xau&include_24hr_change=true&include_last_updated_at=true`,
    30_000,
    '/simple/price',
  )
}

/** Coin symbols from /coins/markets would cost a call; these are labels only, never numbers. */
export const CROSS_SYMBOLS: Record<(typeof CROSS_IDS)[number], string> = {
  'pax-gold': 'PAXG',
  'tether-gold': 'XAUT',
  'tether-gold-tokens': 'XAUT0',
  'usd-coin': 'USDC',
  seeker: 'SKR',
}

/* ---------- history: VND per troy oz over time, from PAX Gold priced in VND and in XAU ---------- */

export interface SeriesPoint {
  t: number
  vndPerOz: number
}

type Chart = { prices: Array<[number, number]> }

/** Pairs vnd(t) and xau(t) by timestamp: VND per oz = vnd(t) / xau(t). */
export function combineSeries(vnd: Array<[number, number]>, xau: Array<[number, number]>): SeriesPoint[] {
  const v = [...vnd].sort((a, b) => a[0] - b[0])
  const out: SeriesPoint[] = []
  for (const [t, x] of [...xau].sort((a, b) => a[0] - b[0])) {
    const i = lastAtOrBefore(v, t, (p) => p[0])
    if (i < 0 || !(x > 0) || !(v[i][1] > 0)) continue
    // Pair only points close in time (upstream samples share timestamps; allow 10 min drift).
    if (t - v[i][0] > 10 * 60_000) continue
    out.push({ t, vndPerOz: v[i][1] / x })
  }
  return out
}

export function lastAtOrBefore<T>(arr: T[], t: number, key: (x: T) => number): number {
  let lo = 0
  let hi = arr.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (key(arr[mid]) <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

/** Nearest point at or before t; null when t is before the series starts. */
export function vndPerOzAt(series: SeriesPoint[], t: number): SeriesPoint | null {
  const i = lastAtOrBefore(series, t, (p) => p.t)
  return i < 0 ? null : series[i]
}

/**
 * Only two upstream spans exist, whatever `days` the caller asks for, so a client cycling days=1..90 cannot make
 * 90 different cache keys (2 calls each). CoinGecko picks the granularity from the span: 1 day gives 5-minute
 * points, 2 to 90 days give hourly points, so the 90-day series sliced to the last N days is the N-day series.
 */
export const SERIES_SPANS = [1, 90] as const

async function paxgSpan(span: (typeof SERIES_SPANS)[number]) {
  return cached(`series:${span}`, 10 * 60_000 * (await ttlFactor()), async () => {
    const to = Math.floor(Date.now() / 1000)
    const from = to - span * 86_400
    const q = `from=${from}&to=${to}`
    const [vnd, xau] = await Promise.all([
      getJson<Chart>(`/coins/pax-gold/market_chart/range?vs_currency=vnd&${q}`),
      getJson<Chart>(`/coins/pax-gold/market_chart/range?vs_currency=xau&${q}`),
    ])
    return {
      points: combineSeries(vnd.prices ?? [], xau.prices ?? []),
      fetchedAt: new Date().toISOString(),
      endpoint: '/coins/pax-gold/market_chart/range (vs_currency=vnd and xau)',
    }
  })
}

export async function paxgSeries(days: number) {
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new RangeError('days must be an integer 1..90')
  const span = days <= 1 ? 1 : 90
  const s = await paxgSpan(span)
  if (days === span) return s
  if (!s.points.length) return s
  const cutoff = s.points[s.points.length - 1].t - days * 86_400_000
  return { ...s, points: s.points.filter((p) => p.t >= cutoff) }
}

/* ---------- gold on Solana ---------- */

interface RwaGold {
  tokens?: Array<{ id: string; symbol: string; name: string; platforms?: Record<string, string | null> }>
}

/** Gold tokens that CoinGecko lists with a Solana mint. Cached 12 h (below the 24 h limit). */
export async function goldSolanaMints() {
  const r = await cg<RwaGold>('/rwas/gold?tokens=true', 12 * 60 * 60_000, '/rwas/gold?tokens=true')
  const list = (r.data.tokens ?? [])
    .map((t) => ({ coinId: t.id, symbol: t.symbol, name: t.name, mint: t.platforms?.solana ?? '' }))
    .filter((t) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t.mint))
  return { list, fetchedAt: r.fetchedAt }
}

interface TokenPrice {
  data: {
    attributes: {
      token_prices?: Record<string, string | null>
      total_reserve_in_usd?: Record<string, string | null>
      h24_volume_usd?: Record<string, string | null>
    }
  }
}

export async function onchainTokenPrices(mints: string[]) {
  const r = await cg<TokenPrice>(
    `/onchain/simple/networks/solana/token_price/${mints.join(',')}?include_total_reserve_in_usd=true&include_24hr_vol=true&include_24hr_price_change=true`,
    60_000,
    '/onchain/simple/networks/solana/token_price/{mints}',
  )
  const a = r.data.data?.attributes ?? {}
  const get = (o: Record<string, string | null> | undefined, m: string) => num(o?.[m])
  return {
    byMint: Object.fromEntries(
      mints.map((m) => [
        m,
        {
          priceUsd: get(a.token_prices, m),
          reserveUsd: get(a.total_reserve_in_usd, m),
          volume24hUsd: get(a.h24_volume_usd, m),
        },
      ]),
    ),
    fetchedAt: r.fetchedAt,
  }
}

interface TokenInfoRes {
  data: {
    attributes: {
      name?: string
      symbol?: string
      gt_score?: number | null
      mint_authority?: string | null
      freeze_authority?: string | null
    }
  }
}

const yesNo = (v: string | null | undefined): boolean | null => (v === 'yes' ? true : v === 'no' ? false : null)

export async function tokenInfo(mint: string) {
  const r = await cg<TokenInfoRes>(
    `/onchain/networks/solana/tokens/${mint}/info`,
    60 * 60_000,
    '/onchain/networks/solana/tokens/{mint}/info',
  )
  const a = r.data.data?.attributes ?? {}
  return {
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    gtScore: num(a.gt_score),
    mintAuthority: yesNo(a.mint_authority),
    freezeAuthority: yesNo(a.freeze_authority),
    fetchedAt: r.fetchedAt,
  }
}
