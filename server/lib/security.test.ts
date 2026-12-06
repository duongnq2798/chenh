/**
 * Regression tests from the adversarial review of server/ (Dec 2026). Each block names the attack it pins down.
 * Report values are TEST FIXTURES, not real board prices. No network: fetch, RPC, sponsor and chain scan are stubbed.
 */
import { getAddMemoInstruction } from '@solana-program/memo'
import {
  address,
  appendTransactionMessageInstruction,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  partiallySignTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  signBytes,
  AccountRole,
  type Blockhash,
  type KeyPairSigner,
} from '@solana/kit'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readBody } from './api'
import { siwsOrigin, issueNonce } from './auth'
import { cached, cacheSize, clearCache, MAX_TTL_MS, sweepCache } from './cache'
import { exchangeRates, FAIL_BACKOFF_MS, paxgSeries, UpstreamError } from './coingecko'
import { countToday, DAILY_LIMIT, GLOBAL_DAILY_LIMIT, noteSent, pickReports, resetRecent, type ChainItem } from './feed'
import { canonicalReport, memoForPathA, type Report } from './gold'
import { assembleReport, buildPathA, checkAndCosignPathA, checkInputReport, checkPathBReport } from './report'
import { MEMO_PROGRAM } from './solana'
import { issueSession } from './tokens'

const SECRET = 'security-test-secret'.padEnd(64, 's')
process.env.HMAC_SECRET = SECRET
process.env.COINGECKO_API_KEY = 'fixture-key-not-real'

const mocks = vi.hoisted(() => ({
  sponsor: null as unknown,
  sent: [] as string[],
  failSend: false,
  sendOpts: [] as Array<Record<string, unknown> | undefined>,
  blockhashOpts: [] as Array<{ deadline?: number } | undefined>,
  failBlockhash: false,
  scans: 0,
}))

vi.mock('./solana', async (orig) => {
  const real = await orig<typeof import('./solana')>()
  const { ApiError } = await import('./api')
  return {
    ...real,
    getSponsor: async () => mocks.sponsor,
    latestBlockhash: async (opts?: { deadline?: number }) => {
      mocks.blockhashOpts.push(opts)
      if (mocks.failBlockhash) throw new ApiError(503, 'devnet-unavailable', 'x')
      return LIFETIME
    },
    sendAndConfirm: async (_wire: string, sig: string, _rpc?: unknown, opts?: Record<string, unknown>) => {
      mocks.sendOpts.push(opts)
      await new Promise((r) => setTimeout(r, 20))
      if (mocks.failSend) throw new ApiError(502, 'send-failed', 'rejected')
      mocks.sent.push(sig)
    },
  }
})
vi.mock('./feed', async (orig) => ({
  ...(await orig<typeof import('./feed')>()),
  scanChain: async () => {
    mocks.scans++
    return { items: [], sponsor: 'x', fetchedAt: new Date().toISOString() }
  },
}))

const LIFETIME = { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k' as Blockhash, lastValidBlockHeight: 100n }
const b58 = getBase58Decoder()

const fixture = (extra: Record<string, unknown> = {}) => ({
  v: 1 as const,
  t: new Date(Date.now() - 60_000).toISOString().slice(0, 16) + 'Z',
  u: 'luong' as const,
  rows: [{ k: 'sjc' as const, b: 130_000_000, s: 135_000_000 }],
  shop: 'TEST FIXTURE',
  ...extra,
})

let sponsor: KeyPairSigner
let reporter: KeyPairSigner
beforeAll(async () => {
  sponsor = await generateKeyPairSigner()
  reporter = await generateKeyPairSigner()
  mocks.sponsor = sponsor
})
beforeEach(() => {
  clearCache()
  resetRecent()
  mocks.sent.length = 0
  mocks.failSend = false
  mocks.blockhashOpts.length = 0
  mocks.failBlockhash = false
  mocks.scans = 0
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ctx = { params: Promise.resolve({}) }
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'x-forwarded-for': `t${Math.random()}`, ...headers },
  })

/* ---------- sponsor signs only the exact issued message ---------- */

