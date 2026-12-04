import { describe, expect, it } from 'vitest'
import type { Feed } from '@/lib/api'
import {
  cleanUntrusted,
  consensusLines,
  explorerUrl,
  leadKind,
  newestFirst,
  premiumFor,
  type FeedItemX,
} from './feed-model'

const SIG = '5'.repeat(88)
const ADDR = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'

// Test inputs only, not real reports.
function item(over: Partial<FeedItemX> = {}): FeedItemX {
  return {
    signature: SIG,
    at: '2026-12-07T09:42:00.000Z',
    path: 'A',
    report: {
      v: 1,
      t: '2026-12-07T09:41Z',
      u: 'luong',
      rows: [
        { k: 'sjc', b: 100_000_000, s: 110_000_000 },
        { k: 'nhan9999', s: 105_000_000 },
      ],
      r: ADDR,
    },
    skr: null,
    verifiedSeeker: false,
    premium: null,
    ...over,
  }
}

describe('untrusted text', () => {
  it('strips control and bidi characters, NFC, single spaces, 40 characters', () => {
    expect(cleanUntrusted('  Shop‮ A\u0007 \n B ')).toBe('Shop A B')
    expect(cleanUntrusted('Vèng')).toBe('Vèng')
    expect([...cleanUntrusted('x'.repeat(60))].length).toBe(40)
    expect(cleanUntrusted('​‏')).toBe('')
    expect(cleanUntrusted(42)).toBe('')
  })
})

describe('feed items', () => {
  it('builds the devnet explorer link when the server gives none', () => {
    expect(explorerUrl(item())).toBe(`https://explorer.solana.com/tx/${SIG}?cluster=devnet`)
    expect(explorerUrl(item({ explorer: 'https://evil.example/tx' }))).toBe(
      `https://explorer.solana.com/tx/${SIG}?cluster=devnet`,
    )
    expect(explorerUrl({ signature: 'not a sig' })).toBeNull()
  })

  it('finds the premium for a row kind', () => {
    const p = (kind: 'sjc' | 'nhan9999') => ({
      kind,
      unit: 'luong' as const,
      worldValue: 1,
      premiumSell: 1,
      premiumSellPct: 0.1,
      sellBackLoss: null,
      sellBackLossPct: null,
      breakEvenPct: null,
    })
    expect(premiumFor(item({ premiums: [p('sjc'), p('nhan9999')] }), 'nhan9999')?.kind).toBe('nhan9999')
    expect(premiumFor(item({ premium: p('sjc') }), 'sjc')?.kind).toBe('sjc')
    expect(premiumFor(item({ premium: p('sjc') }), 'nhan9999')).toBeNull()
  })

  it('leads with the filtered kind when the board has it', () => {
    expect(leadKind(item(), 'nhan9999')).toBe('nhan9999')
    expect(leadKind(item(), '18k')).toBe('sjc')
    expect(leadKind(item(), null)).toBe('sjc')
  })

  it('sorts newest first', () => {
    const a = item({ signature: 'a', at: '2026-12-07T08:00:00Z' })
    const b = item({ signature: 'b', at: '2026-12-07T09:00:00Z' })
    // No chain time: falls back to the observed time (09:41).
    const c = item({ signature: 'c', at: 'bad' })
    const d = item({ signature: 'd', at: 'bad', report: { ...item().report, t: 'bad' } })
    expect(newestFirst([a, d, c, b]).map((i) => i.signature)).toEqual(['c', 'b', 'a', 'd'])
  })

  it('falls back to the observed time when the chain gave no block time', () => {
    const late = item({ signature: 'late', at: null, report: { ...item().report, t: '2026-12-07T11:00Z' } })
    const early = item({ signature: 'early', at: '2026-12-07T10:00:00.000Z' })
    expect(newestFirst([early, late]).map((i) => i.signature)).toEqual(['late', 'early'])
  })
})

describe('consensus lines', () => {
  const feed = (consensus: unknown[]) =>
    ({ items: [], consensus, fetchedAt: '2026-12-07T10:00:00Z' }) as unknown as Feed
  it('keeps well-formed lines, reads a null area and the basis', () => {
    const lines = consensusLines(
      feed([
        { kind: 'sjc', area: null, unit: 'luong', s: 110_000_000, devices: 3, basis: 'verified' },
        { kind: 'nhan9999', area: 'w3gv2', s: 105_000_000.4, devices: 1 },
        { kind: 'gold', area: null, s: 1, devices: 1 },
        { kind: 'sjc', area: null, s: 110_000_000, devices: 0 },
      ]),
    )
    expect(lines).toEqual([
      { kind: 'sjc', area: null, unit: 'luong', s: 110_000_000, devices: 3, basis: 'verified' },
      { kind: 'nhan9999', area: 'w3gv2', unit: null, s: 105_000_000, devices: 1, basis: 'unverified' },
    ])
    expect(consensusLines({ items: [], fetchedAt: '' } as unknown as Feed)).toEqual([])
  })
})
