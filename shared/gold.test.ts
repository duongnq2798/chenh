import { describe, expect, it } from 'vitest'
import {
  canonicalReport,
  gap,
  memoForPathA,
  memoForPathB,
  OZ_PER_LUONG,
  parseMemo,
  Report,
  toMinuteUtc,
  utf8Length,
  validateReport,
  vndPerOzFromRates,
  worldValue,
} from './gold'

const R = 'LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy'
const report: Report = {
  v: 1,
  t: '2026-12-07T09:41Z',
  u: 'luong',
  rows: [{ k: 'sjc', b: 130_800_000, s: 135_300_000 }],
  shop: 'PNJ Q3',
  r: R,
}

describe('units', () => {
  it('1 lượng is 37.5 g = 1.205653 troy oz', () => {
    expect(OZ_PER_LUONG).toBeCloseTo(1.205653, 6)
  })
  it('world value applies the unit and the purity', () => {
    const oz = 98_031_174
    expect(worldValue(oz, 'luong', 'sjc')).toBeCloseTo(oz * 1.205653 * 0.9999, -2)
    expect(worldValue(oz, 'chi', '18k')).toBeCloseTo((oz * 1.205653 * 0.75) / 10, -2)
  })
  it('VND per oz from per-BTC rates', () => {
    expect(vndPerOzFromRates(1_298_618_958.02, 13.247)).toBeCloseTo(98_031_174, -1)
    expect(() => vndPerOzFromRates(0, 1)).toThrow()
  })
})

describe('gap', () => {
  it('premium, sell-back loss and break-even for one row', () => {
    const g = gap({ k: 'sjc', b: 130_800_000, s: 135_300_000 }, 'luong', 98_031_174)
    expect(g.worldValue).toBeCloseTo(118_179_000, -4)
    expect(g.premiumSell).toBeCloseTo(135_300_000 - g.worldValue, 0)
    expect(g.premiumSellPct!).toBeCloseTo(0.1449, 3)
    expect(g.sellBackLoss).toBe(4_500_000)
    expect(g.sellBackLossPct!).toBeCloseTo(0.03326, 4)
    expect(g.breakEvenPct!).toBeCloseTo(0.0344, 4)
  })
  it('one-sided rows give nulls, not made-up numbers', () => {
    const g = gap({ k: 'nhan9999', s: 13_400_000 }, 'chi', 98_031_174)
    expect(g.premiumSell).not.toBeNull()
    expect(g.sellBackLoss).toBeNull()
    expect(g.breakEvenPct).toBeNull()
    expect(g.premiumBuy).toBeNull()
  })
})

describe('report', () => {
  it('a good report validates', () => {
    expect(validateReport(report, { requireReporter: true })).toEqual([])
  })
  it('rejects misreads: out of range, b above s, unknown keys, bad time', () => {
    expect(validateReport({ ...report, rows: [{ k: 'sjc', s: 13_530_000 }] })).toContain('rows.0.s')
    expect(validateReport({ ...report, u: 'chi', rows: [{ k: 'sjc', s: 13_530_000 }] })).toEqual([])
    expect(validateReport({ ...report, rows: [{ k: 'sjc', b: 136_000_000, s: 135_300_000 }] })).toContain('rows.0.b>s')
    expect(validateReport({ ...report, extra: 1 })).toContain('extra:unknown')
    expect(validateReport({ ...report, t: '2026-12-07T09:41:00Z' })).toContain('t')
    expect(validateReport({ ...report, rows: [{ k: 'sjc' }] })).toContain('rows.0.empty')
    expect(validateReport({ ...report, rows: [{ k: 'sjc', s: 135_300_000.5 }] })).toContain('rows.0.s')
    expect(validateReport({ ...report, area: 'w3gv' })).toContain('area')
    expect(validateReport({ ...report, shop: 'x'.repeat(41) })).toContain('shop')
  })
  it('reporter is required only when asked', () => {
    const { r: _r, ...noReporter } = report
    expect(validateReport(noReporter)).toEqual([])
    expect(validateReport(noReporter, { requireReporter: true })).toContain('r')
  })
  it('canonical JSON has a fixed key order whatever the input order', () => {
    const shuffled = {
      r: R,
      shop: 'PNJ Q3',
      rows: [{ s: 135_300_000, b: 130_800_000, k: 'sjc' }],
      u: 'luong',
      t: report.t,
      v: 1,
    }
    expect(canonicalReport(shuffled as Report)).toBe(canonicalReport(report))
    expect(canonicalReport(report)).toBe(
      '{"v":1,"t":"2026-12-07T09:41Z","u":"luong","rows":[{"k":"sjc","b":130800000,"s":135300000}],"shop":"PNJ Q3","r":"' +
        R +
        '"}',
    )
  })
  it('memos round-trip and stay under 600 bytes for four full rows', () => {
    const full: Report = {
      ...report,
      rows: [
        { k: 'sjc', b: 130_800_000, s: 135_300_000 },
        { k: 'nhan9999', b: 129_000_000, s: 132_000_000 },
        { k: '24k', b: 128_000_000, s: 131_500_000 },
        { k: '18k', b: 90_000_000, s: 99_000_000 },
      ],
      shop: 'Tiệm vàng Kim Thành Q.Bình Thạnh',
      area: 'w3gv2',
      img: 'a'.repeat(64),
      sgt: R,
    }
    const sig = '5'.repeat(88)
    expect(utf8Length(memoForPathB(full, sig))).toBeLessThanOrEqual(600)
    expect(parseMemo(memoForPathA(full))).toEqual({ path: 'A', report: full })
    expect(parseMemo(memoForPathB(full, sig))).toEqual({ path: 'B', report: full, signature: sig })
  })
  it('parseMemo refuses other memos, invalid reports and non-canonical bodies', () => {
    expect(parseMemo('tripwire v1|x')).toBeNull()
    expect(parseMemo('chenh:v1:{')).toBeNull()
    expect(parseMemo('chenh:v1:' + JSON.stringify({ ...report, rows: [] }))).toBeNull()
    expect(parseMemo('chenh:v1:' + canonicalReport(report).replace('{', '{ '))).toBeNull()
  })
  it('utf8Length counts Vietnamese letters as multi-byte', () => {
    expect(utf8Length('Chênh')).toBe(6)
    expect(utf8Length('ặ')).toBe(3)
  })
  it('minute UTC', () => {
    expect(toMinuteUtc(new Date('2026-12-07T09:41:37.123Z'))).toBe('2026-12-07T09:41Z')
  })
})
