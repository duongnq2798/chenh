import { beforeEach, describe, expect, it } from 'vitest'
import { gap, OZ_PER_LUONG, type Row } from '@/shared/gold'
import { NBSP } from '@/lib/format'
import type { ReportDraft } from '@/lib/api'
import { clearDraft, getDraft, markDraftSealed, setDraft } from './draft-store'
import {
  authorityState,
  formatUsd,
  formatUsdCompact,
  headline,
  ozFactorText,
  pickRow,
  ratioText,
  reserveInLuong,
} from './result-maths'

// Test inputs only: arbitrary numbers inside the contract's ranges, not real prices.
const report: ReportDraft = {
  v: 1,
  t: '2026-12-07T09:41Z',
  u: 'luong',
  rows: [
    { k: 'sjc', b: 100_000_000, s: 110_000_000 },
    { k: 'nhan9999', b: 90_000_000 },
  ],
}

describe('draft store', () => {
  beforeEach(() => clearDraft())

  it('takes a valid board and refuses an invalid one', () => {
    const ok = setDraft({ report, photoUri: 'file:///x.jpg' })
    expect(ok.ok).toBe(true)
    expect(getDraft()?.report).toBe(report)
    expect(getDraft()?.photoUri).toBe('file:///x.jpg')
    expect(getDraft()?.sealedSignature).toBeNull()

    const bad = setDraft({ report: { ...report, rows: [{ k: 'sjc', b: 5, s: 6 }] } })
    expect(bad.ok).toBe(false)
    expect(getDraft()?.report).toBe(report)
  })

  it('marks only the same board as sealed', () => {
    const first = setDraft({ report })
    const second = setDraft({ report })
    if (!first.ok || !second.ok) throw new Error('setDraft failed')
    markDraftSealed(first.id, 'sig-old')
    expect(getDraft()?.sealedSignature).toBeNull()
    markDraftSealed(second.id, 'sig-new')
    expect(getDraft()?.sealedSignature).toBe('sig-new')
  })
})

describe('result maths', () => {
  it('picks the chosen row, else the first', () => {
    expect(pickRow(report.rows, 'nhan9999')?.k).toBe('nhan9999')
    expect(pickRow(report.rows, '18k')?.k).toBe('sjc')
    expect(pickRow([], null)).toBeNull()
  })

  it('leads with premiumSell, or premiumBuy when the board gave only Mua vào', () => {
    const vndPerOz = 80_000_000
    const sell = headline(gap(report.rows[0] as Row, 'luong', vndPerOz))!
    const w = vndPerOz * OZ_PER_LUONG * 0.9999
    expect(sell.mode).toBe('sell')
    expect(sell.amount).toBeCloseTo(110_000_000 - w)
    expect(sell.pct).toBeCloseTo(110_000_000 / w - 1)
    const buy = headline(gap(report.rows[1] as Row, 'luong', vndPerOz))!
    expect(buy.mode).toBe('buy')
    expect(buy.amount).toBeCloseTo(90_000_000 - w)
  })

  it('writes the oz factor per unit and language', () => {
    expect(ozFactorText('luong', 'en')).toBe('1.205653')
    expect(ozFactorText('luong', 'vi')).toBe('1,205653')
    expect(ozFactorText('chi', 'en')).toBe('0.1205653')
  })

  it('formats USD', () => {
    expect(formatUsd(3734.4, 'en')).toBe('$3,734')
    expect(formatUsd(3734.4, 'vi')).toBe(`3.734${NBSP}US$`)
    expect(formatUsd(12.5, 'en')).toBe('$12.50')
    expect(formatUsdCompact(128_241.9, 'en')).toBe('$128.2K')
    expect(formatUsdCompact(128_241.9, 'vi')).toBe(`128,2${NBSP}nghìn${NBSP}US$`)
  })

  it('reads authorities without guessing', () => {
    expect(authorityState(true)).toBe('set')
    expect(authorityState(false)).toBe('none')
    expect(authorityState(null)).toBe('unknown')
    expect(authorityState('GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1')).toBe('set')
    expect(authorityState('maybe')).toBe('unknown')
  })

  it('states the reserve as lượng of world gold', () => {
    expect(reserveInLuong(OZ_PER_LUONG * 1000 * 27, 1000)).toBeCloseTo(27)
    expect(reserveInLuong(null, 1000)).toBeNull()
    expect(reserveInLuong(1000, 0)).toBeNull()
    expect(ratioText(27.4, 'en')).toBe('27')
    expect(ratioText(3.44, 'vi')).toBe('3,4')
    expect(ratioText(0.01, 'en')).toBe('<0.1')
  })
})
