/**
 * Turns OCR output of a Vietnamese gold price board into tappable number chips and a best-guess
 * assignment of those numbers to rows (kind × side). The assignment is only a pre-fill for the
 * Confirm screen: every slot carries a confidence and the person confirms every number.
 *
 * Input: text pieces (blocks or lines) with an optional bounding box. With boxes on every piece we
 * rebuild visual rows from geometry; without them we trust the reading order.
 */
import { Kind, RANGE_VND, Unit } from '@/shared/gold'

export interface OcrBox {
  x: number
  y: number
  w: number
  h: number
}

export interface OcrWord {
  text: string
  box?: OcrBox
}

export interface OcrLine {
  text: string
  box?: OcrBox
  /** The line's words (ML Kit elements). Used only to measure how far the photo is turned. */
  words?: OcrWord[]
}

export type Side = 'b' | 's'
/** Multiplier from the number on the board to full VND. */
export type Scale = 1 | 1_000 | 10_000 | 1_000_000
export type ChipFlag = 'probably-per-chi' | 'probably-per-luong' | 'out-of-range'
export type ParseSource = 'header' | 'inferred' | 'default'

/** One way to read a chip that lands inside RANGE_VND for `unit`. `value` is full VND. */
export interface Reading {
  value: number
  unit: Unit
  scale: Scale
}

export interface Chip {
  id: number
  /** Text as OCR returned it. */
  text: string
  /** After digit fixes (O->0, l/I->1, S->5, B->8), e.g. "135.300". */
  digits: string
  /** True when a letter was turned into a digit. */
  corrected: boolean
  box?: OcrBox
  /** Index of the visual row the chip sits in. */
  row: number
  /** Every reading that passes RANGE_VND for some unit. */
  readings: Reading[]
  /** Full VND for the board's unit, or null when the chip does not fit it. */
  value: number | null
  flag: ChipFlag | null
  /** For a per-chỉ / per-lượng flag: the reading in the other unit. */
  suggestion?: Reading
}

export interface SlotGuess {
  chipId: number
  value: number
  /** 0..1, how sure the pre-fill is. */
  confidence: number
}

export type Slots = Partial<Record<Kind, Partial<Record<Side, SlotGuess>>>>

export interface FlaggedSlot {
  kind: Kind
  side: Side
  chipId: number
  flag: ChipFlag
}

export interface BoardParse {
  chips: Chip[]
  unit: Unit
  unitSource: ParseSource
  scale: Scale
  scaleSource: ParseSource
  /** The board quotes in thousand VND. */
  thousands: boolean
  slots: Slots
  /** Rows whose number did not fit the board unit (e.g. an 18K row priced per chỉ on a per-lượng board). */
  flagged: FlaggedSlot[]
  warnings: string[]
  /** Mean slot confidence, 0 when nothing was assigned. */
  confidence: number
}

// Text helpers

const VI_FROM = 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ'
const VI_TO = 'a'.repeat(17) + 'e'.repeat(11) + 'i'.repeat(5) + 'o'.repeat(17) + 'u'.repeat(11) + 'y'.repeat(5) + 'd'
const VI_MAP = new Map([...VI_FROM].map((ch, i) => [ch, VI_TO[i]]))

/** Lower case, Vietnamese diacritics removed, đ -> d. Works without Intl. */
export function fold(text: string): string {
  let s = text.toLowerCase()
  try {
    s = s.normalize('NFC')
  } catch {
    // Some engines lack normalize; the map below still covers precomposed letters.
  }
  return [...s]
    .map((ch) => VI_MAP.get(ch) ?? ch)
    .join('')
    .replace(/[̀-ͯ]/g, '')
}

const CONFUSABLE: Record<string, string> = { O: '0', o: '0', l: '1', I: '1', '|': '1', S: '5', B: '8' }

/** Strips wrapping punctuation such as "(135.300)," or "+200". */
function trimToken(token: string): string {
  return token.replace(/^[^0-9A-Za-zÀ-ỹ|]+/, '').replace(/[^0-9A-Za-zÀ-ỹ|]+$/, '')
}

/**
 * A price-looking token after LED digit fixes, or null. Letters are mapped only when the token is
 * otherwise made of digits and separators, so words like "SJC" or "BÁN" are never touched.
 */
