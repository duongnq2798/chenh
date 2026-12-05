/**
 * The daily-gap extractors on saved pages. The DOM text in e2e/fixtures/boards/evidence was captured back to back with
 * the board screenshots on 5 Dec 2026 (see SOURCES.md there); the expected rows come from expected.json, the same file
 * the OCR tests read, so the text extractor and the photo parser are held to one answer. BTMC has no evidence file
 * there, so its page text from the first daily run is kept in ./fixtures.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import expected from '@/e2e/fixtures/boards/expected.json'
import { gap, OZ_PER_LUONG as APP_OZ_PER_LUONG, RANGE_VND as APP_RANGE_VND } from '@/shared/gold'
import {
  computeGap,
  extractShop,
  inferBoardUnit,
  OZ_PER_LUONG,
  parsePrice,
  RANGE_VND,
  readUnitPhrase,
  SHOPS,
  tokenize,
} from './extract.mjs'

type ShopId = keyof typeof SHOPS
type ExpectedRow = { b: number; s?: number | null }
type ExpectedBoard = {
  file: string
  unit: string
  rows: Record<string, ExpectedRow | undefined>
  empty: Record<string, string | undefined>
}

const evidence = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../e2e/fixtures/boards/evidence/${name}.txt`, import.meta.url)), 'utf8')
const board = (file: string) => {
  const b = (expected.boards as ExpectedBoard[]).find((x) => x.file === file)
  if (!b) throw new Error(`no expected.json entry for ${file}`)
  return b
}

/** Evidence file -> shop extractor, and the page's own time as SOURCES.md quotes it. */
const CASES: { name: string; shop: ShopId; pageTime: string }[] = [
  { name: 'pnj-web-2026-12-05-0900', shop: 'pnj', pageTime: '05/12/2026 09:20:45' },
  { name: 'pnj-phone-2026-12-05-0908', shop: 'pnj', pageTime: '05/12/2026 09:20:45' },
  { name: 'doji-web-2026-12-05-0902', shop: 'doji', pageTime: '16:01 ngày 05/12/2026' },
  { name: 'phuquy-web-2026-12-05-0901', shop: 'phuquy', pageTime: '09:22 05/12/2026' },
  { name: 'btmh-web-2026-12-05-0906', shop: 'btmh', pageTime: '2026-12-05 10:05:25' },
  { name: 'mihong-web-2026-12-05-0901', shop: 'mihong', pageTime: '05/12/2026 08:33' },
  { name: 'ngoctham-web-2026-12-05-0905', shop: 'ngoctham', pageTime: '05/12/2026 9:07 AM' },
  { name: 'sjc-phone-2026-12-05-0907', shop: 'sjc', pageTime: '08:18 05/12/2026' },
]

