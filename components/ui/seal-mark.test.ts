/**
 * The empty seal seat on the Result slip writes "Not recorded yet" inside its inner ring. Android breaks a word that
 * is wider than the line by characters (React Native uses no hyphenation), so every word of the label must fit the
 * line width the seat gives it, at font scale 1.0 and at the 1.2 cap. Widths are measured from the bundled font.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { layout, typography } from '@/constants/theme'
import { en, vi } from '@/lib/i18n-strings'
import { SEAT_LABEL_FONT_CAP, seatLabelMaxWidth, seatSize } from './seal-mark'

/** Advance widths (font units) per code point from a TTF's cmap (format 4) and hmtx tables. */
function advanceTable(file: string) {
  const buf = readFileSync(file)
  const u16 = (o: number) => buf.readUInt16BE(o)
  const tables = new Map<string, number>()
  for (let i = 0, n = u16(4); i < n; i++) {
    const rec = 12 + i * 16
    tables.set(buf.toString('latin1', rec, rec + 4), buf.readUInt32BE(rec + 8))
  }
  const head = tables.get('head')!
  const hhea = tables.get('hhea')!
  const hmtx = tables.get('hmtx')!
  const cmap = tables.get('cmap')!
  const unitsPerEm = u16(head + 18)
  const numHMetrics = u16(hhea + 34)
  const advance = (glyph: number) => u16(hmtx + 4 * Math.min(glyph, numHMetrics - 1))

  let sub = -1
  for (let i = 0, n = u16(cmap + 2); i < n; i++) {
    const rec = cmap + 4 + i * 8
    const offset = cmap + buf.readUInt32BE(rec + 4)
    if (u16(rec) === 3 && u16(rec + 2) === 1 && u16(offset) === 4) sub = offset
  }
  if (sub < 0) throw new Error(`${file}: no Windows Unicode BMP cmap`)
  const segX2 = u16(sub + 6)
  const ends = sub + 14
  const starts = ends + segX2 + 2
  const deltas = starts + segX2
  const rangeOffsets = deltas + segX2

  const glyphOf = (cp: number) => {
    for (let s = 0; s < segX2 / 2; s++) {
      if (cp > u16(ends + 2 * s)) continue
      const start = u16(starts + 2 * s)
      if (cp < start) return 0
      const delta = buf.readInt16BE(deltas + 2 * s)
      const ro = u16(rangeOffsets + 2 * s)
      if (ro === 0) return (cp + delta) & 0xffff
      const g = u16(rangeOffsets + 2 * s + ro + 2 * (cp - start))
      return g === 0 ? 0 : (g + delta) & 0xffff
    }
    return 0
  }

  return (word: string, fontSize: number, letterSpacing: number) => {
    let units = 0
    for (const ch of word.normalize('NFC')) {
      const glyph = glyphOf(ch.codePointAt(0)!)
      expect(glyph, `${file} has a glyph for "${ch}"`).toBeGreaterThan(0)
      units += advance(glyph)
    }
    return (units / unitsPerEm) * fontSize + letterSpacing * [...word].length
  }
}

describe('seal seat label', () => {
  // SealMark draws the seat words in Be Vietnam Pro SemiBold at the caption step.
  const width = advanceTable(join(process.cwd(), 'assets/fonts/BeVietnamPro-SemiBold.ttf'))
  const { fontSize, letterSpacing } = typography.caption

  for (const [lang, dict] of [
    ['en', en],
    ['vi', vi],
  ] as const) {
    const label = dict['result.notRecorded']
    for (const scale of [1, SEAT_LABEL_FONT_CAP]) {
      it(`${lang} "${label}" never breaks inside a word at font scale ${scale}`, () => {
        const maxWidth = seatLabelMaxWidth(seatSize(layout.sealSeat, scale))
        for (const word of label.split(/\s+/)) {
          expect(width(word, fontSize * scale, letterSpacing), word).toBeLessThanOrEqual(maxWidth)
        }
      })
    }
  }

  it('the seat grows with the font scale, capped, and never shrinks', () => {
    expect(seatSize(92, 1)).toBe(92)
    expect(seatSize(92, 0.85)).toBe(92)
    expect(seatSize(92, 1.1)).toBeCloseTo(101.2)
    expect(seatSize(92, 2)).toBeCloseTo(92 * SEAT_LABEL_FONT_CAP)
  })
})
