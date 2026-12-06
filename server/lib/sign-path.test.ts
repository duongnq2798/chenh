/**
 * Path A sign path under a slow judge (PLAN-TOP1 M1): the build asks devnet for the blockhash only after the slow
 * lookups, and the submit sends without waiting for a chain scan while the daily limits still hold.
 * Report values are TEST FIXTURES, not real board prices. No network: sponsor, RPC, SGT and chain scan are stubbed.
 */
import {
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  getTransactionDecoder,
  partiallySignTransaction,
  type Blockhash,
  type KeyPairSigner,
} from '@solana/kit'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearCache } from './cache'
import { countToday, DAILY_LIMIT, GLOBAL_DAILY_LIMIT, resetRecent, type ChainItem } from './feed'
import type { Report } from './gold'
import { BUILD_BUDGET_MS, ROUTE_BUDGET_MS } from './solana'
import { issueSession } from './tokens'

const SECRET = 'sign-path-test-secret'.padEnd(64, 'p')
process.env.HMAC_SECRET = SECRET

const mocks = vi.hoisted(() => ({
  sponsor: null as unknown,
  log: [] as string[],
  sent: [] as string[],
  chain: [] as unknown[],
  sgtDelayMs: 0,
  /** An ApiError code the stubbed send throws (send-failed, expired, not-confirmed), or null to succeed. */
  failSend: null as string | null,
  sendOpts: [] as Array<Record<string, unknown> | undefined>,
  blockhashOpts: [] as Array<{ deadline?: number } | undefined>,
  /** The stubbed blockhash read throws 503 devnet-unavailable (its retries already spent). */
  failBlockhash: false,
}))

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms))

vi.mock('./solana', async (orig) => {
  const real = await orig<typeof import('./solana')>()
  const { ApiError } = await import('./api')
  return {
    ...real,
    getSponsor: async () => {
      await tick(5)
      mocks.log.push('sponsor')
      return mocks.sponsor
    },
    latestBlockhash: async (opts?: { deadline?: number }) => {
      mocks.log.push('blockhash')
      mocks.blockhashOpts.push(opts)
      if (mocks.failBlockhash) throw new ApiError(503, 'devnet-unavailable', 'x')
      return LIFETIME
    },
    sendAndConfirm: async (_wire: string, sig: string, _rpc?: unknown, opts?: Record<string, unknown>) => {
      mocks.log.push('send')
      mocks.sendOpts.push(opts)
      await tick(10)
      if (mocks.failSend) throw new ApiError(mocks.failSend === 'not-confirmed' ? 504 : 502, mocks.failSend, 'x')
      mocks.sent.push(sig)
    },
  }
})
vi.mock('./guards', async (orig) => ({
  ...(await orig<typeof import('./guards')>()),
  sgtFor: async () => {
    mocks.log.push('sgt:start')
    await tick(mocks.sgtDelayMs)
    mocks.log.push('sgt:end')
    return { check: 'ok' as const }
  },
}))
vi.mock('./feed', async (orig) => ({
  ...(await orig<typeof import('./feed')>()),
  scanChain: async () => {
    mocks.log.push('scan:start')
    await tick(5)
    mocks.log.push('scan:end')
    return { items: mocks.chain, sponsor: 'x', fetchedAt: new Date().toISOString() }
  },
}))

const LIFETIME = { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k' as Blockhash, lastValidBlockHeight: 100n }

const fixture = (shop = 'TEST FIXTURE') => ({
  v: 1 as const,
  t: new Date(Date.now() - 60_000).toISOString().slice(0, 16) + 'Z',
  u: 'luong' as const,
  rows: [{ k: 'sjc' as const, b: 130_000_000, s: 135_000_000 }],
  shop,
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
  mocks.log.length = 0
  mocks.sent.length = 0
  mocks.chain = []
  mocks.sgtDelayMs = 0
  mocks.failSend = null
  mocks.sendOpts.length = 0
  mocks.blockhashOpts.length = 0
  mocks.failBlockhash = false
  vi.restoreAllMocks()
})

const ctx = { params: Promise.resolve({}) }
const post = (body: unknown) =>
  new Request('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'x-forwarded-for': `t${Math.random()}` },
  })

async function routes() {
  const { POST: build } = await import('../app/api/report/build/route')
  const { POST: submit } = await import('../app/api/report/submit/route')
  return { build, submit }
}

/** build -> the reporter signs its slot -> the body for submit. */
async function builtAndSigned(session: string, shop?: string, who: KeyPairSigner = reporter) {
  const { build } = await routes()
  const res = await build(post({ session, report: fixture(shop) }), ctx)
  expect(res.status).toBe(200)
  const built = await res.json()
  const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(built.tx, 'base64')))
  const signed = await partiallySignTransaction([who.keyPair], tx)
  return { session, tx: getBase64EncodedWireTransaction(signed) as string, mac: built.mac as string }
}

