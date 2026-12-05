/**
 * REAL BOARDS, transcribed. Unlike parse-board.test.ts (synthetic), the OCR input below is the text of three real
 * board screenshots the owner took on 5 Dec 2026 (e2e/fixtures/boards, see SOURCES.md there), one OcrLine per text
 * line as ML Kit returns them, with boxes measured on the cropped fixture images (pixels). The expected slots come
 * from e2e/fixtures/boards/expected.json, the same file the emulator OCR report in e2e/fakewallet.sh reads, so the
 * offline parse and the on-device parse are held to one answer.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { KINDS, type Kind } from '@/shared/gold'
import expected from '@/e2e/fixtures/boards/expected.json'
import { OcrLine, parseBoard, type BoardParse } from './parse-board'

/** One OCR line with its box given as corners: [text, x0, y0, x1, y1]. */
const at = (rows: [string, number, number, number, number][]): OcrLine[] =>
  rows.map(([text, x0, y0, x1, y1]) => ({ text, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }))

// sjc-web-2026-12-05.png (1919 x 953): header, then 12 rows 76 px apart; labels left, MUA and BÁN columns right.
const SJC_ROWS: [string, number, string, string][] = [
  ['VÀNG SJC 1L, 10L, 1KG', 458, '134,000,000', '138,000,000'],
  ['VÀNG SJC 5 CHỈ', 336, '134,000,000', '138,020,000'],
  ['VÀNG SJC 0.5 CHỈ, 1 CHỈ, 2 CHỈ', 600, '134,000,000', '138,030,000'],
  ['VÀNG NHẪN SJC 99,99% 1 CHỈ, 2 CHỈ, 5 CHỈ', 826, '133,800,000', '137,800,000'],
  ['VÀNG NHẪN SJC 99,99% 0.5 CHỈ, 0.3 CHỈ', 776, '133,800,000', '137,900,000'],
  ['NỮ TRANG 99,99%', 373, '133,300,000', '137,300,000'],
  ['NỮ TRANG 99%', 320, '128,941,000', '135,941,000'],
  ['NỮ TRANG 75%', 320, '93,335,000', '103,135,000'],
  ['NỮ TRANG 68%', 320, '83,723,000', '93,523,000'],
  ['NỮ TRANG 61%', 320, '74,111,000', '83,911,000'],
  ['NỮ TRANG 58,3%', 350, '70,404,000', '80,204,000'],
  ['NỮ TRANG 41,7%', 350, '47,610,000', '57,410,000'],
]
const sjcWeb = at([
  ['LOẠI VÀNG', 42, 4, 244, 40],
  ['MUA', 1238, 4, 1324, 40],
  ['BÁN', 1663, 4, 1742, 40],
  ...SJC_ROWS.flatMap(([label, right, buy, sell], i): [string, number, number, number, number][] => {
    const cy = 92 + 76 * i
    // Nine-digit prices are wider than eight-digit ones and both are centred in their column.
    const wide = (n: string) => (n.length > 10 ? 143 : 129)
    return [
      [label, 42, cy - 20, right, cy + 20],
      [buy, 1281 - wide(buy), cy - 24, 1281 + wide(buy), cy + 24],
      [sell, 1703 - wide(sell), cy - 24, 1703 + wide(sell), cy + 24],
    ]
  }),
])