describe('Path A: the sponsor co-signs nothing but the message it built', () => {
  it('refuses a different message (extra SOL transfer from the sponsor) carrying a valid MAC from a real build', async () => {
    const report = assembleReport(checkInputReport(fixture()), reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    // Attacker's own message: same memo, plus a transfer of 1 SOL from the sponsor (fee payer, writable signer).
    const memo = getAddMemoInstruction(
      { memo: memoForPathA(report), signers: [createNoopSigner(reporter.address), createNoopSigner(sponsor.address)] },
      { programAddress: address(MEMO_PROGRAM) },
    )
    const drain = {
      programAddress: address('11111111111111111111111111111111'),
      accounts: [
        { address: sponsor.address, role: AccountRole.WRITABLE_SIGNER },
        { address: reporter.address, role: AccountRole.WRITABLE },
      ],
      // System Program Transfer: u32 index 2, u64 lamports (1 SOL), little endian.
      data: new Uint8Array([2, 0, 0, 0, 0x00, 0xca, 0x9a, 0x3b, 0, 0, 0, 0]),
    }
    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(sponsor.address, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(LIFETIME, m),
      (m) => appendTransactionMessageInstruction(memo, m),
      (m) => appendTransactionMessageInstruction(drain, m),
    )
    const tx = await partiallySignTransaction([reporter.keyPair], compileTransaction(msg))
    await expect(
      checkAndCosignPathA(
        { tx: getBase64EncodedWireTransaction(tx), mac: built.mac, sessionAddress: reporter.address },
        sponsor,
        SECRET,
      ),
    ).rejects.toMatchObject({ code: 'tampered' })
  })
})

/* ---------- report input hardening ---------- */

describe('report input', () => {
  it('rejects a shop name with bidi overrides, invisible or control characters', () => {
    for (const cp of [0x202e, 0x2066, 0x200b, 0x0a, 0x00, 0xfeff]) {
      const shop = 'PNJ' + String.fromCodePoint(cp) + 'Q3'
      expect(() => checkInputReport(fixture({ shop }))).toThrow(/shop/)
    }
    expect(() => checkInputReport(fixture({ shop: ' padded ' }))).toThrow(/shop/)
    expect(() => checkInputReport(fixture({ shop: 'Bảo Tín Minh Châu' }))).not.toThrow()
  })

  it('rejects an impossible calendar date that Date.parse would roll over', () => {
    const now = Date.parse('2026-03-02T00:00:00Z')
    expect(() => checkInputReport(fixture({ t: '2026-02-31T10:00Z' }), now)).toThrow(/Invalid report: t/)
    const r = { ...fixture({ t: '2026-02-31T10:00Z' }), r: reporter.address }
    expect(() => checkPathBReport(r, reporter.address, now)).toThrow(/Invalid report: t/)
  })

  it('refuses r or sgt only as own keys and rejects arrays', () => {
    expect(() => checkInputReport([fixture()])).toThrow(/object/)
    expect(() => checkInputReport({ ...fixture(), sgt: reporter.address })).toThrow(/must not contain r or sgt/)
  })
})

/* ---------- daily limits: race and sponsor budget ---------- */

async function signedReport(shop: string, who = reporter) {
  const report: Report = assembleReport(checkInputReport(fixture({ shop })), who.address)
  const signature = b58.decode(
    await signBytes(who.keyPair.privateKey, new TextEncoder().encode(canonicalReport(report))),
  )
  return { report, signature }
}

describe('daily limits', () => {
  it('parallel anchors from one reporter cannot get past the per-reporter limit', async () => {
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const session = issueSession(reporter.address)
    const bodies = await Promise.all(Array.from({ length: DAILY_LIMIT + 5 }, (_, i) => signedReport(`Shop ${i}`)))
    const res = await Promise.all(bodies.map((b) => anchor(post({ session, ...b }), ctx)))
    const ok = res.filter((r) => r.status === 200).length
    expect(ok).toBe(DAILY_LIMIT)
    expect(mocks.sent).toHaveLength(DAILY_LIMIT)
    expect(res.filter((r) => r.status === 429)).toHaveLength(5)
  })

  it('stops paying once the sponsor has paid for GLOBAL_DAILY_LIMIT reports today, whoever sent them', async () => {
    for (let i = 0; i < GLOBAL_DAILY_LIMIT; i++) noteSent(`sig${i}`, `Reporter${i}`)
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const fresh = await generateKeyPairSigner()
    const res = await anchor(post({ session: issueSession(fresh.address), ...(await signedReport('x', fresh)) }), ctx)
    expect(res.status).toBe(429)
    expect((await res.json()).error.code).toBe('global-daily-limit')
    expect(mocks.sent).toHaveLength(0)
  })

  it('anchor passes its blockhash and a deadline inside the route budget to the send', async () => {
    mocks.sendOpts.length = 0
    const { ROUTE_BUDGET_MS } = await import('./solana')
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const before = Date.now()
    const res = await anchor(post({ session: issueSession(reporter.address), ...(await signedReport('z')) }), ctx)
    expect(res.status).toBe(200)
    expect(mocks.sendOpts[0]?.blockhash).toBe(LIFETIME.blockhash)
    expect(mocks.sendOpts[0]?.deadline).toBeGreaterThan(before)
    expect(mocks.sendOpts[0]?.deadline).toBeLessThanOrEqual(Date.now() + ROUTE_BUDGET_MS)
  })

  it('anchor leaves the send its minimum budget when the blockhash read retries', async () => {
    const { MIN_SEND_BUDGET_MS, ROUTE_BUDGET_MS } = await import('./solana')
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const before = Date.now()
    await anchor(post({ session: issueSession(reporter.address), ...(await signedReport('w')) }), ctx)
    const reserve = ROUTE_BUDGET_MS - MIN_SEND_BUDGET_MS - 2_000
    expect(mocks.blockhashOpts[0]?.deadline).toBeGreaterThanOrEqual(before + reserve)
    expect(mocks.blockhashOpts[0]?.deadline).toBeLessThanOrEqual(Date.now() + reserve)
  })

  it('anchor reads the chain once: the reserving check counts that snapshot, so a slow blockhash cannot force a rescan', async () => {
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const res = await anchor(post({ session: issueSession(reporter.address), ...(await signedReport('u')) }), ctx)
    expect(res.status).toBe(200)
    expect(mocks.scans).toBe(1)
    expect(countToday([], reporter.address)).toBe(1)
  })

  it('anchor with a blockhash that cannot be read is a 503, sends nothing and reserves nothing', async () => {
    mocks.failBlockhash = true
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const res = await anchor(post({ session: issueSession(reporter.address), ...(await signedReport('v')) }), ctx)
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('devnet-unavailable')
    expect(mocks.sent).toHaveLength(0)
    expect(countToday([], reporter.address)).toBe(0)
  })

  it('releases the reservation when the RPC refused the transaction', async () => {
    mocks.failSend = true
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const res = await anchor(post({ session: issueSession(reporter.address), ...(await signedReport('y')) }), ctx)
    expect(res.status).toBe(502)
    expect(countToday([], reporter.address)).toBe(0)
  })
})

/* ---------- sign-in host ---------- */

describe('SIWS origin', () => {
  it('never issues a payload for a host a client chose, and never a non-http(s) uri', () => {
    expect(siwsOrigin('evil.example', 'https', '')).toBeNull()
    expect(siwsOrigin('chenh-api.vercel.app.evil.example', 'https', '')).toBeNull()
    expect(siwsOrigin('chenh-api.vercel.app', 'javascript', '')).toEqual({
      host: 'chenh-api.vercel.app',
      proto: 'https',
    })
    expect(siwsOrigin('chenh-api.vercel.app', 'http', '')).toEqual({ host: 'chenh-api.vercel.app', proto: 'https' })
    expect(siwsOrigin('localhost:3399', 'http', '')).toEqual({ host: 'localhost:3399', proto: 'http' })
    expect(siwsOrigin('preview.example', null, 'preview.example')).toEqual({ host: 'preview.example', proto: 'https' })
    expect(siwsOrigin('a b', null, 'a b')).toBeNull()
  })

  it('nonce route refuses a forged x-forwarded-host', async () => {
    const { POST: nonce } = await import('../app/api/auth/nonce/route')
    const res = await nonce(post({}, { 'x-forwarded-host': 'evil.example' }), ctx)
    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('bad-host')
  })

  it('puts the domain in the statement, so a plain signMessages proof names the site too', () => {
    const { payload } = issueNonce({ host: 'chenh-api.vercel.app', secret: SECRET })
    expect(payload.statement).toContain('chenh-api.vercel.app')
    expect(payload.statement).toContain(payload.nonce)
  })
})

/* ---------- CoinGecko budget and retention ---------- */

describe('cache', () => {
  it('user-keyed entries (addresses) cannot evict CoinGecko entries', async () => {
    let loads = 0
    await cached('cg:/exchange_rates', 60_000, async () => ++loads)
    for (let i = 0; i < 5_100; i++) await cached(`sgt:addr${i}`, 60_000, async () => [])
    await cached('cg:/exchange_rates', 60_000, async () => ++loads)
    expect(loads).toBe(1)
  })

  it('deletes expired entries and caps every TTL below 24 h (CoinGecko Terms 6.1/6.2)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const t0 = Date.parse('2026-12-07T00:00:00Z')
    vi.setSystemTime(t0)
    await cached('cg:/short', 1_000, async () => 1)
    await cached('cg:/long', 48 * 3_600_000, async () => 2)
    expect(cacheSize('cg')).toBe(2)
    sweepCache(t0 + 2_000)
    expect(cacheSize('cg')).toBe(1)
    expect(MAX_TTL_MS).toBeLessThan(24 * 3_600_000)
    sweepCache(t0 + MAX_TTL_MS + 1)
    expect(cacheSize('cg')).toBe(0)
  })
})

