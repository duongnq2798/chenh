import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gap, OZ_PER_CHI, OZ_PER_LUONG, type Row } from '@/shared/gold'
import { NBSP } from '@/lib/format'
import type { CrossPrice, ReportDraft } from '@/lib/api'
import { clearDraft, getDraft, markDraftSealed, setDraft } from './draft-store'
import { paxgRow, resultFigures } from './result-figures'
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

// result-figures reads the dictionaries through lib/i18n, which asks expo-localization for the device language.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))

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

describe('result figures (bars, gap note, tiles)', () => {
  const vndPerOz = 80_000_000
  const sjc = report.rows[0] as Row
  const g = gap(sjc, 'luong', vndPerOz)
  const h = headline(g)

  it('puts world gold, Mua vào and Bán ra on one scale with the real values', () => {
    const f = resultFigures(sjc, g, h, 'en')
    expect(f.bars.map((b) => b.key)).toEqual(['world', 'buy', 'sell'])
    expect(f.bars[0].value).toBe(g.worldValue)
    expect(f.bars[1].value).toBe(100_000_000)
    expect(f.bars[2].value).toBe(110_000_000)
    expect(f.bars[1].valueText).toBe(`100,000,000${NBSP}₫`)
    expect(f.bars[2].valueText).toBe(`110,000,000${NBSP}₫`)
    // The gap is drawn on the headline row (Bán ra) only.
    expect(f.bars[2].gapFrom).toBe(g.worldValue)
    expect(f.bars[1].gapFrom).toBeUndefined()
    expect(f.bars[0].label).toBe('World gold')
    expect(f.bars[0].sublabel).toBe("(Chênh's calculation from CoinGecko's XAU rate)")
    expect(resultFigures(sjc, g, h, 'vi').bars[0].sublabel).toBe('(Do Chênh tính từ tỷ giá XAU của CoinGecko)')
  })

  it('writes the gap note from the headline amount', () => {
    const f = resultFigures(sjc, g, h, 'en')
    expect(f.gapNote).toMatch(new RegExp(`^\\+\\d+(\\.\\d)?M${NBSP}₫ above world gold$`))
    const inVi = resultFigures(sjc, g, h, 'vi')
    expect(inVi.gapNote).toMatch(/^cao hơn giá thế giới \+/)
  })

  it('below world gold: the direction word carries the sign, no minus in the note', () => {
    // Test input: Bán ra under the world value (80M VND/oz × 1.205653 oz × 0.9999 ≈ 96.4M per lượng).
    const low: Row = { k: 'sjc', b: 90_000_000, s: 95_000_000 }
    const gl = gap(low, 'luong', vndPerOz)
    const hl = headline(gl)
    expect(hl?.amount).toBeLessThan(0)
    const f = resultFigures(low, gl, hl, 'en')
    expect(f.gapNote).toMatch(new RegExp(`^\\d+(\\.\\d)?M${NBSP}₫ below world gold$`))
    expect(f.gapNote).not.toMatch(/[−-]/)
    const inVi = resultFigures(low, gl, hl, 'vi')
    expect(inVi.gapNote).toMatch(/^thấp hơn giá thế giới \d/)
    expect(inVi.gapNote).not.toMatch(/[−-]/)
  })

  it('states the bars basis: unit, zero baseline, and how the world value is made', () => {
    const f = resultFigures(sjc, g, h, 'en')
    expect(f.barsBasis).toBe(
      'Prices per lượng (37.5 g). Every bar starts at 0 ₫, on one scale. World gold = CoinGecko XAU × 1.205653 oz × purity 0.9999.',
    )
    const inVi = resultFigures(sjc, g, h, 'vi')
    expect(inVi.barsBasis).toContain('mỗi lượng (37,5 g)')
    expect(inVi.barsBasis).toContain('0 ₫')
    expect(inVi.barsBasis).toContain('1,205653 oz')
    expect(inVi.barsBasis).toContain('độ tinh khiết 0,9999')
  })

  it('bar rows speak their amounts as words', () => {
    const f = resultFigures(sjc, g, h, 'en')
    expect(f.bars[1].accessibilityLabel).toBe('Mua vào shop buys: 100,000,000 đồng')
    expect(f.bars[2].accessibilityLabel).toBe('Bán ra shop sells: 110,000,000 đồng')
    expect(f.bars[0].accessibilityLabel).toMatch(
      /^World gold \(Chênh's calculation from CoinGecko's XAU rate\): [\d,]+ đồng$/,
    )
    const inVi = resultFigures(sjc, g, h, 'vi')
    expect(inVi.bars[1].accessibilityLabel).toBe('Mua vào tiệm mua lại: 100.000.000 đồng')
  })

  it('tiles: sell back now as a loss, break-even as a rise, long sentences for screen readers', () => {
    const f = resultFigures(sjc, g, h, 'en')
    // 110M − 100M = 10M; 1 − 100/110 = 9.09 %; 110/100 − 1 = 10.00 %.
    expect(f.sellBack?.value).toBe(`−10M${NBSP}₫`)
    expect(f.sellBack?.caption).toBe('lose 9.09%')
    expect(f.sellBack?.spoken).toBe(`Sell back now: lose 10M${NBSP}₫ (9.09%)`)
    expect(f.breakEven?.value).toBe('+10.00%')
    expect(f.breakEven?.caption).toBe('buy-back must rise')
    expect(f.breakEven?.spoken).toContain('10.00%')
  })

  it('a board with only Mua vào: no tiles, the gap sits on the buy row', () => {
    const ring = report.rows[1] as Row
    const g2 = gap(ring, 'luong', vndPerOz)
    const f = resultFigures(ring, g2, headline(g2), 'en')
    expect(f.bars.map((b) => b.key)).toEqual(['world', 'buy'])
    expect(f.bars[1].gapFrom).toBe(g2.worldValue)
    expect(f.sellBack).toBeNull()
    expect(f.breakEven).toBeNull()
  })
})

