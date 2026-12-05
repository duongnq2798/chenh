/**
 * SYNTHETIC FIXTURES. Every board below was written by hand, modelled on common Vietnamese gold
 * board layouts (row labels, Mua vào / Bán ra columns, unit lines, LED misreads). They are not
 * photos or transcripts of any real shop, and their prices are made up for testing only.
 */
import { describe, expect, it } from 'vitest'
import {
  fold,
  measureSlant,
  OcrLine,
  parseBoard,
  rawValues,
  readUnitHeader,
  splitGluedNumbers,
  toDigits,
} from './parse-board'

const lines = (text: string): OcrLine[] =>
  text
    .trim()
    .split('\n')
    .map((t) => ({ text: t.trim() }))

/** Builds boxed OCR blocks: each cell is [text, column x, row y]. */
const boxed = (cells: [string, number, number][], h = 40): OcrLine[] =>
  cells.map(([text, x, y]) => ({ text, box: { x, y, w: Math.max(30, text.length * 18), h } }))

const value = (p: ReturnType<typeof parseBoard>, kind: 'sjc' | 'nhan9999' | '24k' | '18k', side: 'b' | 's') =>
  p.slots[kind]?.[side]?.value

describe('helpers', () => {
  it('folds Vietnamese text', () => {
    expect(fold('Nhẫn Trơn 9999 – Đơn vị: nghìn đồng/lượng')).toBe('nhan tron 9999 – don vi: nghin dong/luong')
    expect(fold('BÁN RA')).toBe('ban ra')
  })
  it('fixes LED digits only inside numbers', () => {
    expect(toDigits('l35.3OO')).toEqual({ digits: '135.300', corrected: true })
    expect(toDigits('B5.3OO')).toEqual({ digits: '85.300', corrected: true })
    expect(toDigits('135,300')).toEqual({ digits: '135,300', corrected: false })
    expect(toDigits('SJC')).toBeNull()
    expect(toDigits('BÁN')).toBeNull()
    expect(toDigits('SOS')).toBeNull()
    expect(toDigits('09:41')).toBeNull()
    expect(toDigits('07/12/2026')).toBeNull()
    expect(toDigits('1-2-5')).toBeNull()
    expect(toDigits('(135.300)')).toEqual({ digits: '135.300', corrected: false })
  })
  it('reads separators both ways', () => {
    expect(rawValues('135.300')).toEqual([135300, 135.3])
    expect(rawValues('135,3')).toEqual([135.3])
    expect(rawValues('135.300.000')).toEqual([135300000])
    expect(rawValues('135.300,00')).toEqual([135300])
  })
  it('reads unit lines', () => {
    expect(readUnitHeader(fold('Đơn vị: nghìn đồng/lượng'))).toEqual({ unit: 'luong', scale: 1000 })
    expect(readUnitHeader(fold('ĐVT: 1.000đ/chỉ'))).toEqual({ unit: 'chi', scale: 1000 })
    expect(readUnitHeader(fold('Giá x1000đ'))).toEqual({ scale: 1000 })
    expect(readUnitHeader(fold('ĐVT: 10.000đ/chỉ'))).toEqual({ unit: 'chi', scale: 10000 })
    expect(readUnitHeader(fold('Đơn vị: triệu đồng/lượng'))).toEqual({ unit: 'luong', scale: 1_000_000 })
    expect(readUnitHeader(fold('Giá: VNĐ/lượng'))).toEqual({ unit: 'luong', scale: 1 })
    expect(readUnitHeader(fold('Nhẫn tròn trơn'))).toBeNull()
  })
})