export function toDigits(token: string): { digits: string; corrected: boolean } | null {
  const t = trimToken(token)
    .replace(/(?:đ|₫|vnđ|vnd)$/i, '')
    // A trend arrow (▲ ▼) read as a letter stuck to a fully grouped price: "14.270A" (Bảo Tín Mạnh Hải's page).
    .replace(/^(\d{1,3}(?:[.,]\d{3})+)[AV]$/i, '$1')
  if (!t || /[:/\-%]/.test(t)) return null
  if (!/^[0-9OolI|SB.,]+$/.test(t)) return null
  const real = (t.match(/\d/g) ?? []).length
  const letters = (t.match(/[OolI|SB]/g) ?? []).length
  if (real < 1) return null
  const digits = [...t].map((ch) => CONFUSABLE[ch] ?? ch).join('')
  if (!/^\d[\d.,]*\d$/.test(digits)) return null
  const total = (digits.match(/\d/g) ?? []).length
  if (total < 3) return null
  const grouped = /^\d{1,3}([.,]\d{3})+$/.test(digits)
  if (letters > 0 && !grouped && real < letters + 2) return null
  return { digits, corrected: letters > 0 }
}

/** Raw numbers a digit string can mean: "135.300" -> 135300 or 135.3; "135,3" -> 135.3. */
export function rawValues(digits: string): number[] {
  if (/^\d+$/.test(digits)) return [Number(digits)]
  if (/^\d{1,3}([.,]\d{3})+$/.test(digits)) {
    const out = [Number(digits.replace(/[.,]/g, ''))]
    if ((digits.match(/[.,]/g) ?? []).length === 1) out.push(Number(digits.replace(',', '.')))
    return out
  }
  // "135.300,00" or "135,300.00": drop zero cents.
  const cents = digits.match(/^(\d{1,3}(?:([.,])\d{3})+)[.,]0{1,2}$/)
  if (cents) return [Number(cents[1].replace(/[.,]/g, ''))]
  if (/^\d+[.,]\d+$/.test(digits)) return [Number(digits.replace(',', '.'))]
  return []
}

const ALL_SCALES: Scale[] = [1, 1_000, 1_000_000]

export function readingsFor(digits: string, extraScales: Scale[] = []): Reading[] {
  const out: Reading[] = []
  const scales = [...ALL_SCALES, ...extraScales.filter((s) => !ALL_SCALES.includes(s))]
  for (const raw of rawValues(digits)) {
    for (const scale of scales) {
      const value = Math.round(raw * scale)
      if (Math.abs(value - raw * scale) > 0.5 || value % 1000 !== 0) continue
      for (const unit of ['luong', 'chi'] as Unit[]) {
        if (value >= RANGE_VND[unit].min && value <= RANGE_VND[unit].max) out.push({ value, unit, scale })
      }
    }
  }
  return out
}

// Labels

type KindOrOther = Kind | 'other'

interface KindMatch {
  kind: KindOrOther
  strength: number
}

const PURITY_TOKEN = /^(9999|999[.,]9|99[.,]99%?|9[.,]999|\d{1,2}k|610|750|585|416|680)$/i

/** Which gold kind a row label names, from folded text. */
export function detectKind(folded: string): KindMatch | null {
  // Keep commas: "99,99" is a purity code.
  const f = ` ${folded.replace(/[();|]|,(?!\d)/g, ' ')} `
  const has = (re: RegExp) => re.test(f)
  // "75%" is how SJC's own site writes 18K jewellery ("NỮ TRANG 75%").
  const is18 = has(/[\s]18\s?k[\s]|\s750\s|\s75\s?%\s|7[.,]?5 tuoi|\svang 18\s/)
  const isOther = has(/\s(14\s?k|10\s?k|9\s?k|610|585|416|680)\s|\sbac\s|vang trang|platin|\svrtl\s|rong thang long/)
  const is9999 = has(/\s(9999|999[.,]9|99[.,]99%?|9[.,]999)\s/)
  if (has(/\snhan\s/)) {
    if (is18) return { kind: '18k', strength: 0.9 }
    if (isOther) return { kind: 'other', strength: 1 }
    return { kind: 'nhan9999', strength: is9999 || has(/\stron\s/) ? 1 : 0.8 }
  }
  if (is18) return { kind: '18k', strength: 1 }
  if (has(/\ssjc\s/)) return { kind: 'sjc', strength: 1 }
  if (isOther) return { kind: 'other', strength: 1 }
  if (has(/\s24\s?k\s|\svang 24\s/)) return { kind: '24k', strength: 1 }
  if (has(/\snu trang\s/) && is9999) return { kind: '24k', strength: 0.9 }
  if (has(/\smieng\s/)) return { kind: 'sjc', strength: 0.7 }
  if (is9999) return { kind: '24k', strength: 0.6 }
  return null
}