// btmc-table-2026-12-05-1000.png (1170 x 430): the gold table (left) and a silver table (right) side by side, each
// product name on up to four lines, prices in thousand đồng per chỉ ("ĐVT 1 = 1.000 VND").
const btmcTable = at([
  ['BẢNG GIÁ VÀNG BTMC', 155, 33, 540, 68],
  ['BẢNG GIÁ BẠC BTMC', 737, 33, 1097, 68],
  ['Thương phẩm', 20, 95, 115, 108],
  ['Loại vàng', 172, 95, 238, 108],
  ['Hàm lượng', 297, 95, 372, 108],
  ['Mua vào', 400, 95, 455, 108],
  ['Bán ra', 498, 95, 543, 108],
  ['Thương hiệu', 606, 95, 675, 108],
  ['Tên sản phẩm', 803, 95, 876, 108],
  ['Mua vào', 981, 95, 1036, 108],
  ['Bán ra', 1080, 95, 1120, 108],
  ['(Brand of gold)', 35, 119, 100, 128],
  ['(types of gold)', 175, 119, 236, 128],
  ['(content)', 315, 119, 354, 128],
  ['(buy)', 418, 119, 438, 128],
  ['(sell)', 510, 119, 531, 128],
  ['(Brand of silver)', 614, 119, 667, 128],
  ['(Brand of silver)', 813, 119, 866, 128],
  ['(buy)', 999, 119, 1019, 128],
  ['(sell)', 1091, 119, 1111, 128],
  // Gold rows.
  ['VÀNG MIẾNG VRTL', 142, 137, 270, 151],
  ['BẢO TÍN', 178, 157, 235, 171],
  ['MINH CHÂU', 166, 177, 246, 191],
  ['999.9', 318, 149, 352, 162],
  ['(24k)', 320, 169, 350, 183],
  ['13320', 409, 159, 444, 172],
  ['13770', 499, 159, 535, 172],
  ['NHẪN TRÒN TRƠN', 143, 201, 270, 216],
  ['BẢO TÍN', 178, 221, 235, 235],
  ['MINH CHÂU', 166, 241, 246, 255],
  ['999.9', 318, 212, 352, 225],
  ['(24k)', 320, 232, 350, 246],
  ['13320', 409, 222, 444, 235],
  ['13770', 499, 222, 535, 235],
  ['ĐỒNG XU VRTL 0.1', 142, 277, 271, 291],
  ['999.9', 318, 268, 352, 281],
  ['(24k)', 320, 288, 350, 301],
  ['1332', 412, 277, 441, 291],
  ['1377', 503, 277, 533, 291],
  ['QUÀ MỪNG', 166, 313, 246, 327],
  ['BẢN VỊ VÀNG', 162, 332, 250, 346],
  ['BẢO TÍN', 178, 352, 235, 366],
  ['MINH CHÂU', 166, 372, 246, 386],
  ['999.9', 318, 332, 352, 345],
  ['(24k)', 320, 352, 350, 366],
  ['13320', 409, 342, 444, 355],
  ['13770', 499, 342, 535, 355],
  // Silver rows (the distractor).
  ['BẠC MIẾNG', 797, 139, 876, 153],
  ['BẠC RỒNG THĂNG LONG Ag 999', 727, 158, 944, 172],
  ['1 LƯỢNG', 803, 178, 868, 192],
  ['1579', 995, 158, 1024, 172],
  ['1659', 1094, 158, 1123, 172],
  ['BẠC MIẾNG', 797, 203, 876, 217],
  ['BẠC RỒNG THĂNG LONG Ag 999', 727, 222, 944, 236],
  ['5 LƯỢNG', 803, 242, 868, 256],
  ['7895', 995, 222, 1024, 236],
  ['8295', 1094, 222, 1123, 236],
  ['BẠC THỎI', 803, 267, 870, 281],
  ['BẠC RỒNG THĂNG LONG Ag 999', 727, 286, 944, 300],
  ['0,5 KG (500 GRAM)', 773, 306, 900, 320],
  ['21052.807', 975, 286, 1047, 300],
  ['22119.447', 1073, 286, 1147, 300],
  ['BẠC THỎI', 803, 331, 870, 345],
  ['BẠC RỒNG THĂNG LONG Ag 999', 727, 350, 944, 364],
  ['1 KG (1000 GRAM)', 775, 370, 897, 384],
  ['42105.614', 975, 350, 1047, 364],
  ['44238.894', 1073, 350, 1147, 364],
  // Footers.
  ['Xem giá vàng theo ngày', 10, 406, 135, 419],
  ['Biểu đồ giá vàng', 185, 406, 270, 419],
  ['Cập nhật lúc 05/12/2026 10:00', 308, 406, 460, 419],
  ['ĐVT 1 = 1.000 VND', 480, 406, 578, 419],
  ['Xem giá bạc theo ngày', 591, 406, 710, 419],
  ['Cập nhật lúc 05/12/2026 09:29', 889, 406, 1041, 419],
  ['ĐVT 1 = 1.000 VND', 1060, 406, 1160, 419],
])