describe('synthetic boards', () => {
  it('1. per lượng in thousands, header and rows on one line each', () => {
    const p = parseBoard(
      lines(`
        GIÁ VÀNG HÔM NAY
        Đơn vị: nghìn đồng/lượng
        Loại vàng   Mua vào   Bán ra
        Vàng miếng SJC   130.800   135.300
        Nhẫn trơn 9999   128.500   132.000
        Vàng 24K   127.900   131.400
        Vàng 18K   94.000   99.500
      `),
    )
    expect(p.unit).toBe('luong')
    expect(p.unitSource).toBe('header')
    expect(p.thousands).toBe(true)
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
    expect(value(p, '24k', 'b')).toBe(127_900_000)
    expect(value(p, '18k', 's')).toBe(99_500_000)
    expect(p.slots.sjc?.s?.confidence).toBeGreaterThan(0.85)
    expect(p.warnings).toEqual([])
    // "9999" and "24K" are labels, not chips.
    expect(p.chips.map((c) => c.digits)).not.toContain('9999')
    expect(p.chips).toHaveLength(8)
  })

  it('2. per chỉ in thousands ("ĐVT: 1.000đ/chỉ"), comma groups', () => {
    const p = parseBoard(
      lines(`
        ĐVT: 1.000đ/chỉ
        Loại | Mua | Bán
        Nhẫn tròn trơn 9999 | 13,050 | 13,350
        Nữ trang 99,99% | 12,880 | 13,280
        Nữ trang 18K | 9,420 | 9,920
      `),
    )
    expect(p.unit).toBe('chi')
    expect(p.scale).toBe(1000)
    expect(value(p, 'nhan9999', 'b')).toBe(13_050_000)
    expect(value(p, 'nhan9999', 's')).toBe(13_350_000)
    expect(value(p, '24k', 's')).toBe(13_280_000)
    expect(value(p, '18k', 'b')).toBe(9_420_000)
  })

  it('3. table read as separate blocks, no boxes (labels, then a buy column, then a sell column)', () => {
    const p = parseBoard(
      lines(`
        BẢNG GIÁ VÀNG
        x1000đ/lượng
        Loại
        Mua vào
        Bán ra
        SJC 1L-10L
        Nhẫn 9999
        Nữ trang 18K
        130.800
        128.500
        94.000
        135.300
        132.000
        99.500
      `),
    )
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
    expect(value(p, '18k', 's')).toBe(99_500_000)
    expect(p.slots.sjc?.b?.confidence).toBeLessThan(0.8)
  })

  it('4. full VND numbers, no unit line', () => {
    const p = parseBoard(
      lines(`
        SJC   130.800.000   135.300.000
        NHẪN 9999   128.500.000   132.000.000
      `),
    )
    expect(p.unit).toBe('luong')
    expect(p.unitSource).toBe('inferred')
    expect(p.scale).toBe(1)
    expect(p.thousands).toBe(false)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
  })

  it('5. millions with a decimal comma', () => {
    const p = parseBoard(
      lines(`
        Đơn vị: triệu đồng/lượng
        Vàng miếng SJC 130,8 135,3
        Nhẫn trơn 9999 128,5 132
      `),
    )
    expect(p.scale).toBe(1_000_000)
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
    // "132" with no decimals reads as 132 million.
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
  })

  it('6. messy LED OCR: O for 0, l for 1, B for 8, a gap after the separator', () => {
    const p = parseBoard(
      lines(`
        GIA VANG
        SJC  l30.8OO  135. 300
        NHAN 9999  12B.5OO  132.OOO
      `),
    )
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
    const fixed = p.chips.find((c) => c.digits === '128.500')!
    expect(fixed.corrected).toBe(true)
    expect(p.slots.nhan9999!.b!.confidence).toBeLessThan(p.slots.sjc!.s!.confidence)
  })

  it('7. boxes: sell column printed left of buy column', () => {
    const p = parseBoard(
      boxed([
        ['Đơn vị: nghìn đồng/lượng', 40, 20],
        ['Loại vàng', 40, 100],
        ['Bán ra', 420, 100],
        ['Mua vào', 720, 100],
        ['Vàng miếng SJC', 40, 180],
        ['135.300', 420, 182],
        ['130.800', 720, 178],
        ['Nhẫn trơn 9999', 40, 260],
        ['132.000', 420, 258],
        ['128.500', 720, 263],
      ]),
    )
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
    expect(p.slots.sjc!.s!.confidence).toBe(1)
    expect(p.chips.every((c) => c.box)).toBe(true)
    expect(p.warnings).toEqual([])
  })

  it('8. ten-thousand units when the header says so ("1.305")', () => {
    const p = parseBoard(
      lines(`
        ĐVT: 10.000đ/chỉ
        Mua vào  Bán ra
        Nhẫn trơn 9999  1.305  1.335
      `),
    )
    expect(p.unit).toBe('chi')
    expect(p.scale).toBe(10_000)
    expect(value(p, 'nhan9999', 'b')).toBe(13_050_000)
    expect(value(p, 'nhan9999', 's')).toBe(13_350_000)
  })

  it('9. per-lượng board with an 18K row priced per chỉ is flagged, not assigned', () => {
    const p = parseBoard(
      lines(`
        Đơn vị: nghìn đồng/lượng
        Mua vào Bán ra
        SJC 130.800 135.300
        Vàng 18K 9.420 9.920
      `),
    )
    expect(p.unit).toBe('luong')
    expect(p.slots['18k']).toBeUndefined()
    expect(p.flagged).toEqual([
      expect.objectContaining({ kind: '18k', side: 'b', flag: 'probably-per-chi' }),
      expect.objectContaining({ kind: '18k', side: 's', flag: 'probably-per-chi' }),
    ])
    const chip = p.chips.find((c) => c.digits === '9.420')!
    expect(chip.value).toBeNull()
    expect(chip.suggestion).toEqual({ value: 9_420_000, unit: 'chi', scale: 1000 })
    expect(p.warnings).toContain('mixed-units')
  })

  it('10. purity codes as labels (999.9, 750, 610) and a size note with "chỉ" in the label', () => {
    const p = parseBoard(
      lines(`
        Giá: nghìn đồng/lượng
        Loại  Mua vào  Bán ra
        Nhẫn 1-2-5 chỉ  128.500  132.000
        Vàng 999.9  127.900  131.400
        Vàng 750  94.000  99.500
        Vàng 610  75.300  80.800
      `),
    )
    expect(p.unit).toBe('luong')
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
    expect(value(p, '24k', 's')).toBe(131_400_000)
    expect(p.slots['24k']!.s!.confidence).toBeLessThan(0.7)
    expect(value(p, '18k', 'b')).toBe(94_000_000)
    // 610 gold is not a tracked kind: its numbers stay as chips only.
    expect(p.chips.some((c) => c.digits === '75.300')).toBe(true)
    expect(Object.keys(p.slots).sort()).toEqual(['18k', '24k', 'nhan9999'])
  })

  it('11. boxes, no column header, labels in their own blocks, slight tilt', () => {
    const p = parseBoard(
      boxed([
        ['SJC', 30, 100],
        ['130.800', 400, 104],
        ['135.300', 700, 108],
        ['NHẪN TRƠN', 30, 170],
        ['128.500', 400, 174],
        ['132.000', 700, 178],
      ]),
    )
    expect(p.unitSource).toBe('inferred')
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
    expect(p.slots.sjc!.b!.confidence).toBeLessThan(0.75)
  })

  it('12. no header and every row reversed: read as sell-then-buy', () => {
    const p = parseBoard(
      lines(`
        SJC 135.300 130.800
        Nhẫn trơn 9999 132.000 128.500
      `),
    )
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(p.warnings).toContain('columns-swapped')
  })

  it('13. header present but a row has buy above sell: kept, warned, confidence halved', () => {
    const p = parseBoard(
      lines(`
        Mua vào Bán ra
        SJC 135.300 130.800
        Nhẫn trơn 9999 128.500 132.000
      `),
    )
    expect(value(p, 'sjc', 'b')).toBe(135_300_000)
    expect(p.warnings).toContain('b>s:sjc')
    expect(p.slots.sjc!.b!.confidence).toBeLessThan(0.5)
  })

  it('14. noise: dates, times, phone numbers, change column, number split by a space', () => {
    const p = parseBoard(
      lines(`
        CÔNG TY VÀNG BẠC ĐÁ QUÝ - Hotline 1800 5454
        Cập nhật 09:41 07/12/2026
        Đơn vị: nghìn đồng/lượng
        Mua vào  Bán ra  +/-
        Vàng miếng SJC  130 800  135.300  +200
        Nhẫn trơn 9999  128.500  132.000  -150
      `),
    )
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 's')).toBe(132_000_000)
    expect(p.chips.find((c) => c.digits === '200')?.flag).toBe('out-of-range')
    expect(p.chips.some((c) => c.digits === '130.800' && c.text === '130 800')).toBe(true)
  })

  it('15. duplicate SJC rows (different bar sizes): the first row wins', () => {
    const p = parseBoard(
      lines(`
        Đơn vị: nghìn đồng/lượng
        Mua vào  Bán ra
        SJC 1L, 10L, 1KG  130.800  135.300
        SJC 5 chỉ  130.800  135.320
      `),
    )
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(p.warnings).toContain('duplicate-row:sjc')
    expect(p.unit).toBe('luong')
  })

  it('17. a "GIÁ VÀNG SJC" title is not a row label (column mode stays aligned)', () => {
    const p = parseBoard(
      lines(`
        GIÁ VÀNG SJC
        Đơn vị: nghìn đồng/lượng
        Vàng miếng SJC
        Nhẫn trơn 9999
        130.800  135.300
        128.500  132.000
      `),
    )
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
    expect(value(p, 'nhan9999', 'b')).toBe(128_500_000)
    expect(p.warnings).not.toContain('columns-unaligned')
  })

  it('18. boxes, Mua / Bán header, names printed right of the prices: filled by row as before table mode', () => {
    const p = parseBoard(
      boxed([
        ['Đơn vị: nghìn đồng/lượng', 40, 20],
        ['Mua vào', 40, 100],
        ['Bán ra', 240, 100],
        ['130.800', 40, 180],
        ['135.300', 240, 180],
        ['Vàng miếng SJC', 480, 180],
      ]),
    )
    expect(value(p, 'sjc', 'b')).toBe(130_800_000)
    expect(value(p, 'sjc', 's')).toBe(135_300_000)
  })

  it('16. nothing readable', () => {
    const p = parseBoard(lines('KHÔNG CÓ GIÁ'))
    expect(p.chips).toEqual([])
    expect(p.slots).toEqual({})
    expect(p.confidence).toBe(0)
    expect(p.unitSource).toBe('default')
    expect(p.warnings).toContain('no-numbers')
  })
})