describe('PAXG token row (CoinGecko price, information only)', () => {
  // Test inputs only: arbitrary CoinGecko-shaped numbers, not live prices.
  const NOW = Date.parse('2026-12-05T01:06:00Z')
  const xaut: CrossPrice = { id: 'tether-gold', symbol: 'XAUT', vnd: 99_000_000, usd: 3_700, xau: 1.001 }
  const paxg: CrossPrice = {
    id: 'pax-gold',
    symbol: 'PAXG',
    vnd: 98_000_000,
    usd: 3_720,
    xau: 0.992,
    lastUpdatedAt: '2026-12-05T01:04:00.000Z',
  }
  const cross = [xaut, paxg]
  const row = (c: readonly CrossPrice[] | undefined, unit: 'luong' | 'chi' = 'luong', lang: 'en' | 'vi' = 'en') =>
    paxgRow(c, unit, lang, { now: NOW })

  it('per lượng = CoinGecko PAXG price in VND × 1.205653 oz; the gap to world gold = PAXG in XAU − 1', () => {
    const r = row(cross)
    if (!r) throw new Error('expected a PAXG row')
    expect(r.value).toBeCloseTo(98_000_000 * OZ_PER_LUONG)
    expect(Math.abs(r.value - 98_000_000 * 1.205653)).toBeLessThan(100)
    expect(r.valueText).toBe(`118.2M${NBSP}₫`)
    expect(r.unitText).toBe('per lượng (37.5 g)')
    expect(r.vsWorldPct).toBeCloseTo(-0.008)
    expect(r.note).toBe('Token price, not world gold: 0.80% below it')
  })

  it("KIT §5: the per-lượng figure is Chênh's calculation, not a CoinGecko field, and the row says so", () => {
    const r = row(cross)
    expect(r?.label).toBe('PAXG token')
    expect(r?.label).not.toMatch(/CoinGecko price/)
    expect(r?.sub).toBe("(Chênh's calculation from CoinGecko's PAXG price)")
    expect(r?.basis).toMatch(
      new RegExp(
        `^Chênh's calculation: CoinGecko PAXG price 98,000,000${NBSP}₫ per token \\(1 troy oz\\) × 1\\.205653 oz\\. Gap = PAXG price in XAU − 1\\.`,
      ),
    )
  })

  it('the basis says when CoinGecko last updated the PAXG price (/simple/price has its own time)', () => {
    expect(row(cross)?.basis).toMatch(/CoinGecko \/simple\/price, PAXG last updated 01:04 UTC \(2 min ago\)\.$/)
    // No time from CoinGecko: no time line, nothing guessed.
    expect(row([{ ...paxg, lastUpdatedAt: null }])?.basis).not.toMatch(/last updated/)
    expect(row([{ ...paxg, lastUpdatedAt: undefined }])?.basis).not.toMatch(/last updated/)
  })

  it('a PAXG price older than a day is not shown at all', () => {
    expect(row([{ ...paxg, lastUpdatedAt: '2026-12-04T00:00:00.000Z' }])).toBeNull()
  })

  it('per chỉ is a tenth of per lượng', () => {
    const luong = row(cross)
    const chi = row(cross, 'chi')
    if (!luong || !chi) throw new Error('expected PAXG rows')
    expect(chi.value).toBeCloseTo(98_000_000 * OZ_PER_CHI)
    expect(chi.value).toBeCloseTo(luong.value * 0.1)
    expect(chi.unitText).toBe('per chỉ (3.75 g)')
    expect(chi.basis).toContain('× 0.1205653 oz')
  })

  it('above world gold reads as above, and Vietnamese says it naturally', () => {
    expect(row([{ ...paxg, xau: 1.004 }])?.note).toBe('Token price, not world gold: 0.40% above it')
    const inVi = row(cross, 'luong', 'vi')
    expect(inVi?.label).toBe('Token PAXG')
    expect(inVi?.sub).toBe('(Do Chênh tính từ giá PAXG của CoinGecko)')
    expect(inVi?.valueText).toBe(`118,2${NBSP}triệu${NBSP}₫`)
    expect(inVi?.note).toBe('Giá token, không phải giá vàng thế giới: thấp hơn giá thế giới 0,80%')
    expect(inVi?.basis).toMatch(/^Do Chênh tính: giá PAXG của CoinGecko/)
    expect(inVi?.basis).toMatch(/cập nhật lần cuối lúc 01:04 UTC/)
  })

  it('a gap that rounds to 0.00% has no direction: "level with it"', () => {
    for (const xau of [1, 0.99996, 1.00004]) {
      const r = row([{ ...paxg, xau }])
      expect(r?.note, String(xau)).toBe('Token price, not world gold: level with it')
      expect(row([{ ...paxg, xau }], 'luong', 'vi')?.note).toBe(
        'Giá token, không phải giá vàng thế giới: ngang giá thế giới',
      )
    }
  })

  it('no row at all without a PAXG price in VND: no fallback numbers', () => {
    expect(row([xaut])).toBeNull()
    expect(row([])).toBeNull()
    expect(row(undefined)).toBeNull()
    expect(row([{ ...paxg, vnd: null }])).toBeNull()
    expect(row([{ ...paxg, vnd: 0 }])).toBeNull()
    expect(row([{ ...paxg, vnd: Number.NaN }])).toBeNull()
  })

  it('without a PAXG price in XAU: the token price only, no gap', () => {
    const r = row([{ ...paxg, xau: null }])
    expect(r?.vsWorldPct).toBeNull()
    expect(r?.note).toBe('Token price, not world gold.')
  })

  it('finds PAXG by its CoinGecko id, and speaks the row as words', () => {
    expect(row([{ ...paxg, symbol: 'paxg' }])).not.toBeNull()
    expect(row(cross)?.spoken).toMatch(
      /^PAXG token \(Chênh's calculation from CoinGecko's PAXG price\): [\d,]+ đồng per lượng\. Token price, not world gold: 0\.80% below it$/,
    )
  })
})
