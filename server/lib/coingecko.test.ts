/** CoinGecko client with fetch stubbed. Response bodies below are TEST FIXTURES shaped like the real API. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearCache } from './cache'
import {
  combineSeries,
  exchangeRates,
  paxgSeries,
  simplePrice,
  ttlFactor,
  UpstreamError,
  vndPerOzAt,
} from './coingecko'

const FAKE_KEY = 'fixture-key-not-real'

function stubFetch(routes: Record<string, unknown | ((url: string) => Response)>, remaining = 400_000) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = []
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: init?.headers as Record<string, string> })
    const path = url.replace('https://pro-api.coingecko.com/api/v3', '')
    if (path === '/key') return Response.json({ current_remaining_monthly_calls: remaining })
    const hit = Object.entries(routes).find(([p]) => path.startsWith(p))
    if (!hit) return new Response('{"error":"not found"}', { status: 404 })
    const v = hit[1]
    return typeof v === 'function' ? (v as (u: string) => Response)(url) : Response.json(v)
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls }
}

beforeEach(() => {
  clearCache()
  process.env.COINGECKO_API_KEY = FAKE_KEY
})
afterEach(() => vi.unstubAllGlobals())

describe('exchangeRates', () => {
  it('reads vnd, xau and usd and sends the key only as the pro header', async () => {
    const { calls } = stubFetch({
      '/exchange_rates': { rates: { vnd: { value: 1_300_000_000 }, xau: { value: 13 }, usd: { value: 49_000 } } },
    })
    const r = await exchangeRates()
    expect(r.vndPerBtc / r.xauPerBtc).toBe(100_000_000)
    const call = calls.find((c) => c.url.endsWith('/exchange_rates'))!
    expect(call.headers['x-cg-pro-api-key']).toBe(FAKE_KEY)
    expect(call.url).not.toContain(FAKE_KEY)
  })

  it('caches within the TTL and coalesces concurrent calls', async () => {
    const { fn } = stubFetch({
      '/exchange_rates': { rates: { vnd: { value: 2 }, xau: { value: 1 }, usd: { value: 1 } } },
    })
    await Promise.all([exchangeRates(), exchangeRates(), exchangeRates()])
    await exchangeRates()
    const rateCalls = fn.mock.calls.filter(([u]) => String(u).endsWith('/exchange_rates'))
    expect(rateCalls).toHaveLength(1)
  })

  it('does not retry a 4xx and does not cache a failure as data', async () => {
    let n = 0
    stubFetch({ '/exchange_rates': () => (n++, new Response('{}', { status: 401 })) })
    await expect(exchangeRates()).rejects.toBeInstanceOf(UpstreamError)
    // Within FAIL_BACKOFF_MS the path is not asked again (see security.test.ts); after it, it is.
    await expect(exchangeRates()).rejects.toBeInstanceOf(UpstreamError)
    expect(n).toBe(1)
    clearCache()
    await expect(exchangeRates()).rejects.toBeInstanceOf(UpstreamError)
    expect(n).toBe(2)
  })
})

describe('budget guard', () => {
  it('doubles TTLs below 20k remaining monthly calls', async () => {
    stubFetch({}, 19_999)
    expect(await ttlFactor()).toBe(2)
    clearCache()
    stubFetch({}, 20_000)
    expect(await ttlFactor()).toBe(1)
  })
})

describe('simplePrice', () => {
  it('asks for the gold ids in vnd, usd and xau', async () => {
    const { calls } = stubFetch({ '/simple/price': { 'pax-gold': { vnd: 1, usd: 2, xau: 0.99 } } })
    const r = await simplePrice()
    expect(r.data['pax-gold'].xau).toBe(0.99)
    const url = calls.find((c) => c.url.includes('/simple/price'))!.url
    expect(url).toContain('ids=pax-gold,tether-gold,tether-gold-tokens')
    expect(url).toContain('vs_currencies=vnd,usd,xau')
  })
})

describe('history', () => {
  it('divides vnd(t) by xau(t) and finds the point at or before t', async () => {
    stubFetch({
      '/coins/pax-gold/market_chart/range': (url: string) =>
        Response.json({
          prices: url.includes('vs_currency=vnd')
            ? [
                [1000, 99_000_000],
                [2000, 99_500_000],
              ]
            : [
                [1000, 0.99],
                [2000, 0.995],
              ],
        }),
    })
    const s = await paxgSeries(30)
    expect(s.points.map((p) => Math.round(p.vndPerOz))).toEqual([100_000_000, 100_000_000])
    expect(vndPerOzAt(s.points, 1500)?.t).toBe(1000)
    expect(vndPerOzAt(s.points, 999)).toBeNull()
    expect(vndPerOzAt(s.points, 5000)?.t).toBe(2000)
  })

  it('skips points without a close partner', () => {
    expect(
      combineSeries(
        [[0, 10]],
        [
          [0, 2],
          [3_600_000, 2],
        ],
      ),
    ).toEqual([{ t: 0, vndPerOz: 5 }])
  })
})