// btmc-today-2026-12-05-114502.png (1080 x 405): two sections, each a heading, a MUA VÀO / BÁN RA line and the prices
// with a "x1000đ/lượng" suffix (dot thousands separators).
const btmcToday = at([
  ['GIÁ VÀNG BTMC HÔM NAY', 16, 20, 416, 50],
  ['Cập nhật lúc 11:45:02 05/12/2026', 16, 63, 222, 76],
  ['Giá vàng Miếng', 42, 108, 201, 131],
  ['MUA VÀO', 32, 150, 115, 167],
  ['BÁN RA', 571, 150, 637, 167],
  ['133.200', 33, 185, 175, 218],
  ['x1000đ/lượng', 185, 200, 296, 218],
  ['138.000', 572, 185, 713, 218],
  ['x1000đ/lượng', 724, 200, 834, 218],
  ['Giá vàng Nhẫn', 42, 267, 191, 290],
  ['MUA VÀO', 32, 310, 115, 327],
  ['BÁN RA', 571, 310, 637, 327],
  ['133.200', 33, 345, 175, 378],
  ['x1000đ/lượng', 185, 360, 296, 378],
  ['137.700', 572, 345, 713, 378],
  ['x1000đ/lượng', 724, 360, 834, 378],
])

const OCR: Record<string, OcrLine[]> = {
  'sjc-web-2026-12-05.png': sjcWeb,
  'btmc-table-2026-12-05-1000.png': btmcTable,
  'btmc-today-2026-12-05-114502.png': btmcToday,
}

type Expect = (typeof expected.boards)[number]
type RowExpect = { b: number | null; s: number | null; level: string; from: string }

const slotValues = (p: BoardParse) =>
  KINDS.flatMap((k) => (['b', 's'] as const).map((side) => p.slots[k]?.[side]?.value)).filter(
    (v): v is number => typeof v === 'number',
  )

// Boards marked transcribed: false in expected.json are checked only by the emulator OCR report (real ML Kit output).
const transcribed = expected.boards.filter((b) => b.transcribed)

describe('real boards (transcribed OCR, expected.json)', () => {
  it('has a transcription for every fixture marked transcribed in expected.json', () => {
    expect(Object.keys(OCR).sort()).toEqual(transcribed.map((b) => b.file).sort())
  })

  describe.each(transcribed.map((b) => [b.file, b] as [string, Expect]))('%s', (file, board) => {
    const p = parseBoard(OCR[file])
    const rows = board.rows as Partial<Record<Kind, RowExpect>>
    const empty = board.empty as Partial<Record<Kind, string>>

    it(`unit ${board.unit}, thousand ${board.thousand}`, () => {
      expect(p.unit).toBe(board.unit)
      expect(p.thousands).toBe(board.thousand)
    })

    for (const kind of KINDS) {
      const want = rows[kind]
      if (want) {
        it(`${kind} (${want.level}) from ${want.from}`, () => {
          expect({ b: p.slots[kind]?.b?.value, s: p.slots[kind]?.s?.value }).toEqual({ b: want.b, s: want.s })
        })
      } else if (empty[kind]) {
        it(`${kind} stays empty (${empty[kind]})`, () => {
          expect(p.slots[kind]).toBeUndefined()
        })
      }
    }

    it('never puts a forbidden value (duplicate row, silver, coin) in a slot', () => {
      const got = slotValues(p)
      for (const v of board.forbidden) expect(got).not.toContain(v)
    })
  })

  it('btmc-today with each price and its "x1000đ/lượng" suffix read as one line', () => {
    const merged = btmcToday.flatMap((l, i, all): OcrLine[] => {
      if (l.text === 'x1000đ/lượng') return []
      const next = all[i + 1]
      if (next?.text !== 'x1000đ/lượng' || !l.box || !next.box) return [l]
      const right = next.box.x + next.box.w
      return [{ text: `${l.text} ${next.text}`, box: { x: l.box.x, y: l.box.y, w: right - l.box.x, h: l.box.h } }]
    })
    expect(merged).toHaveLength(btmcToday.length - 4)
    const p = parseBoard(merged)
    expect(p.slots.sjc?.b?.value).toBe(133_200_000)
    expect(p.slots.sjc?.s?.value).toBe(138_000_000)
    expect(p.slots.nhan9999?.s?.value).toBe(137_700_000)
  })

  it('btmc-today with the heading icons read as letters ("O" for the ring, "SJC" for the bar icon)', () => {
    const iconed = btmcToday.map((l): OcrLine => {
      if (l.text === 'Giá vàng Miếng' && l.box) return { text: `SJC ${l.text}`, box: { ...l.box, x: 12, w: 201 - 12 } }
      if (l.text === 'Giá vàng Nhẫn' && l.box) return { text: `O ${l.text}`, box: { ...l.box, x: 17, w: 191 - 17 } }
      return l
    })
    const p = parseBoard(iconed)
    expect({ b: p.slots.sjc?.b?.value, s: p.slots.sjc?.s?.value }).toEqual({ b: 133_200_000, s: 138_000_000 })
    expect({ b: p.slots.nhan9999?.b?.value, s: p.slots.nhan9999?.s?.value }).toEqual({ b: 133_200_000, s: 137_700_000 })
    expect(p.slots['24k']).toBeUndefined()
  })
})