/**
 * Rows like a title or the company line: never a price row label. "Giá vàng" stays a title ("GIÁ VÀNG SJC") except
 * as a section heading "Giá vàng Miếng" / "Giá vàng Nhẫn" (BTMC heads each price block that way).
 */
const NOT_A_LABEL =
  /\b(gia vang(?! (mieng|nhan)\b)|bang gia|hom nay|cap nhat|ty gia|cong ty|website|hotline|dien thoai|dia chi|chi nhanh)\b/

// Headers

interface UnitHeader {
  unit?: Unit
  scale?: Scale
}

const HEADER_HINT =
  /(don vi|dvt|d\.v\.t|x\s?1[.,]?000|(^|\s)(nghin|ngan|trieu|chuc nghin)\s+dong|(dong|vnd|d|k|tr)\s?\/\s?(luong|chi|cay)|\/\s?(luong|chi|cay)\b)/

export function readUnitHeader(folded: string): UnitHeader | null {
  if (!HEADER_HINT.test(folded)) return null
  const out: UnitHeader = {}
  const slash = folded.match(/\/\s?(luong|chi|cay)\b/)
  const word = slash?.[1] ?? folded.match(/\b(luong|cay|chi)\b/)?.[1]
  if (word) out.unit = word === 'chi' ? 'chi' : 'luong'
  if (/(^|[^\d])10[.,]?000([^\d]|$)|chuc nghin/.test(folded)) out.scale = 10_000
  else if (/(^|[^\d])1[.,]?000([^\d]|$)|nghin|ngan|(^|\s)k\s?\//.test(folded)) out.scale = 1_000
  else if (/trieu|(^|\s)tr\s?\//.test(folded)) out.scale = 1_000_000
  else if (/(dong|vnd|(^|\s)d)\s?\//.test(folded)) out.scale = 1
  return out
}

function sideOfWord(word: string, next?: string): Side | null {
  if (word === 'mua' || word === 'buy') return 'b'
  if (word === 'ban' && next !== 'le') return 's'
  if (word === 'sell') return 's'
  return null
}

// Rows

interface Token {
  text: string
  folded: string
  box?: OcrBox
  /** The OCR line it came from is a title, company or "updated" line (NOT_A_LABEL): never part of a gold label. */
  notLabel?: boolean
}

interface Row {
  tokens: Token[]
  cy: number
  h: number
}

function cx(box: OcrBox) {
  return box.x + box.w / 2
}

function cy(box: OcrBox) {
  return box.y + box.h / 2
}

// Slant: a board photographed at an angle. ML Kit returns axis-aligned boxes, so on a board turned 4 degrees the label
// and the prices of one row end up a full row apart vertically. The words inside one OCR line share a baseline, so the
// slope of their centres is the slant; every box is turned level before rows are built.

/** Under this the board counts as straight and every box is used as it is. */
const MIN_SLANT = (0.6 * Math.PI) / 180
/** Over this the photo is something else (sideways, upside down): no correction. */
const MAX_SLANT = (15 * Math.PI) / 180

/**
 * How far the board is turned, in radians (positive: text runs down to the right, y pointing down), from the slope of
 * the word centres inside each line with two or more words. The span-weighted median of the lines, so long lines count
 * most and one odd line cannot pull it. 0 when no line has words, or under MIN_SLANT, or over MAX_SLANT.
 */
export function measureSlant(lines: OcrLine[]): number {
  const fits: { slope: number; span: number }[] = []
  for (const line of lines) {
    const boxes = (line.words ?? []).map((w) => w.box).filter((b): b is OcrBox => Boolean(b && b.w > 0 && b.h > 0))
    if (boxes.length < 2) continue
    const xs = boxes.map(cx)
    const ys = boxes.map(cy)
    const span = Math.max(...xs) - Math.min(...xs)
    if (span < 2 * Math.min(...boxes.map((b) => b.h))) continue
    const mx = xs.reduce((s, x) => s + x, 0) / xs.length
    const my = ys.reduce((s, y) => s + y, 0) / ys.length
    let sxy = 0
    let sxx = 0
    xs.forEach((x, i) => {
      sxy += (x - mx) * (ys[i] - my)
      sxx += (x - mx) ** 2
    })
    fits.push({ slope: sxy / sxx, span })
  }
  if (fits.length === 0) return 0
  fits.sort((a, b) => a.slope - b.slope)
  const half = fits.reduce((s, f) => s + f.span, 0) / 2
  let acc = 0
  let slope = fits[fits.length - 1].slope
  for (const f of fits) {
    acc += f.span
    if (acc >= half) {
      slope = f.slope
      break
    }
  }
  const angle = Math.atan(slope)
  return Math.abs(angle) < MIN_SLANT || Math.abs(angle) > MAX_SLANT ? 0 : angle
}

interface Leveller {
  /** The axis-aligned box of a line turned by the slant -> that line's own box, turned level (about the origin). */
  toLevel(box: OcrBox): OcrBox
  /** A level box -> the axis-aligned box it covers on the photo. */
  toPhoto(box: OcrBox): OcrBox
}

function leveller(angle: number): Leveller | null {
  if (angle === 0) return null
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const as = Math.abs(s)
  const d = c * c - s * s
  return {
    toLevel(b) {
      const [X, Y] = [cx(b), cy(b)]
      const [x, y] = [X * c + Y * s, -X * s + Y * c]
      // An axis-aligned box W x H around a w x h box turned by the slant: W = w c + h |s|, H = w |s| + h c.
      const w = Math.max(1, (b.w * c - b.h * as) / d)
      const h = Math.max(1, 0.25 * b.h, (b.h * c - b.w * as) / d)
      return { x: x - w / 2, y: y - h / 2, w, h }
    },
    toPhoto(b) {
      const [X, Y] = [cx(b), cy(b)]
      const [x, y] = [X * c - Y * s, X * s + Y * c]
      const w = b.w * c + b.h * as
      const h = b.w * as + b.h * c
      return { x: x - w / 2, y: y - h / 2, w, h }
    },
  }
}

/** Joins "135. 300" (OCR gap after a separator) back into one number. */
function repairSplitGroups(text: string): string {
  return text.replace(/(\d)([.,])\s+([\dOolI|SB]{3})(?![\dOolI|SB])/g, '$1$2$3')
}

const GLUED = /^(\d{1,3}(?:([.,])\d{3})+)(\d{1,3}(?:\2\d{3})+)$/

/**
 * Two prices OCR read as one word because their cells touch: "129.000135.000" -> ["129.000", "135.000"] (PNJ's
 * table on a phone). Only when both halves are grouped with the same separator and have the same number of groups,
 * as two prices of one row are; anything else comes back as it was.
 */
export function splitGluedNumbers(word: string): string[] {
  const m = GLUED.exec(word)
  if (!m) return [word]
  const groups = (part: string) => (part.match(/[.,]/g) ?? []).length
  return groups(m[1]) === groups(m[3]) ? [m[1], m[3]] : [word]
}

function tokensOf(text: string, box?: OcrBox, notLabel = false): Token[] {
  const out: Token[] = []
  const len = Math.max(text.length, 1)
  for (const m of text.matchAll(/\S+/g)) {
    let start = m.index ?? 0
    for (const word of splitGluedNumbers(m[0])) {
      const tokenBox = box
        ? { x: box.x + (box.w * start) / len, y: box.y, w: (box.w * word.length) / len, h: box.h }
        : undefined
      out.push({ text: word, folded: fold(word), box: tokenBox, ...(notLabel ? { notLabel } : {}) })
      start += word.length
    }
  }
  return out
}

function buildRows(lines: OcrLine[]): { rows: Row[]; geometric: boolean } {
  const geometric = lines.length > 0 && lines.every((l) => l.box && l.box.w > 0 && l.box.h > 0)
  const pieces: { text: string; box?: OcrBox; notLabel: boolean }[] = []
  for (const line of lines) {
    const sub = line.text.split(/\r?\n/)
    sub.forEach((text, i) => {
      const box =
        geometric && line.box
          ? { x: line.box.x, y: line.box.y + (line.box.h * i) / sub.length, w: line.box.w, h: line.box.h / sub.length }
          : undefined
      const repaired = repairSplitGroups(text)
      pieces.push({ text: repaired, box, notLabel: NOT_A_LABEL.test(fold(repaired)) })
    })
  }
  if (!geometric) {
    return {
      geometric,
      rows: pieces
        .map((p, i) => ({ tokens: tokensOf(p.text, undefined, p.notLabel), cy: i, h: 1 }))
        .filter((r) => r.tokens.length > 0),
    }
  }
  // Cluster tokens into visual rows by vertical centre.
  const tokens = pieces.flatMap((p) => tokensOf(p.text, p.box, p.notLabel)).sort((a, b) => cy(a.box!) - cy(b.box!))
  const rows: Row[] = []
  for (const token of tokens) {
    const c = cy(token.box!)
    let best: Row | null = null
    let bestDist = Infinity
    for (const row of rows) {
      const dist = Math.abs(row.cy - c)
      if (dist <= 0.6 * Math.max(row.h, token.box!.h) && dist < bestDist) {
        best = row
        bestDist = dist
      }
    }
    if (best) {
      best.tokens.push(token)
      best.cy = best.tokens.reduce((s, t) => s + cy(t.box!), 0) / best.tokens.length
      best.h = Math.max(best.h, token.box!.h)
    } else rows.push({ tokens: [token], cy: c, h: token.box!.h })
  }
  rows.sort((a, b) => a.cy - b.cy)
  for (const row of rows) row.tokens.sort((a, b) => a.box!.x - b.box!.x)
  return { rows, geometric }
}

/** Purity codes and "24 K" pairs are labels, not prices. */
function labelTokenIndexes(tokens: Token[]): Set<number> {
  const out = new Set<number>()
  tokens.forEach((t, i) => {
    const raw = trimToken(t.text).toLowerCase()
    if (PURITY_TOKEN.test(raw)) out.add(i)
    if (/^\d{1,2}$/.test(raw) && tokens[i + 1] && /^k$/i.test(trimToken(tokens[i + 1].text))) {
      out.add(i)
      out.add(i + 1)
    }
  })
  return out
}

// Main

interface RowInfo {
  row: Row
  folded: string
  header: UnitHeader | null
  sides: { side: Side; x?: number; left?: number }[]
  kind: KindMatch | null
  /** Words and purity codes (not prices), for table mode, which rebuilds labels by position. */
  labelTokens: Token[]
  chips: Chip[]
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function parseBoard(lines: OcrLine[]): BoardParse {
  const clean = lines.filter((l) => typeof l.text === 'string' && l.text.trim())
  // Rows, columns and bands are all worked out on level boxes; chip boxes go back to photo coordinates at the end.
  const level = leveller(measureSlant(clean))
  const { rows, geometric } = buildRows(
    level ? clean.map((l) => (l.box ? { ...l, box: level.toLevel(l.box) } : l)) : clean,
  )
  const warnings: string[] = []

  // Pass 1: headers, labels and number tokens.
  let headerUnit: Unit | undefined
  let headerScale: Scale | undefined
  const infos: RowInfo[] = []
  const rawChips: { info: RowInfo; text: string; digits: string; corrected: boolean; box?: OcrBox }[] = []
  rows.forEach((row) => {
    const folded = fold(row.tokens.map((t) => t.text).join(' '))
    const sides: { side: Side; x?: number; left?: number }[] = []
    const words = row.tokens.map((t) => trimToken(t.folded))
    words.forEach((w, i) => {
      const side = sideOfWord(w, words[i + 1])
      if (side && !sides.some((s) => s.side === side)) {
        const tok = row.tokens[i]
        const nextTok = row.tokens[i + 1]
        const joined =
          tok.box && nextTok?.box && ['vao', 'ra'].includes(words[i + 1] ?? '')
            ? { x: tok.box.x, w: nextTok.box.x + nextTok.box.w - tok.box.x }
            : tok.box
        sides.push({ side, x: joined ? joined.x + joined.w / 2 : undefined, left: joined?.x })
      }
    })
    const labels = labelTokenIndexes(row.tokens)
    const numbers: { text: string; digits: string; corrected: boolean; box?: OcrBox }[] = []
    row.tokens.forEach((tok, i) => {
      if (labels.has(i)) return
      const d = toDigits(tok.text)
      if (d) numbers.push({ text: tok.text, ...d, box: tok.box })
    })
    const labelTokens = row.tokens.filter((tok, i) => labels.has(i) || !toDigits(tok.text))
    // Judged per OCR line: a sidebar "Cập nhật ngày" that lands on the SJC row drops out, the SJC label stays.
    const labelText = labelTokens
      .filter((tok) => !tok.notLabel)
      .map((tok) => tok.folded)
      .join(' ')
    const kind = !labelText || NOT_A_LABEL.test(labelText) ? null : detectKind(labelText)
    // A unit line ("Đơn vị: nghìn đồng/lượng", "ĐVT: 1.000đ/chỉ") has no gold label and at most one number that
    // could be a price. Numbers that are no price at any scale do not count: BTMC's footer line carries
    // "ĐVT 1 = 1.000 VND" twice (gold and silver tables).
    const prices = numbers.filter((n) => readingsFor(n.digits).length > 0)
    const header = !kind && prices.length < 2 ? readUnitHeader(folded) : null
    const info: RowInfo = { row, folded, header, sides, kind, labelTokens, chips: [] }
    infos.push(info)
    if (header) {
      headerUnit ??= header.unit
      headerScale ??= header.scale
      return
    }
    for (const n of numbers) rawChips.push({ info, ...n })
  })

  // Join "130 800" when the second half makes no sense alone but the whole does.
  for (let i = rawChips.length - 2; i >= 0; i--) {
    const a = rawChips[i]
    const b = rawChips[i + 1]
    if (a.info !== b.info || !/^\d{1,3}$/.test(a.digits) || !/^\d{3}$/.test(b.digits)) continue
    const extra: Scale[] = headerScale === 10_000 ? [10_000] : []
    if (readingsFor(b.digits, extra).length) continue
    const joined = `${a.digits}.${b.digits}`
    if (!readingsFor(joined, extra).length) continue
    rawChips.splice(i, 2, {
      info: a.info,
      text: `${a.text} ${b.text}`,
      digits: joined,
      corrected: a.corrected || b.corrected,
      box: a.box && b.box ? { ...a.box, w: b.box.x + b.box.w - a.box.x } : a.box,
    })
  }

  const extraScales: Scale[] = headerScale === 10_000 ? [10_000] : []
  const chips: Chip[] = rawChips.map((c, id) => {
    const chip: Chip = {
      id,
      text: c.text,
      digits: c.digits,
      corrected: c.corrected,
      box: c.box,
      row: infos.indexOf(c.info),
      readings: readingsFor(c.digits, extraScales),
      value: null,
      flag: null,
    }
    c.info.chips.push(chip)
    return chip
  })

  // Pass 2: board unit and scale (header first, else the reading most chips agree on).
  const units: Unit[] = headerUnit ? [headerUnit] : ['luong', 'chi']
  const scales: Scale[] = headerScale ? [headerScale] : [1_000, 1, 1_000_000]
  let unit: Unit = units[0]
  let scale: Scale = scales[0]
  let best = -1
  for (const u of units) {
    for (const s of scales) {
      const score = chips.filter((c) => c.readings.some((r) => r.unit === u && r.scale === s)).length
      if (score > best) {
        best = score
        unit = u
        scale = s
      }
    }
  }
  const unitSource: ParseSource = headerUnit ? 'header' : best > 0 ? 'inferred' : 'default'
  const scaleSource: ParseSource = headerScale ? 'header' : best > 0 ? 'inferred' : 'default'
  const other: Unit = unit === 'luong' ? 'chi' : 'luong'
  // A chip fits at the board scale, or as a full VND number (self-describing, e.g. "135.300.000").
  // Other scales are not accepted: "+200" in a change column would otherwise read as 200 million.
  const fits = (r: Reading, u: Unit) => r.unit === u && (r.scale === scale || r.scale === 1)
  for (const chip of chips) {
    const same = chip.readings.find((r) => fits(r, unit))
    const otherUnit = chip.readings.find((r) => fits(r, other))
    if (same) chip.value = same.value
    else if (otherUnit) {
      chip.flag = other === 'chi' ? 'probably-per-chi' : 'probably-per-luong'
      chip.suggestion = otherUnit
    } else chip.flag = 'out-of-range'
  }

  // Pass 3: assign chips to slots.
  const headerRow = infos.find((i) => i.sides.length > 0 && !i.chips.some((c) => c.value !== null))
  const sideOrder: Side[] = []
  for (const info of infos) {
    if (info.chips.some((c) => c.value !== null)) continue
    for (const s of info.sides) if (!sideOrder.includes(s.side)) sideOrder.push(s.side)
  }
  const orderKnown = sideOrder.length === 2
  const order: Side[] = orderKnown ? sideOrder : ['b', 's']
  const headerX =
    geometric && headerRow && headerRow.sides.length === 2 && headerRow.sides.every((s) => s.x !== undefined)
      ? headerRow.sides
      : null

  const slots: Slots = {}
  const flagged: FlaggedSlot[] = []
  const unitFactor = unitSource === 'header' ? 1 : 0.9
  const place = (kind: Kind, side: Side, chip: Chip, conf: number) => {
    const row = (slots[kind] ??= {})
    if (row[side]) return
    if (chip.value === null) {
      if (chip.flag) flagged.push({ kind, side, chipId: chip.id, flag: chip.flag })
      return
    }
    const c = conf * unitFactor * (chip.corrected ? 0.8 : 1)
    row[side] = { chipId: chip.id, value: chip.value, confidence: r2(Math.min(1, c)) }
  }
  const taken = new Set<KindOrOther>()
  const usable = (c: Chip) => c.value !== null || c.flag !== 'out-of-range'
  const headerIndex = headerRow ? infos.indexOf(headerRow) : -1

  /** Each header column takes the nearest number in the row. */
  function placeByColumn(kind: Kind, strength: number, nums: Chip[]) {
    const bySide = new Map<Side, { chip: Chip; dist: number }>()
    for (const chip of nums) {
      const x = cx(chip.box!)
      const near = [...headerX!].sort((a, b) => Math.abs(a.x! - x) - Math.abs(b.x! - x))[0]
      const dist = Math.abs(near.x! - x)
      const prev = bySide.get(near.side)
      if (!prev || dist < prev.dist) bySide.set(near.side, { chip, dist })
    }
    for (const [side, { chip }] of bySide) place(kind, side, chip, strength)
  }

  // Table mode (boxes and a Mua / Bán header row with both positions). A price row is a row with numbers under the
  // header's columns; its label is every word LEFT of the price columns inside its vertical band (halfway to the
  // price rows above and below). Real boards need this: BTMC prints a product name over three or four lines with the
  // prices on the middle one, and puts a silver table right beside the gold one, on the same lines. Numbers far from
  // both columns (the silver table) are not this table's. A price row with no words left of the columns takes the
  // nearest gold heading above it (BTMC's "Giá vàng Miếng" / "Giá vàng Nhẫn" sections, each over its own
  // MUA VÀO / BÁN RA line).
  if (headerX) {
    const colTol = 0.6 * Math.abs(headerX[0].x! - headerX[1].x!)
    const labelRight = Math.min(...headerX.map((s) => s.left ?? s.x!))
    const inColumn = (c: Chip) => c.box !== undefined && headerX.some((s) => Math.abs(cx(c.box!) - s.x!) <= colTol)
    const headerLike = (i: RowInfo) =>
      Boolean(i.header) || (i.sides.length === 2 && !i.chips.some((c) => c.value !== null))
    const priceRows = infos
      .map((info, index) => ({ info, index, nums: info.chips.filter(inColumn) }))
      .filter((r) => r.index > headerIndex && !r.info.header && r.nums.length > 0)
      .map((r) => ({ ...r, cy: r.nums.reduce((s, c) => s + cy(c.box!), 0) / r.nums.length }))
    const wordTokens = infos.filter((i) => !headerLike(i)).flatMap((i) => i.labelTokens)
    priceRows.forEach((pr, k) => {
      const prev = priceRows[k - 1]
      const next = priceRows[k + 1]
      const top = prev
        ? (prev.cy + pr.cy) / 2
        : Math.max((headerRow!.row.cy + pr.cy) / 2, next ? pr.cy - 0.6 * (next.cy - pr.cy) : -Infinity)
      const bottom = next ? (pr.cy + next.cy) / 2 : pr.cy + (prev ? 0.6 * (pr.cy - prev.cy) : 1.5 * pr.info.row.h)
      const words = wordTokens.filter(
        (t) => !t.notLabel && cx(t.box!) < labelRight && cy(t.box!) >= top && cy(t.box!) < bottom,
      )
      const text = words.map((t) => t.folded).join(' ')
      let match = text && !NOT_A_LABEL.test(text) ? detectKind(text) : null
      // No gold word left of the columns (nothing there, or only an icon OCR read as a letter, such as BTMC's ring
      // icon as "O"): take the nearest heading above. With words on the left, only a row that reaches over the price
      // columns counts as a heading, so the last line of the previous product's name is never borrowed.
      for (let j = pr.index - 1; !match && j > (prev?.index ?? -1); j--) {
        const above = infos[j]
        const heading = !text || above.labelTokens.some((t) => t.box !== undefined && cx(t.box) >= labelRight)
        if (heading && above.kind && !above.header && !above.chips.some(inColumn)) {
          match = above.kind
          break
        }
      }
      if (!match || match.kind === 'other') return
      const kind = match.kind
      if (taken.has(kind)) {
        warnings.push(`duplicate-row:${kind}`)
        return
      }
      taken.add(kind)
      placeByColumn(kind, match.strength, pr.nums.filter(usable))
    })
  }

  // Row mode (no column positions, or table mode found no gold row): label and numbers on one row.
  const tableDone = headerX !== null && taken.size > 0
  const pendingLabels: KindMatch[] = []
  const pendingRuns: Chip[][] = []
  infos.forEach((info, index) => {
    if (tableDone || info.header) return
    const nums = info.chips.filter(usable)
    if (info.kind && nums.length === 0) {
      if (index > headerIndex || headerIndex < 0) pendingLabels.push(info.kind)
      return
    }
    if (!info.kind && nums.length > 0) {
      pendingRuns.push(nums)
      return
    }
    if (!info.kind || info.kind.kind === 'other') return
    const kind = info.kind.kind
    if (taken.has(kind)) {
      warnings.push(`duplicate-row:${kind}`)
      return
    }
    taken.add(kind)
    if (headerX && nums.every((c) => c.box)) {
      placeByColumn(kind, info.kind.strength, nums)
    } else if (nums.length >= 2) {
      place(kind, order[0], nums[0], info.kind.strength * (orderKnown ? 0.9 : 0.75))
      place(kind, order[1], nums[1], info.kind.strength * (orderKnown ? 0.9 : 0.75))
    } else {
      const lone = sideOrder.length === 1 ? sideOrder[0] : order[0]
      place(kind, lone, nums[0], info.kind.strength * 0.4)
    }
  })

  // Column mode: labels listed first, numbers in separate blocks (typical OCR of a table without boxes).
  if (pendingLabels.length > 0 && pendingRuns.length > 0) {
    const n = pendingLabels.length
    const flat = pendingRuns.flat()
    let pairs: [Chip | undefined, Chip | undefined][] | null = null
    if (pendingRuns.length === n && pendingRuns.every((r) => r.length === 2)) {
      pairs = pendingRuns.map((r) => [r[0], r[1]])
    } else if (flat.length === 2 * n) {
      const colMajor = pendingLabels.map((_, i) => [flat[i], flat[n + i]] as [Chip, Chip])
      const rowMajor = pendingLabels.map((_, i) => [flat[2 * i], flat[2 * i + 1]] as [Chip, Chip])
      pairs = plausible(rowMajor, order) > plausible(colMajor, order) ? rowMajor : colMajor
    } else if (flat.length === n) {
      pairs = flat.map((c) => [c, undefined])
    } else warnings.push('columns-unaligned')
    if (pairs) {
      const single = flat.length === n
      pendingLabels.forEach((label, i) => {
        if (label.kind === 'other' || taken.has(label.kind)) return
        taken.add(label.kind)
        const [first, second] = pairs![i]
        const conf = label.strength * (single ? 0.4 : orderKnown ? 0.7 : 0.6)
        const firstSide = single && sideOrder.length === 1 ? sideOrder[0] : order[0]
        if (first) place(label.kind, firstSide, first, conf)
        if (second) place(label.kind, order[1], second, conf)
      })
    }
  }

  // Pass 4: buy must not exceed sell. Without a header, a board where every row is reversed is read swapped.
  const complete = (Object.keys(slots) as Kind[]).filter((k) => slots[k]?.b && slots[k]?.s)
  const reversed = complete.filter((k) => slots[k]!.b!.value > slots[k]!.s!.value)
  if (!orderKnown && !headerX && complete.length > 0 && reversed.length === complete.length) {
    for (const k of complete) {
      const row = slots[k]!
      ;[row.b, row.s] = [row.s, row.b]
    }
    warnings.push('columns-swapped')
  } else {
    for (const k of reversed) {
      warnings.push(`b>s:${k}`)
      for (const side of ['b', 's'] as Side[]) slots[k]![side]!.confidence = r2(slots[k]![side]!.confidence * 0.5)
    }
  }

  for (const k of Object.keys(slots) as Kind[]) {
    if (!slots[k]!.b && !slots[k]!.s) delete slots[k]
  }
  const all = Object.values(slots).flatMap((row) => Object.values(row ?? {}))
  const confidence = all.length ? r2(all.reduce((s, g) => s + g.confidence, 0) / all.length) : 0
  if (flagged.length) warnings.push('mixed-units')
  if (chips.length === 0) warnings.push('no-numbers')
  if (level) {
    for (const chip of chips) if (chip.box) chip.box = level.toPhoto(chip.box)
    warnings.push('slant-corrected')
  }

  return {
    chips,
    unit,
    unitSource,
    scale,
    scaleSource,
    thousands: scale === 1_000,
    slots,
    flagged,
    warnings,
    confidence,
  }
}

/** How many pairs look like a real buy/sell pair (0 <= sell - buy <= 15% of sell). */
function plausible(pairs: [Chip, Chip][], order: Side[]): number {
  return pairs.filter(([x, y]) => {
    if (x.value === null || y.value === null) return false
    const b = order[0] === 'b' ? x.value : y.value
    const s = order[0] === 'b' ? y.value : x.value
    return b <= s && s - b <= 0.15 * s
  }).length
}
