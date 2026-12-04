/** SYNTHETIC FIXTURES: hand-written board lines and made-up prices, for testing only. */
import { describe, expect, it } from 'vitest'
import { buildReportDraft } from '@/lib/report'
import { parseBoard, type OcrLine } from '@/features/scan/parse-board'
import {
  checkValue,
  chipPlacements,
  chipValue,
  confirmedRows,
  confirmReducer,
  emptyState,
  evaluate,
  parseTyped,
  stateFromParse,
  type ConfirmState,
} from './board-state'

const lines = (text: string): OcrLine[] =>
  text
    .trim()
    .split('\n')
    .map((t) => ({ text: t.trim() }))

const board = parseBoard(
  lines(`
    Đơn vị: nghìn đồng/lượng
    Loại vàng Mua vào Bán ra
    Vàng miếng SJC 130.800 135.300
    Nhẫn trơn 9999 128.500 132.000
  `),
)

describe('stateFromParse', () => {
  it('pre-fills the parser guesses as guessed chips, with its unit and multiplier', () => {
    const s = stateFromParse(board)
    expect(s.unit).toBe('luong')
    expect(s.scale).toBe(1000)
    expect(s.slots['sjc.s']).toMatchObject({ from: 'chip', guessed: true })
    const ev = evaluate(s)
    expect(ev.ready).toBe(true)
    expect(ev.rows.find((r) => r.kind === 'sjc')?.s.value).toBe(135_300_000)
  })
})

describe('assigning chips', () => {
  it('moves a chip to the tapped slot and out of the old one', () => {
    let s = stateFromParse(board)
    const chipId = (s.slots['sjc.s'] as { chipId: number }).chipId
    s = confirmReducer(s, { type: 'select', chipId })
    expect(s.selected).toBe(chipId)
    s = confirmReducer(s, { type: 'assign', slot: '24k.s' })
    expect(s.selected).toBeNull()
    expect(s.slots['sjc.s']).toBeUndefined()
    expect(s.slots['24k.s']).toEqual({ from: 'chip', chipId, guessed: false })
    expect(chipPlacements(s).get(chipId)).toBe('24k.s')
  })
  it('selecting twice drops the selection; assign without a selection does nothing', () => {
    let s = stateFromParse(board)
    s = confirmReducer(s, { type: 'select', chipId: 0 })
    s = confirmReducer(s, { type: 'select', chipId: 0 })
    expect(s.selected).toBeNull()
    expect(confirmReducer(s, { type: 'assign', slot: 'sjc.b' })).toBe(s)
    expect(confirmReducer(s, { type: 'select', chipId: 999 })).toBe(s)
  })
})

describe('typed prices', () => {
  it('starts empty and is not ready', () => {
    const ev = evaluate(emptyState())
    expect(ev.ready).toBe(false)
    expect(ev.blocker).toEqual({ code: 'empty' })
  })
  it('applies the board multiplier to typed numbers', () => {
    let s: ConfirmState = emptyState()
    s = confirmReducer(s, { type: 'type', slot: 'sjc.s', number: 135_300 })
    expect(evaluate(s).rows[0].s.issue).toMatchObject({ code: 'too-low', suggestion: 'thousands-on' })
    s = confirmReducer(s, { type: 'scale', scale: 1000 })
    const ev = evaluate(s)
    expect(ev.rows[0].s.value).toBe(135_300_000)
    expect(ev.ready).toBe(true)
  })
  it('ignores non-positive numbers and clears slots', () => {
    let s = confirmReducer(emptyState(), { type: 'type', slot: 'sjc.b', number: 0 })
    expect(s.slots['sjc.b']).toBeUndefined()
    s = confirmReducer(s, { type: 'type', slot: 'sjc.b', number: 130_800_000 })
    s = confirmReducer(s, { type: 'clear', slot: 'sjc.b' })
    expect(s.slots).toEqual({})
  })
  it('parses typed digits', () => {
    expect(parseTyped('135.300.000')).toBe(135_300_000)
    expect(parseTyped(' 135 300 ')).toBe(135_300)
    expect(parseTyped('12a')).toBeNull()
    expect(parseTyped('0')).toBeNull()
    expect(parseTyped('')).toBeNull()
  })
})

describe('range checks', () => {
  it('flags a per-chỉ price on a per-lượng board and offers the switch', () => {
    expect(checkValue(13_530_000, 'luong', 1)).toEqual({ code: 'too-low', suggestion: 'per-chi' })
    expect(checkValue(135_300_000, 'chi', 1)).toEqual({ code: 'too-high', suggestion: 'per-luong' })
    expect(checkValue(135_300_000, 'luong', 1)).toBeNull()
    expect(checkValue(135_300_000_000, 'luong', 1000)).toEqual({ code: 'too-high', suggestion: 'thousands-off' })
    expect(checkValue(null, 'luong', 1)).toEqual({ code: 'unreadable', suggestion: null })
  })
  it('switching the unit fixes the row', () => {
    let s = emptyState()
    s = confirmReducer(s, { type: 'type', slot: 'nhan9999.s', number: 13_530_000 })
    expect(evaluate(s).blocker).toEqual({ code: 'row', kind: 'nhan9999' })
    s = confirmReducer(s, { type: 'unit', unit: 'chi' })
    expect(evaluate(s).ready).toBe(true)
  })
  it('blocks Mua vào above Bán ra until swapped', () => {
    let s = emptyState()
    s = confirmReducer(s, { type: 'type', slot: 'sjc.b', number: 135_300_000 })
    s = confirmReducer(s, { type: 'type', slot: 'sjc.s', number: 130_800_000 })
    expect(evaluate(s).rows[0].reversed).toBe(true)
    expect(evaluate(s).ready).toBe(false)
    s = confirmReducer(s, { type: 'swap', kind: 'sjc' })
    const ev = evaluate(s)
    expect(ev.ready).toBe(true)
    expect(confirmedRows(ev)).toEqual([{ k: 'sjc', b: 130_800_000, s: 135_300_000 }])
  })
})

describe('chipValue', () => {
  it('reads at the board multiplier or as a full number', () => {
    expect(chipValue({ digits: '135.300' }, 'luong', 1000)).toBe(135_300_000)
    expect(chipValue({ digits: '135.300.000' }, 'luong', 1000)).toBe(135_300_000)
    expect(chipValue({ digits: '135,3' }, 'luong', 1_000_000)).toBe(135_300_000)
  })
  it('returns the board reading when it does not fit, so the check can explain it', () => {
    expect(chipValue({ digits: '13.530' }, 'luong', 1000)).toBe(13_530_000)
    expect(checkValue(13_530_000, 'luong', 1000)?.suggestion).toBe('per-chi')
  })
})

describe('confirmed rows -> report draft', () => {
  it('builds a valid draft from the parsed board', () => {
    const ev = evaluate(stateFromParse(board))
    const res = buildReportDraft({
      unit: 'luong',
      rows: confirmedRows(ev),
      observedAt: new Date('2026-12-07T09:41:00Z'),
      img: 'a'.repeat(64),
    })
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.report.rows).toEqual([
        { k: 'sjc', b: 130_800_000, s: 135_300_000 },
        { k: 'nhan9999', b: 128_500_000, s: 132_000_000 },
      ])
      expect(res.report.img).toBe('a'.repeat(64))
    }
  })
})