function stubChart() {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url)
      if (url.endsWith('/key')) return Response.json({ current_remaining_monthly_calls: 400_000 })
      const now = Date.now()
      return Response.json({
        prices: url.includes('vs_currency=vnd')
          ? [
              [now - 50 * 86_400_000, 99_000_000],
              [now, 100_000_000],
            ]
          : [
              [now - 50 * 86_400_000, 0.99],
              [now, 1],
            ],
      })
    }),
  )
  return calls
}

describe('history budget', () => {
  it('days=2..90 share one upstream 90-day series instead of 89 cache keys', async () => {
    const calls = stubChart()
    for (let d = 2; d <= 90; d++) await paxgSeries(d)
    expect(calls.filter((u) => u.includes('market_chart'))).toHaveLength(2)
    expect((await paxgSeries(30)).points).toHaveLength(1) // the 50-day-old point is sliced off
    expect((await paxgSeries(60)).points).toHaveLength(2)
    await expect(paxgSeries(91)).rejects.toThrow(RangeError)
  })

  it('does not call a failing path again for FAIL_BACKOFF_MS', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.parse('2026-12-07T00:00:00Z'))
    let n = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/key')) return Response.json({ current_remaining_monthly_calls: 400_000 })
        n++
        return new Response('{}', { status: 401 })
      }),
    )
    await expect(exchangeRates()).rejects.toBeInstanceOf(UpstreamError)
    await expect(exchangeRates()).rejects.toBeInstanceOf(UpstreamError)
    expect(n).toBe(1)
    vi.setSystemTime(Date.now() + FAIL_BACKOFF_MS + 1)
    await expect(exchangeRates()).rejects.toBeInstanceOf(UpstreamError)
    expect(n).toBe(2)
  })
})