describe('measureSlant', () => {
  /** A line of `n` words 60 px apart whose centres drop `slope` px per px. */
  const slanted = (y: number, slope: number, n = 4): OcrLine => ({
    text: Array.from({ length: n }, (_, i) => `w${i}`).join(' '),
    words: Array.from({ length: n }, (_, i) => ({
      text: `w${i}`,
      box: { x: 100 + 60 * i, y: y + slope * 60 * i, w: 50, h: 20 },
    })),
  })
  const deg = (rad: number) => (rad * 180) / Math.PI

  it('is 0 without words, with one-word lines, or on a straight board', () => {
    expect(measureSlant(lines('Vàng SJC 134.000 138.000'))).toBe(0)
    expect(measureSlant([{ text: 'SJC', words: [{ text: 'SJC', box: { x: 0, y: 0, w: 40, h: 20 } }] }])).toBe(0)
    expect(measureSlant([slanted(0, 0), slanted(50, 0.005)])).toBe(0)
  })

  it('reads the slope of the word centres, and one odd line does not pull it', () => {
    const tan4 = Math.tan((4 * Math.PI) / 180)
    expect(deg(measureSlant([slanted(0, tan4), slanted(80, tan4), slanted(160, -0.2, 2)]))).toBeCloseTo(4, 5)
    expect(deg(measureSlant([slanted(0, -tan4), slanted(80, -tan4)]))).toBeCloseTo(-4, 5)
  })

  it('gives up past 15 degrees (a sideways photo is not a slant)', () => {
    expect(measureSlant([slanted(0, Math.tan((30 * Math.PI) / 180))])).toBe(0)
  })
})

