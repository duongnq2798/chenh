/**
 * GET /api/feed with user-content controls (PLAN-TOP1 S5, M8): FEED_DENYLIST hides reports from the feed and its
 * consensus (the chain keeps them), and reports from shops named TEST are marked `test: true` and stay out of the
 * consensus. Report values are TEST FIXTURES. No network: the chain scan, CoinGecko and .skr lookups are stubbed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearCache } from './cache'
import type { ChainItem } from './feed'
import type { Report } from './gold'

const mocks = vi.hoisted(() => ({ items: [] as unknown[] }))

vi.mock('./feed', async (orig) => ({
  ...(await orig<typeof import('./feed')>()),
  scanChain: async () => ({ items: mocks.items, sponsor: 'Sponsor', fetchedAt: '2026-12-07T05:00:00.000Z' }),
}))
vi.mock('./coingecko', async (orig) => ({
  ...(await orig<typeof import('./coingecko')>()),
  paxgSeries: async () => {
    throw new Error('not used here')
  },
}))
vi.mock('./seeker', async (orig) => ({
  ...(await orig<typeof import('./seeker')>()),
  skrNameOrNull: async () => null,
}))

const R1 = 'Rep1111111111111111111111111111111111111111'
const R2 = 'Rep2222222222222222222222222222222222222222'
const R3 = 'Rep3333333333333333333333333333333333333333'

function item(signature: string, r: string, shop: string, s: number): ChainItem {
  const t = new Date(Date.now() - 60_000).toISOString().slice(0, 16) + 'Z'
  const report: Report = { v: 1, t, u: 'luong', rows: [{ k: 'sjc', s }], shop, r }
  return { signature, at: null, atMs: Date.now() - 60_000, path: 'A', report }
}

const ctx = { params: Promise.resolve({}) }
const get = () => new Request('http://localhost/api/feed', { headers: { 'x-forwarded-for': `t${Math.random()}` } })

async function feed() {
  const { GET } = await import('../app/api/feed/route')
  const res = await GET(get(), ctx)
  expect(res.status).toBe(200)
  return res.json()
}

beforeEach(() => {
  clearCache()
  delete process.env.FEED_DENYLIST
  mocks.items = [
    item('sigOk', R1, 'Fixture shop', 135_000_000),
    item('sigSmoke', R2, 'SMOKE TEST', 300_000_000),
    item('sigAbuse', R3, 'Fixture shop', 390_000_000),
  ]
})
afterEach(() => {
  delete process.env.FEED_DENYLIST
})

describe('GET /api/feed', () => {
  it('marks reports from shops named TEST and keeps them out of the consensus', async () => {
    const out = await feed()
    const bySig = Object.fromEntries(out.items.map((i: { signature: string; test: boolean }) => [i.signature, i.test]))
    expect(bySig).toEqual({ sigOk: false, sigSmoke: true, sigAbuse: false })
    expect(out.consensus).toEqual([expect.objectContaining({ kind: 'sjc', s: 262_500_000, devices: 2 })])
  })

  it('FEED_DENYLIST hides reports by reporter or signature, from the items and from the consensus', async () => {
    process.env.FEED_DENYLIST = `${R3},sigSmoke`
    const out = await feed()
    expect(out.items.map((i: { signature: string }) => i.signature)).toEqual(['sigOk'])
    expect(out.consensus).toEqual([expect.objectContaining({ s: 135_000_000, devices: 1 })])
  })
})