/* ---------- feed window under junk ---------- */

describe('feed window', () => {
  it('junk transactions mentioning the sponsor cannot push real reports out of the scan', async () => {
    const good: ChainItem = {
      signature: 'good',
      at: null,
      atMs: 1,
      path: 'A',
      report: { ...fixture(), r: reporter.address } as Report,
    }
    const candidates = [...Array.from({ length: 250 }, (_, i) => `junk${i}`), 'good']
    const items = await pickReports(candidates, async (sig) => (sig === 'good' ? good : null), new Map())
    expect(items.map((i) => i.signature)).toEqual(['good'])
  })
})

/* ---------- send polling ---------- */

describe('sendAndConfirm', () => {
  it('a failed status poll after a successful send is retried, not reported as a failed send', async () => {
    const { sendAndConfirm: realSend } = await vi.importActual<typeof import('./solana')>('./solana')
    let polls = 0
    const rpc = {
      sendTransaction: () => ({ send: async () => 'sig' }),
      getSignatureStatuses: () => ({
        send: async () => {
          if (++polls === 1) throw new Error('429 Too Many Requests')
          return { value: [{ confirmationStatus: 'confirmed', err: null }] }
        },
      }),
    }
    await expect(realSend('w' as never, 's' as never, rpc as never, { pollMs: 1 })).resolves.toBeUndefined()
    expect(polls).toBe(2)
  })
})

/* ---------- body size ---------- */

describe('readBody', () => {
  it('refuses a declared oversize body before reading it', async () => {
    const req = new Request('http://localhost/api', {
      method: 'POST',
      body: '{}',
      headers: { 'content-length': '10000000' },
    })
    await expect(readBody(req)).rejects.toMatchObject({ status: 413 })
  })
})