const onChainToday = (n: number, r: string | ((i: number) => string)): ChainItem[] =>
  Array.from({ length: n }, (_, i) => ({
    signature: `chain${i}`,
    at: new Date().toISOString(),
    atMs: Date.now(),
    path: 'A' as const,
    report: { ...fixture(), r: typeof r === 'string' ? r : r(i) } as Report,
  }))
const others = (i: number) => `Other${i}`

describe('report/build', () => {
  it('asks devnet for the blockhash only after the limit check, the SGT lookup and the sponsor key', async () => {
    const { build } = await routes()
    mocks.sgtDelayMs = 40 // a slow mainnet answer
    const res = await build(post({ session: issueSession(reporter.address), report: fixture() }), ctx)
    expect(res.status).toBe(200)
    const at = (e: string) => mocks.log.indexOf(e)
    expect(at('blockhash')).toBeGreaterThan(-1)
    expect(at('blockhash')).toBeGreaterThan(at('sgt:end'))
    expect(at('blockhash')).toBeGreaterThan(at('sponsor'))
    expect(at('blockhash')).toBeGreaterThan(at('scan:end'))
  })

  it('gives the blockhash read (and its retries) a deadline that ends before the app gives up on the build', async () => {
    const { build } = await routes()
    const before = Date.now()
    await build(post({ session: issueSession(reporter.address), report: fixture() }), ctx)
    const deadline = mocks.blockhashOpts[0]?.deadline
    expect(deadline).toBeGreaterThanOrEqual(before + BUILD_BUDGET_MS)
    expect(deadline).toBeLessThanOrEqual(Date.now() + BUILD_BUDGET_MS)
    // The route answers inside the app's 45 s build timeout, which is inside the host's 60 s.
    expect(BUILD_BUDGET_MS).toBeLessThan(45_000)
  })

  it('a blockhash that cannot be read is a 503 devnet-unavailable and reserves nothing', async () => {
    const { build } = await routes()
    mocks.failBlockhash = true
    const res = await build(post({ session: issueSession(reporter.address), report: fixture() }), ctx)
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('devnet-unavailable')
    expect(countToday([], reporter.address)).toBe(0)
  })

  it('runs the slow lookups side by side, not one after another', async () => {
    const { build } = await routes()
    mocks.sgtDelayMs = 40
    await build(post({ session: issueSession(reporter.address), report: fixture() }), ctx)
    // The SGT lookup starts before the chain scan for the limit check has finished.
    expect(mocks.log.indexOf('sgt:start')).toBeLessThan(mocks.log.indexOf('scan:end'))
  })
})

