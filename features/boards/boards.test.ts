import { describe, expect, it, vi } from 'vitest'
import type { Feed } from '@/lib/api'
import {
  cleanUntrusted,
  consensusLines,
  explorerUrl,
  leadKind,
  newestFirst,
  PENDING_MAX_AGE_MS,
  pendingReceipts,
  premiumFor,
  receiptAsFeedItem,
  withoutHidden,
  type FeedItemX,
  type OwnReceipt,
} from './feed-model'
import { reportIssueUrl } from './report'

// report.ts writes its template through lib/i18n, which asks expo-localization for the device language.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))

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

describe('own boards not yet in the feed (pending)', () => {
  const NOW = Date.parse('2026-12-07T10:00:00Z')
  const S1 = '2'.repeat(88)
  const S2 = '3'.repeat(88)
  // Test inputs only: receipts shaped like features/sign SealedResult.
  function receipt(signature: string, over: Partial<OwnReceipt> = {}): OwnReceipt {
    return {
      signature,
      explorer: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
      path: 'A',
      report: item().report,
      confirmedAt: NOW - 60_000,
      ...over,
    }
  }
  const opts = { kind: null, limit: 30, now: NOW }

  it('lists receipts the feed does not have yet, newest first', () => {
    const older = receipt(S1, { confirmedAt: NOW - 120_000 })
    const newer = receipt(S2, { confirmedAt: NOW - 60_000 })
    const listed = receipt(SIG)
    expect(pendingReceipts([older, listed, newer], [item()], opts).map((r) => r.signature)).toEqual([S2, S1])
  })

  it('follows the kind filter', () => {
    const ring = receipt(S1, { report: { ...item().report, rows: [{ k: 'nhan9999', s: 105_000_000 }] } })
    expect(pendingReceipts([ring], [], { ...opts, kind: 'sjc' })).toEqual([])
    expect(pendingReceipts([ring], [], { ...opts, kind: 'nhan9999' })).toHaveLength(1)
  })

  it('a full page: a receipt older than its oldest row may have scrolled out, so it is not called pending', () => {
    const page = [
      item({ signature: '4'.repeat(88), at: '2026-12-07T09:50:00.000Z' }),
      item({ signature: '6'.repeat(88), at: '2026-12-07T09:40:00.000Z' }),
    ]
    const before = receipt(S1, { confirmedAt: Date.parse('2026-12-07T09:30:00Z') })
    const after = receipt(S2, { confirmedAt: Date.parse('2026-12-07T09:45:00Z') })
    expect(pendingReceipts([before, after], page, { ...opts, limit: 2 }).map((r) => r.signature)).toEqual([S2])
    // Not a full page: the feed would have listed it, so it is still pending.
    expect(pendingReceipts([before], page, { ...opts, limit: 30 })).toHaveLength(1)
  })

  it('stops calling a receipt pending after a day', () => {
    expect(pendingReceipts([receipt(S1, { confirmedAt: NOW - PENDING_MAX_AGE_MS - 1 })], [], opts)).toEqual([])
    expect(pendingReceipts([receipt(S1, { confirmedAt: NOW - PENDING_MAX_AGE_MS + 1 })], [], opts)).toHaveLength(1)
  })

  it('as a row: no chain time, no premium, Verified only when the server put an SGT in the signed report', () => {
    const plain = receiptAsFeedItem(receipt(S1))
    expect(plain).toMatchObject({ signature: S1, at: null, path: 'A', skr: null, verifiedSeeker: false })
    expect(plain.premium).toBeNull()
    expect(plain.premiums).toBeNull()
    expect(explorerUrl(plain)).toBe(`https://explorer.solana.com/tx/${S1}?cluster=devnet`)
    const sgt = receiptAsFeedItem(receipt(S2, { report: { ...item().report, sgt: '5mXb'.padEnd(44, 'b') } }))
    expect(sgt.verifiedSeeker).toBe(true)
  })
})

describe('hidden reporters', () => {
  it('drops rows from reporters hidden on this phone', () => {
    const other = 'D2ehZ1xVxkE3m3ZcQ5qB8x9w7Yk4mR1hTfJ6pLsUtCrs'
    const a = item()
    const b = item({ signature: '4'.repeat(88), report: { ...item().report, r: other } })
    expect(withoutHidden([a, b], [ADDR])).toEqual([b])
    expect(withoutHidden([a, b], [])).toEqual([a, b])
  })
})

describe('report link', () => {
  // URL search params without relying on a URL global in the test runtime.
  function params(url: string): Record<string, string> {
    const out: Record<string, string> = {}
    for (const part of url.split('?')[1].split('&')) {
      const [k, v] = part.split('=')
      out[k] = decodeURIComponent(v)
    }
    return out
  }

  it('opens a prefilled GitHub issue that carries the signature and its explorer link, nothing personal', () => {
    const url = reportIssueUrl(SIG, 'en')
    if (!url) throw new Error('expected a link')
    expect(url.startsWith('https://github.com/duongnq2798/chenh/issues/new?title=')).toBe(true)
    const p = params(url)
    expect(Object.keys(p).sort()).toEqual(['body', 'title'])
    expect(p.title).toBe(`Report a signed board: ${SIG}`)
    expect(p.body).toContain(`Signature: ${SIG}`)
    expect(p.body).toContain(`https://explorer.solana.com/tx/${SIG}?cluster=devnet`)
    expect(p.body).not.toContain(ADDR)
  })

  it('writes the issue template in the app language', () => {
    const p = params(reportIssueUrl(SIG, 'vi') as string)
    expect(p.title).toBe(`Báo cáo bảng giá đã ký: ${SIG}`)
    expect(p.body).toContain(`Chữ ký: ${SIG}`)
  })

  it('refuses anything that is not a transaction signature', () => {
    expect(reportIssueUrl('not a signature', 'en')).toBeNull()
    expect(reportIssueUrl(`${SIG}&title=x`, 'en')).toBeNull()
  })
})