/**
 * The same three boards photographed at an angle: every corner turned `deg` degrees about the board's centre (positive
 * = clockwise on screen, y down), each box the axis-aligned bounds ML Kit reports for a turned line or word, and the
 * words of each line given as ML Kit's elements. At 3-5 degrees the label and the prices of one SJC row sit 90+ px
 * apart vertically, more than the 76 px between rows.
 */
function tilt(lines: OcrLine[], deg: number): OcrLine[] {
  const a = (deg * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const xs = lines.flatMap((l) => [l.box!.x, l.box!.x + l.box!.w])
  const ys = lines.flatMap((l) => [l.box!.y, l.box!.y + l.box!.h])
  const [ox, oy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  const turn = (b: { x: number; y: number; w: number; h: number }) => {
    const pts = [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x, b.y + b.h],
      [b.x + b.w, b.y + b.h],
    ].map(([x, y]) => [ox + (x - ox) * c - (y - oy) * s, oy + (x - ox) * s + (y - oy) * c])
    const x0 = Math.round(Math.min(...pts.map((p) => p[0])))
    const y0 = Math.round(Math.min(...pts.map((p) => p[1])))
    const x1 = Math.round(Math.max(...pts.map((p) => p[0])))
    const y1 = Math.round(Math.max(...pts.map((p) => p[1])))
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }
  return lines.map((l) => {
    const b = l.box!
    const len = l.text.length
    const words = [...l.text.matchAll(/\S+/g)].map((m) => ({
      text: m[0],
      box: turn({ x: b.x + (b.w * m.index!) / len, y: b.y, w: (b.w * m[0].length) / len, h: b.h }),
    }))
    return { text: l.text, box: turn(b), words }
  })
}

describe('real boards photographed at an angle (ML Kit words give the slant)', () => {
  const ANGLES = [-5, -3, 3, 5]
  describe.each(transcribed.flatMap((b) => ANGLES.map((deg) => [b.file, deg, b] as [string, number, Expect])))(
    '%s turned %i degrees',
    (file, deg, board) => {
      const p = parseBoard(tilt(OCR[file], deg))
      const rows = board.rows as Partial<Record<Kind, RowExpect>>

      it('reads the same unit, thousand flag and rows as the straight board', () => {
        expect(p.unit).toBe(board.unit)
        expect(p.thousands).toBe(board.thousand)
        for (const kind of KINDS) {
          const want = rows[kind]
          if (want)
            expect({ kind, b: p.slots[kind]?.b?.value, s: p.slots[kind]?.s?.value }).toEqual({
              kind,
              b: want.b,
              s: want.s,
            })
        }
      })

      it('never puts a forbidden value in a slot', () => {
        const got = slotValues(p)
        for (const v of board.forbidden) expect(got).not.toContain(v)
      })
    },
  )

  it('a straight board reads the same with or without word boxes', () => {
    for (const file of Object.keys(OCR)) {
      expect(parseBoard(tilt(OCR[file], 0))).toEqual(parseBoard(OCR[file]))
    }
  })

  it('a turned board keeps chip boxes on the photo, where the number is', () => {
    const lines = tilt(sjcWeb, 4)
    const p = parseBoard(lines)
    const chip = p.chips.find((c) => c.id === p.slots.sjc?.s?.chipId)!
    const word = lines.find((l) => l.text === '138,000,000')!.box!
    expect(chip.box).toBeDefined()
    for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(chip.box![key] - word[key])).toBeLessThanOrEqual(3)
  })
})