describe('two prices OCR read as one word ("129.000135.000")', () => {
  it('splits a word made of two grouped numbers with the same separator and the same number of groups', () => {
    expect(splitGluedNumbers('129.000135.000')).toEqual(['129.000', '135.000'])
    expect(splitGluedNumbers('13.300.00013.700.000')).toEqual(['13.300.000', '13.700.000'])
    expect(splitGluedNumbers('134,000,000138,000,000')).toEqual(['134,000,000', '138,000,000'])
  })

  it('leaves everything else alone', () => {
    for (const word of [
      '129.000',
      '135.300',
      '13.3000',
      '129.000135,000',
      '1.000.000135.000',
      '129000135000',
      'SJC',
      '9999',
    ])
      expect(splitGluedNumbers(word)).toEqual([word])
  })

  it('reads both prices of a glued row, in their own columns', () => {
    const p = parseBoard(
      boxed([
        ['(Đơn vị: ngàn đồng/lượng)', 300, 0],
        ['Loại vàng', 300, 100],
        ['Giá mua Giá bán', 760, 100],
        ['SJC', 300, 200],
        ['121.000125.000', 760, 200],
      ]),
    )
    expect(p.unit).toBe('luong')
    expect(value(p, 'sjc', 'b')).toBe(121_000_000)
    expect(value(p, 'sjc', 's')).toBe(125_000_000)
  })
})

