/** Fetch is stubbed; every response body below is a hand-written fixture, not real server or CoinGecko data. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, isApiError } from './api'
import { API_BASE } from './config'

const BASE = 'https://api.test.invalid'
const SOURCE = { endpoint: '/exchange_rates', fetchedAt: '2026-12-07T09:41:00Z' }
const R = 'LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy'

function stubFetch(status: number, body: unknown) {
  const fn = vi.fn<typeof fetch>(
    async () =>
      new Response(body === undefined ? 'not json' : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
  )
  return fn
}

const call = (fn: ReturnType<typeof stubFetch>, i = 0) => ({
  url: String(fn.mock.calls[i][0]),
  init: fn.mock.calls[i][1]!,
  body: fn.mock.calls[i][1]?.body ? JSON.parse(String(fn.mock.calls[i][1]!.body)) : undefined,
})

afterEach(() => {
  vi.useRealTimers()
})

describe('config', () => {
  it('defaults to the Chênh server on Vercel', () => {
    expect(API_BASE).toBe('https://chenh-api.vercel.app')
  })
})

describe('GET endpoints', () => {
  it('gold ref', async () => {
    const body = {
      at: '2026-12-07T09:41:00Z',
      vndPerOz: 98_000_000,
      usdPerOz: 3_750,
      vndPerLuong: 118_150_000,
      vndPerChi: 11_815_000,
      change24hPct: 0.4,
      cross: [{ id: 'pax-gold', symbol: 'paxg', vnd: 97_000_000, usd: 3_720, xau: 0.99 }],
      source: SOURCE,
    }
    const f = stubFetch(200, body)
    await expect(api.goldRef({ base: BASE + '/', fetchImpl: f })).resolves.toEqual(body)
    expect(call(f).url).toBe(`${BASE}/api/gold/ref`)
    expect(call(f).init.method).toBe('GET')
  })

  it('history clamps days to 1..90', async () => {
    const f = stubFetch(200, { points: [{ t: '2026-12-07T00:00:00Z', vndPerLuong: 118_000_000 }], source: SOURCE })
    await api.goldHistory(365, { base: BASE, fetchImpl: f })
    await api.goldHistory(0, { base: BASE, fetchImpl: f })
    expect(call(f, 0).url).toBe(`${BASE}/api/gold/history?days=90`)
    expect(call(f, 1).url).toBe(`${BASE}/api/gold/history?days=1`)
  })

  it('gold on solana', async () => {
    const token = {
      symbol: 'PAXG',
      name: 'PAX Gold',
      mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW',
      priceUsd: 3_700,
      vsXauPct: -0.0066,
      reserveUsd: 100_000,
      volume24hUsd: 5_000,
      mintAuthority: null,
      freezeAuthority: null,
      gtScore: 50,
    }
    const f = stubFetch(200, { tokens: [token], source: SOURCE })
    const res = await api.goldSolana({ base: BASE, fetchImpl: f })
    expect(res.tokens[0].mint).toBe(token.mint)
  })

  it('feed builds the query and skips empty params', async () => {
    const f = stubFetch(200, {
      items: [
        {
          signature: 'sig',
          at: '2026-12-07T09:42:00Z',
          path: 'A',
          report: { v: 1, t: '2026-12-07T09:41Z', u: 'luong', rows: [{ k: 'sjc', s: 135_300_000 }], r: R },
          skr: null,
          verifiedSeeker: false,
          premium: { kind: 'sjc', unit: 'luong', worldValue: 118_000_000, premiumSell: 17_300_000 },
        },
      ],
      consensus: [{ kind: 'sjc', area: 'w3gv2', s: 135_300_000, devices: 2 }],
      fetchedAt: '2026-12-07T09:43:00Z',
    })
    const res = await api.feed({ kind: 'sjc', area: '', limit: 20 }, { base: BASE, fetchImpl: f })
    expect(call(f).url).toBe(`${BASE}/api/feed?kind=sjc&limit=20`)
    expect(res.items[0].path).toBe('A')
  })

  it('accepts the server extras: null block time, null consensus area, boolean authorities, null cross prices', async () => {
    // Shapes as server/app/api/**/route.ts sends them; the values are test inputs, not real reports or prices.
    const report = { v: 1, t: '2026-12-07T09:41Z', u: 'luong', rows: [{ k: 'sjc', s: 135_300_000 }], r: R }
    const f = stubFetch(200, {
      items: [
        {
          signature: 'sig',
          at: null,
          path: 'B',
          report,
          skr: null,
          verifiedSeeker: false,
          premium: null,
          premiums: null,
          explorer: 'https://explorer.solana.com/tx/sig?cluster=devnet',
        },
      ],
      consensus: [
        {
          kind: 'sjc',
          area: null,
          unit: 'luong',
          s: 135_300_000,
          basis: 'unverified',
          devices: 1,
          verifiedDevices: 0,
          unverifiedReporters: 1,
        },
      ],
      sponsor: R,
      fetchedAt: '2026-12-07T09:43:00Z',
      premiumSource: null,
    })
    const feed = await api.feed({}, { base: BASE, fetchImpl: f })
    expect(feed.items[0].at).toBeNull()
    expect(feed.consensus[0].area).toBeNull()

    const g = stubFetch(200, {
      tokens: [
        {
          symbol: 'XAUt0',
          name: 'Tether Gold',
          mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P',
          coinId: 'tether-gold-tokens',
          priceUsd: null,
          vsXauPct: null,
          reserveUsd: null,
          volume24hUsd: null,
          mintAuthority: true,
          freezeAuthority: false,
          gtScore: null,
        },
      ],
      usdPerOz: 3_750,
      source: { ...SOURCE, mintsFrom: '/rwas/gold?tokens=true' },
    })
    const sol = await api.goldSolana({ base: BASE, fetchImpl: g })
    expect(sol.tokens[0].mintAuthority).toBe(true)

    const h = stubFetch(200, {
      at: SOURCE.fetchedAt,
      vndPerOz: 98_000_000,
      usdPerOz: 3_750,
      vndPerLuong: 118_150_000,
      vndPerChi: 11_815_000,
      change24hPct: null,
      cross: [{ id: 'seeker', symbol: 'SKR', vnd: null, usd: null, xau: null, lastUpdatedAt: null }],
      basis: 'test',
      source: SOURCE,
      sources: [SOURCE],
    })
    await expect(api.goldRef({ base: BASE, fetchImpl: h })).resolves.toMatchObject({ change24hPct: null })

    const k = stubFetch(200, { ok: false, sponsor: null, sponsorLamports: null, cluster: 'devnet' })
    await expect(api.health({ base: BASE, fetchImpl: k })).resolves.toMatchObject({ sponsor: null })
  })

  it('seeker lookup encodes the address', async () => {
    const f = stubFetch(200, { sgt: { mint: '5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj' }, skr: 'name.skr' })
    await api.seeker(R, { base: BASE, fetchImpl: f })
    expect(call(f).url).toBe(`${BASE}/api/seeker/${R}`)
  })

  it('health', async () => {
    const f = stubFetch(200, { ok: true, sponsor: R, sponsorLamports: 1_000_000_000, cluster: 'devnet' })
    await expect(api.health({ base: BASE, fetchImpl: f })).resolves.toMatchObject({ ok: true })
  })
})