describe('report/submit', () => {
  it('sends without reading the chain first (the build already checked it for this exact message)', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    mocks.log.length = 0
    const res = await submit(post(body), ctx)
    expect(res.status).toBe(200)
    expect(mocks.log).toEqual(['sponsor', 'send'])
    expect(mocks.sent).toHaveLength(1)
  })

  it('parallel submits from one reporter cannot get past the per-reporter limit', async () => {
    const { submit } = await routes()
    const session = issueSession(reporter.address)
    const bodies = []
    for (let i = 0; i < DAILY_LIMIT + 5; i++) bodies.push(await builtAndSigned(session, `Shop ${i}`))
    const res = await Promise.all(bodies.map((b) => submit(post(b), ctx)))
    expect(res.filter((r) => r.status === 200)).toHaveLength(DAILY_LIMIT)
    expect(mocks.sent).toHaveLength(DAILY_LIMIT)
    const refused = res.filter((r) => r.status === 429)
    expect(refused).toHaveLength(5)
    expect((await refused[0].json()).error.code).toBe('daily-limit')
  })

  it('counts the reports the build saw on chain, plus the sends this instance made since', async () => {
    const { submit } = await routes()
    mocks.chain = onChainToday(DAILY_LIMIT - 1, reporter.address)
    const session = issueSession(reporter.address)
    const first = await builtAndSigned(session, 'Shop A')
    const second = await builtAndSigned(session, 'Shop B')
    expect((await submit(post(first), ctx)).status).toBe(200)
    const res = await submit(post(second), ctx)
    expect(res.status).toBe(429)
    expect((await res.json()).error.code).toBe('daily-limit')
    expect(mocks.sent).toHaveLength(1)
  })

  it('stops paying once the sponsor has paid for GLOBAL_DAILY_LIMIT reports today (counted from the chain)', async () => {
    const { submit } = await routes()
    mocks.chain = onChainToday(GLOBAL_DAILY_LIMIT - 1, others)
    const session = issueSession(reporter.address)
    const first = await builtAndSigned(session, 'Shop A')
    const second = await builtAndSigned(session, 'Shop B')
    expect((await submit(post(first), ctx)).status).toBe(200)
    const res = await submit(post(second), ctx)
    expect(res.status).toBe(429)
    expect((await res.json()).error.code).toBe('global-daily-limit')
    expect(mocks.sent).toHaveLength(1)
  })

  it('releases the reservation when devnet refused the transaction', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    mocks.failSend = 'send-failed'
    const res = await submit(post(body), ctx)
    expect(res.status).toBe(502)
    expect((await res.json()).error.code).toBe('send-failed')
    expect(countToday([], reporter.address)).toBe(0)
  })

  it('releases the reservation when the blockhash ran out before the transaction landed', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    mocks.failSend = 'expired'
    const res = await submit(post(body), ctx)
    expect((await res.json()).error.code).toBe('expired')
    expect(countToday([], reporter.address)).toBe(0)
  })

  it('keeps the reservation when the send may still land', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    mocks.failSend = 'not-confirmed'
    expect((await submit(post(body), ctx)).status).toBe(504)
    expect(countToday([], reporter.address)).toBe(1)
  })

  it("a refused resubmit of a report that landed does not erase that report's reservation", async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    expect((await submit(post(body), ctx)).status).toBe(200)
    mocks.failSend = 'send-failed' // devnet: "already processed"
    expect((await submit(post(body), ctx)).status).toBe(502)
    expect(countToday([], reporter.address)).toBe(1)
  })

  it('passes the message blockhash and a deadline inside the route budget to the send', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    const before = Date.now()
    await submit(post(body), ctx)
    const opts = mocks.sendOpts[0]
    expect(opts?.blockhash).toBe(LIFETIME.blockhash)
    expect(opts?.deadline).toBeGreaterThan(before)
    expect(opts?.deadline).toBeLessThanOrEqual(Date.now() + ROUTE_BUDGET_MS)
  })

  it('still refuses a message this server did not build', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    const res = await submit(post({ ...body, mac: 'A'.repeat(43) }), ctx)
    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('tampered')
    expect(mocks.sent).toHaveLength(0)
  })
})

/**
 * Another instance (or a fresh one) gets the submit: Vercel does not send it to the instance that ran the build,
 * so this instance's chain snapshot is empty or old. `clearCache()` empties it, like a cold instance.
 */
describe('report/submit on an instance that did not run the build', () => {
  it('reads the chain before sending, so parallel submits cannot get past the per-reporter limit', async () => {
    const { submit } = await routes()
    mocks.chain = onChainToday(DAILY_LIMIT - 1, reporter.address)
    const session = issueSession(reporter.address)
    const bodies = []
    for (let i = 0; i < 10; i++) bodies.push(await builtAndSigned(session, `Shop ${i}`))
    clearCache()
    const res = await Promise.all(bodies.map((b) => submit(post(b), ctx)))
    expect(res.filter((r) => r.status === 200)).toHaveLength(1)
    expect(res.filter((r) => r.status === 429)).toHaveLength(9)
    expect(mocks.sent).toHaveLength(1)
  })

  it('refuses once the chain already holds GLOBAL_DAILY_LIMIT sponsored reports today', async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    mocks.chain = onChainToday(GLOBAL_DAILY_LIMIT, others)
    clearCache()
    const res = await submit(post(body), ctx)
    expect(res.status).toBe(429)
    expect((await res.json()).error.code).toBe('global-daily-limit')
    expect(mocks.sent).toHaveLength(0)
  })

  it("reads the chain again when this instance's last check is older than a blockhash lifetime", async () => {
    const { submit } = await routes()
    const body = await builtAndSigned(issueSession(reporter.address))
    const later = Date.now() + 200_000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    mocks.log.length = 0
    expect((await submit(post(body), ctx)).status).toBe(200)
    expect(mocks.log.indexOf('scan:end')).toBeGreaterThan(-1)
    expect(mocks.log.indexOf('scan:end')).toBeLessThan(mocks.log.indexOf('send'))
  })
})

describe('time budget', () => {
  it('lets the slow routes run up to 60 s on the host', async () => {
    const routesWithBudget = await Promise.all([
      import('../app/api/report/build/route'),
      import('../app/api/report/submit/route'),
      import('../app/api/report/anchor/route'),
      import('../app/api/auth/verify/route'),
    ])
    for (const r of routesWithBudget) expect((r as { maxDuration?: number }).maxDuration).toBe(60)
  })
})