describe('a title or "updated" line beside a price row', () => {
  it('drops only that line: the gold label on the same row still counts', () => {
    // A sidebar "Cập nhật ngày" at the height of the SJC row, as some shop pages print it.
    const p = parseBoard(
      boxed([
        ['LOẠI VÀNG', 300, 0],
        ['GIÁ MUA', 900, 0],
        ['GIÁ BÁN', 1150, 0],
        ['Vàng 24K', 300, 60],
        ['11.100.000', 900, 60],
        ['11.400.000', 1150, 60],
        ['Cập nhật ngày', 20, 120],
        ['Vàng Miếng SJC (Loại 10 chỉ)', 300, 122],
        ['12.100.000', 900, 124],
        ['12.500.000', 1150, 124],
      ]),
    )
    expect(value(p, 'sjc', 'b')).toBe(12_100_000)
    expect(value(p, 'sjc', 's')).toBe(12_500_000)
    expect(value(p, '24k', 'b')).toBe(11_100_000)
  })

  it('still never takes a title line as a label', () => {
    const p = parseBoard(lines('Giá vàng SJC hôm nay\nMua vào Bán ra\nNhẫn 9999 11.900.000 12.200.000'))
    expect(p.slots.sjc).toBeUndefined()
    expect(value(p, 'nhan9999', 'b')).toBe(11_900_000)
  })
})

describe('a trend arrow OCR read as a letter after a price ("14.270A")', () => {
  it('drops one A or V right after a fully grouped number', () => {
    expect(toDigits('14.270A')?.digits).toBe('14.270')
    expect(toDigits('13,700,000V')?.digits).toBe('13,700,000')
  })

  it('touches nothing else', () => {
    expect(toDigits('13.770')?.digits).toBe('13.770')
    expect(toDigits('SJC')).toBeNull()
    expect(toDigits('750A')).toBeNull()
    expect(toDigits('14270A')).toBeNull()
    expect(toDigits('14.27A')).toBeNull()
  })
})