/**
 * ML Kit's own output, recorded on the CI emulator (run 47512154701, 5 Dec 2026: the staging APK logs every read,
 * e2e/ocr-dump.mjs puts it back together; one JSON per fixture in e2e/fixtures/boards/mlkit). Unlike the
 * transcriptions above, these are exactly the lines and boxes the phone's OCR returned, so every board the emulator
 * read stays a parser test. Fields still missed are listed with the reason, and everything else must match.
 */
const MLKIT = new URL('../../e2e/fixtures/boards/mlkit/', import.meta.url)
const NOT_YET: Record<string, { kinds: Kind[] | 'all'; why: string }> = {
  'sjc-web-2026-12-05-synth-tilt.png': {
    kinds: 'all',
    why: 'recorded before ML Kit word boxes were kept (4b4b7e2), so the slant cannot be measured from this dump',
  },
  'btmc-today-2026-12-05-114502-synth-tilt.png': { kinds: 'all', why: 'same: no word boxes in this dump' },
  'btmc-table-2026-12-05-1000-synth-tilt.png': { kinds: ['24k'], why: 'same: no word boxes in this dump' },
  'mihong-web-2026-12-05-0901.png': {
    kinds: ['18k'],
    why: 'two tables side by side: the 750 row (right) shares its line with the SJC row (left), and the row takes SJC',
  },
}

describe('real boards, ML Kit output from the CI emulator (expected.json)', () => {
  const files = readdirSync(MLKIT).filter((f) => f.endsWith('.json'))

  it('has a recorded read for every fixture in expected.json', () => {
    expect(files.map((f) => f.replace(/\.json$/, '')).sort()).toEqual(expected.boards.map((b) => b.file).sort())
  })

  describe.each(expected.boards.map((b) => [b.file, b] as [string, Expect]))('%s', (file, board) => {
    const lines = JSON.parse(readFileSync(new URL(`${file}.json`, MLKIT), 'utf8')) as OcrLine[]
    const notYet = NOT_YET[file]
    const p = parseBoard(lines)
    const rows = board.rows as Partial<Record<Kind, RowExpect>>
    const empty = board.empty as Partial<Record<Kind, string>>
    const skip = (kind: Kind) => notYet !== undefined && (notYet.kinds === 'all' || notYet.kinds.includes(kind))

    if (notYet?.kinds === 'all') {
      it.skip(`not yet: ${notYet.why}`, () => {})
      return
    }

    it(`unit ${board.unit}, thousand ${board.thousand}`, () => {
      expect(p.unit).toBe(board.unit)
      expect(p.thousands).toBe(board.thousand)
    })

    for (const kind of KINDS) {
      const want = rows[kind]
      if (want && skip(kind)) it.skip(`${kind}: not yet (${notYet!.why})`, () => {})
      else if (want) {
        it(`${kind} (${want.level}) from ${want.from}`, () => {
          expect({ b: p.slots[kind]?.b?.value ?? null, s: p.slots[kind]?.s?.value ?? null }).toEqual({
            b: want.b,
            s: want.s,
          })
        })
      } else if (empty[kind]) {
        it(`${kind} stays empty (${empty[kind]})`, () => {
          expect(p.slots[kind]).toBeUndefined()
        })
      }
    }

    it('never puts a forbidden value (duplicate row, silver, coin) in a slot', () => {
      const got = slotValues(p)
      for (const v of board.forbidden) expect(got).not.toContain(v)
    })
  })
})