describe('daily-gap extractors on the saved evidence pages', () => {
  for (const c of CASES) {
    it(`${c.name}: unit, page time, SJC bar and 9999 ring as in expected.json`, () => {
      const want = board(`${c.name}.png`)
      const got = extractShop(c.shop, evidence(c.name))
      expect(got.error).toBeUndefined()
      expect(got.ok).toBe(true)
      expect(got.unit?.board).toBe(want.unit)
      expect(got.unit?.source).toBe('page')
      expect(got.pageTime).toBe(c.pageTime)
      for (const [key, kind] of [
        ['sjc', 'sjc'],
        ['ring', 'nhan9999'],
      ] as const) {
        const row = got.rows[key]
        const exp = want.rows[kind]
        if (exp) {
          expect({ b: row.buy, s: row.sell }).toEqual({ b: exp.b, s: exp.s ?? null })
          const perLuong = want.unit === 'chi' ? 10 : 1
          expect(row.buyPerLuong).toBe(exp.b * perLuong)
          expect(row.sellPerLuong).toBe(exp.s == null ? null : exp.s * perLuong)
          // A one-sided row is kept, but says why the gap cannot be computed.
          expect(Boolean(row.missing)).toBe(exp.s == null)
        } else {
          expect(want.empty[kind]).toBeDefined()
          expect(row.buy).toBeNull()
          expect(row.sell).toBeNull()
          expect(row.missing).toBeTruthy()
        }
      }
    })
  }

  it('DOJI: reads the gold table (Nghìn VND/chỉ), not the silver table above it (Nghìn VND/lượng)', () => {
    const got = extractShop('doji', evidence('doji-web-2026-12-05-0902'))
    expect(got.unit).toMatchObject({ board: 'chi', money: 1000, phrases: ['Đơn vị: Nghìn VND/chỉ'] })
    expect(got.rows.sjc.label).toBe('VÀNG MIẾNG SJC')
    expect(got.rows.ring.label).toBe('NHẪN TRÒN 9999 HƯNG THỊNH VƯỢNG')
    expect(got.rows.sjc.sellPerLuong).toBe(138_000_000)
  })

  it('PNJ: the first SJC row (TPHCM), thousand đồng per lượng', () => {
    const got = extractShop('pnj', evidence('pnj-web-2026-12-05-0900'))
    expect(got.unit).toMatchObject({ board: 'luong', money: 1000 })
    expect(got.rows.sjc).toMatchObject({ buyRaw: '134.000', sellRaw: '138.000', sellPerLuong: 138_000_000 })
    expect(got.rows.ring.label).toBe('Nhẫn Trơn PNJ 999.9')
  })

  it('BTMH: the ring row prints Mua vào only, so it has no Bán ra and says so', () => {
    const got = extractShop('btmh', evidence('btmh-web-2026-12-05-0906'))
    expect(got.rows.ring).toMatchObject({ label: 'Trang sức - Nhẫn tròn BTMH', buy: 13_220_000, sell: null })
    expect(got.rows.ring.missing).toMatch(/Bán ra is blank/)
    expect(got.rows.sjc).toMatchObject({ label: 'Vàng miếng SJC (Cty CP BTMH)', buy: 13_400_000, sell: 13_800_000 })
  })

  it('Mi Hồng: skips the row unit, row time and change lines; no ring row on the page', () => {
    const got = extractShop('mihong', evidence('mihong-web-2026-12-05-0901'))
    expect(got.rows.sjc).toMatchObject({ buyRaw: '13,550,000', sellRaw: '13,700,000' })
    expect(got.rows.ring.missing).toMatch(/no ring/)
  })

  it('carries the caveats: Ngọc Thẩm ring label says 24K only; DOJI stamp follows the load time', () => {
    const nt = extractShop('ngoctham', evidence('ngoctham-web-2026-12-05-0905'))
    expect(nt.rows.ring.note).toMatch(/24K/)
    expect(nt.rows.sjc.note).toBeUndefined()
    expect(extractShop('doji', evidence('doji-web-2026-12-05-0902')).pageTimeNote).toMatch(/load time/)
  })

  it('SJC: the 1L/10L/1KG bar and the first ring row, not the 5 chỉ or small-bar duplicates', () => {
    const got = extractShop('sjc', evidence('sjc-phone-2026-12-05-0907'))
    expect(got.rows.sjc.label).toBe('VÀNG SJC 1L, 10L, 1KG')
    expect(got.rows.ring.label).toBe('VÀNG NHẪN SJC 99,99% 1 CHỈ, 2 CHỈ, 5 CHỈ')
    expect(got.rows.ring.sell).toBe(137_800_000)
  })

  it('BTMC (page text of the 5 Dec run): thousand đồng, weight unit inferred as chỉ, ring as in SOURCES.md', () => {
    const text = readFileSync(
      fileURLToPath(new URL('./fixtures/btmc-web-2026-12-05-0933.txt', import.meta.url)),
      'utf8',
    )
    const got = extractShop('btmc', text)
    expect(got.pageTime).toBe('05/12/2026 10:00')
    expect(got.unit).toMatchObject({ board: 'chi', money: 1000, source: 'inferred-range' })
    // SOURCES.md, btmc-table-2026-12-05-1000.png (same "Cập nhật lúc 05/12/2026 10:00"): NHẪN TRÒN TRƠN 13320 / 13770.
    expect(got.rows.ring).toMatchObject({ label: 'NHẪN TRÒN TRƠN BẢO TÍN', buy: 13_320_000, sell: 13_770_000 })
    // The VÀNG MIẾNG SJC row is below that image's crop; the value is the page text's.
    expect(got.rows.sjc).toMatchObject({ label: 'VÀNG MIẾNG SJC', buy: 13_320_000, sell: 13_800_000 })
    expect(got.rows.sjc.sellPerLuong).toBe(138_000_000)
  })
})