describe('POST endpoints', () => {
  it('auth nonce and verify send JSON bodies', async () => {
    const f = stubFetch(200, { payload: { domain: 'example.invalid', nonce: 'n' }, token: 'tok' })
    await api.authNonce(R, { base: BASE, fetchImpl: f })
    expect(call(f).init.method).toBe('POST')
    expect(call(f).body).toEqual({ address: R })
    expect((call(f).init.headers as Record<string, string>)['content-type']).toBe('application/json')

    const g = stubFetch(200, { session: 's', address: R, sgt: null, skr: null })
    const input = { token: 'tok', address: R, signedMessage: 'AAA=', signature: 'BBB=' }
    await expect(api.authVerify(input, { base: BASE, fetchImpl: g })).resolves.toMatchObject({ sgt: null })
    expect(call(g).body).toEqual(input)
  })

  it('report build, submit and anchor', async () => {
    const draft = {
      v: 1 as const,
      t: '2026-12-07T09:41Z',
      u: 'luong' as const,
      rows: [{ k: 'sjc' as const, b: 130_800_000, s: 135_300_000 }],
    }
    const f = stubFetch(200, { tx: 'dHg=', mac: 'mac', report: { ...draft, r: R } })
    await api.reportBuild('sess', draft, { base: BASE, fetchImpl: f })
    expect(call(f).url).toBe(`${BASE}/api/report/build`)
    expect(call(f).body).toEqual({ session: 'sess', report: draft })

    const sent = { signature: 'sig', explorer: 'https://explorer.solana.com/tx/sig?cluster=devnet' }
    const g = stubFetch(200, sent)
    await expect(
      api.reportSubmit({ session: 'sess', tx: 'dHg=', mac: 'mac' }, { base: BASE, fetchImpl: g }),
    ).resolves.toEqual(sent)
    const h = stubFetch(200, sent)
    await api.reportAnchor(
      { session: 'sess', report: { ...draft, r: R }, signature: 'sig58' },
      { base: BASE, fetchImpl: h },
    )
    expect(call(h).url).toBe(`${BASE}/api/report/anchor`)
  })
})

describe('errors', () => {
  it('maps a server error body', async () => {
    const f = stubFetch(429, { error: { code: 'rate_limited', message: 'Slow down' } })
    const err = await api.goldRef({ base: BASE, fetchImpl: f }).catch((e) => e)
    expect(isApiError(err)).toBe(true)
    expect(err).toMatchObject({ code: 'rate_limited', message: 'Slow down', status: 429 })
  })

  it('maps a non-JSON error', async () => {
    const f = stubFetch(502, undefined)
    await expect(api.goldRef({ base: BASE, fetchImpl: f })).rejects.toMatchObject({ code: 'http_error', status: 502 })
  })

  it('rejects a wrong shape', async () => {
    const f = stubFetch(200, { at: 'x', vndPerOz: 'not a number' })
    await expect(api.goldRef({ base: BASE, fetchImpl: f })).rejects.toMatchObject({ code: 'bad_response', status: 200 })
  })

  it('maps a network failure', async () => {
    const f = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Network request failed')
    })
    await expect(api.health({ base: BASE, fetchImpl: f })).rejects.toMatchObject({ code: 'network', status: 0 })
  })

  it('times out', async () => {
    vi.useFakeTimers()
    const f = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
        }),
    )
    const p = api.health({ base: BASE, fetchImpl: f, timeoutMs: 1000 })
    const assertion = expect(p).rejects.toMatchObject({ code: 'timeout' })
    await vi.advanceTimersByTimeAsync(1001)
    await assertion
  })

  it('ApiError is an Error', () => {
    const e = new ApiError('network', 'x')
    expect(e).toBeInstanceOf(Error)
    expect(e.status).toBe(0)
  })
})