describe('daily-gap: refusing to guess', () => {
  it('a bot-check page is reported as missing, never read', () => {
    const got = extractShop('sjc', 'sjc.com.vn\nPerforming security verification\nThis website uses a security service')
    expect(got.ok).toBe(false)
    expect(got.error).toMatch(/bot-check/)
    expect(got.rows.sjc.sell).toBeNull()
  })

  it('a page without its unit line is missing, not assumed', () => {
    const text = evidence('pnj-web-2026-12-05-0900').replace('(Đơn vị: ngàn đồng/lượng)', '')
    const got = extractShop('pnj', text)
    expect(got.ok).toBe(false)
    expect(got.error).toMatch(/unit line not found/)
  })

  it('a price that does not fit the unit is dropped with a reason', () => {
    // The Ngọc Thẩm page claiming VND per lượng: 13.700.000 đ per lượng is far below any gold price.
    const text = evidence('ngoctham-web-2026-12-05-0905').replace('VND/Chỉ', 'VND/lượng')
    const got = extractShop('ngoctham', text)
    expect(got.unit?.board).toBe('luong')
    expect(got.rows.sjc.sell).toBeNull()
    expect(got.rows.sjc.missing).toMatch(/outside the range/)
  })

  it('a missing table heading means the shop is missing', () => {
    expect(extractShop('doji', 'nothing here').error).toMatch(/price table not found/)
  })
})

describe('daily-gap helpers', () => {
  it('tokenize splits DOM text on pipes, tabs and newlines', () => {
    expect(tokenize('|a| b \t c\n\nd |')).toEqual(['a', 'b', 'c', 'd'])
  })

  it('parsePrice reads both thousand separators and rejects decimals', () => {
    expect(parsePrice('134.000')).toBe(134_000)
    expect(parsePrice('13,250,000')).toBe(13_250_000)
    expect(parsePrice('12.200.000')).toBe(12_200_000)
    expect(parsePrice('3,794.976')).toBeNull()
    expect(parsePrice('99.99')).toBeNull()
    expect(parsePrice('+200.000')).toBeNull()
    expect(parsePrice('13320')).toBeNull()
    expect(parsePrice('13320', true)).toBe(13_320)
  })

  it('readUnitPhrase understands the units the shops print', () => {
    expect(readUnitPhrase('(Đơn vị: ngàn đồng/lượng)')).toEqual({ money: 1000, board: 'luong' })
    expect(readUnitPhrase('Đơn vị: Nghìn VND/chỉ')).toEqual({ money: 1000, board: 'chi' })
    expect(readUnitPhrase('(VNĐ/Chỉ)')).toEqual({ money: 1, board: 'chi' })
    expect(readUnitPhrase('Đơn vị tính: VNĐ / lượng')).toEqual({ money: 1, board: 'luong' })
    expect(readUnitPhrase('x1000đ/lượng')).toEqual({ money: 1000, board: 'luong' })
    expect(readUnitPhrase('ĐVT 1 = 1.000 VNĐ')).toEqual({ money: 1000, board: null })
  })

  it('inferBoardUnit answers only when exactly one unit fits', () => {
    expect(inferBoardUnit([13320, 13770], 1000)).toBe('chi')
    expect(inferBoardUnit([133200, 138000], 1000)).toBe('luong')
    expect(inferBoardUnit([35000, 38000], 1000)).toBeNull() // fits both ranges
    expect(inferBoardUnit([], 1000)).toBeNull()
  })

  it('uses the app constants (shared/gold.ts)', () => {
    expect(OZ_PER_LUONG).toBe(APP_OZ_PER_LUONG)
    expect(RANGE_VND).toEqual(APP_RANGE_VND)
  })

  it('computeGap matches the app gap() for an SJC row', () => {
    const vndPerOz = 98_794_354.90212585
    const row = { buyPerLuong: 134_000_000, sellPerLuong: 138_000_000 }
    const got = computeGap(row, vndPerOz)
    const app = gap({ k: 'sjc', b: 134_000_000, s: 138_000_000 }, 'luong', vndPerOz)
    expect(got.worldPerLuong).toBe(Math.round(app.worldValue))
    expect(got.premiumVnd).toBe(Math.round(app.premiumSell!))
    expect(got.premiumPct).toBe(Math.round(app.premiumSellPct! * 10000) / 100)
    expect(got.sellBackLossVnd).toBe(app.sellBackLoss)
    expect(got.sellBackLossPct).toBe(Math.round(app.sellBackLossPct! * 10000) / 100)
    expect(got.breakEvenPct).toBe(Math.round(app.breakEvenPct! * 10000) / 100)
  })

  it('computeGap leaves the gap empty when Bán ra is missing', () => {
    const got = computeGap({ buyPerLuong: 132_200_000, sellPerLuong: null }, 98_794_354.9)
    expect(got.premiumVnd).toBeNull()
    expect(got.sellBackLossVnd).toBeNull()
    expect(got.buyVsWorldVnd).not.toBeNull()
  })
})
