/**
 * The Confirm screen's state, as a pure reducer: number chips from OCR, the row × side slot grid, the board unit
 * (per lượng / per chỉ) and the board's multiplier (×1, ×1000, …). Every slot value is computed in full VND from
 * what the person locked or typed; range checks use RANGE_VND from shared/gold.ts and b ≤ s (DESIGN §9.3).
 * Nothing here invents a number: a value is always a chip's own digits or what the person typed.
 */
import { KINDS, RANGE_VND, type Kind, type Unit } from '@/shared/gold'
import type { ConfirmedRow } from '@/lib/report'
import { rawValues, readingsFor, type BoardParse, type Chip, type Scale, type Side } from '@/features/scan/parse-board'

export type { Side } from '@/features/scan/parse-board'
export const SIDES: readonly Side[] = ['b', 's']
export type SlotKey = `${Kind}.${Side}`

export type SlotEntry =
  | { from: 'chip'; chipId: number; /** Pre-filled by the parser, not yet touched by the person. */ guessed: boolean }
  | { from: 'typed'; /** The number as typed, before the board multiplier. */ number: number }

export interface ConfirmState {
  unit: Unit
  scale: Scale
  chips: Chip[]
  slots: Partial<Record<SlotKey, SlotEntry>>
  /** The chip picked up, waiting for a slot. */
  selected: number | null
}

export type ConfirmAction =
  | { type: 'select'; chipId: number }
  | { type: 'deselect' }
  | { type: 'assign'; slot: SlotKey }
  | { type: 'type'; slot: SlotKey; number: number }
  | { type: 'clear'; slot: SlotKey }
  | { type: 'swap'; kind: Kind }
  | { type: 'unit'; unit: Unit }
  | { type: 'scale'; scale: Scale }

export function slotKey(kind: Kind, side: Side): SlotKey {
  return `${kind}.${side}`
}

export function splitKey(key: SlotKey): { kind: Kind; side: Side } {
  const [kind, side] = key.split('.') as [Kind, Side]
  return { kind, side }
}

/** Typed prices: empty grid, per lượng, full VND (×1). */
export function emptyState(): ConfirmState {
  return { unit: 'luong', scale: 1, chips: [], slots: {}, selected: null }
}

/** The parser's guesses become locked chips marked "guessed"; the person confirms or changes every one. */
export function stateFromParse(parse: BoardParse): ConfirmState {
  const slots: ConfirmState['slots'] = {}
  for (const kind of KINDS) {
    for (const side of SIDES) {
      const guess = parse.slots[kind]?.[side]
      if (guess) slots[slotKey(kind, side)] = { from: 'chip', chipId: guess.chipId, guessed: true }
    }
  }
  return { unit: parse.unit, scale: parse.scale, chips: parse.chips, slots, selected: null }
}

function withoutChip(slots: ConfirmState['slots'], chipId: number): ConfirmState['slots'] {
  const out: ConfirmState['slots'] = {}
  for (const [key, entry] of Object.entries(slots) as [SlotKey, SlotEntry][]) {
    if (entry.from === 'chip' && entry.chipId === chipId) continue
    out[key] = entry
  }
  return out
}

export function confirmReducer(state: ConfirmState, action: ConfirmAction): ConfirmState {
  switch (action.type) {
    case 'select':
      if (!state.chips.some((c) => c.id === action.chipId)) return state
      return { ...state, selected: state.selected === action.chipId ? null : action.chipId }
    case 'deselect':
      return state.selected === null ? state : { ...state, selected: null }
    case 'assign': {
      if (state.selected === null) return state
      // One chip, one slot: locking it here takes it out of any other slot.
      const slots = withoutChip(state.slots, state.selected)
      slots[action.slot] = { from: 'chip', chipId: state.selected, guessed: false }
      return { ...state, slots, selected: null }
    }
    case 'type': {
      if (!Number.isFinite(action.number) || action.number <= 0) return state
      return { ...state, slots: { ...state.slots, [action.slot]: { from: 'typed', number: action.number } } }
    }
    case 'clear': {
      if (!state.slots[action.slot]) return state
      const slots = { ...state.slots }
      delete slots[action.slot]
      return { ...state, slots }
    }
    case 'swap': {
      const b = state.slots[slotKey(action.kind, 'b')]
      const s = state.slots[slotKey(action.kind, 's')]
      const slots = { ...state.slots }
      delete slots[slotKey(action.kind, 'b')]
      delete slots[slotKey(action.kind, 's')]
      if (s) slots[slotKey(action.kind, 'b')] = s
      if (b) slots[slotKey(action.kind, 's')] = b
      return { ...state, slots }
    }
    case 'unit':
      return action.unit === state.unit ? state : { ...state, unit: action.unit }
    case 'scale':
      return action.scale === state.scale ? state : { ...state, scale: action.scale }
  }
}

// Values and checks

export function inRange(value: number, unit: Unit): boolean {
  return value >= RANGE_VND[unit].min && value <= RANGE_VND[unit].max
}

const otherUnit = (u: Unit): Unit => (u === 'luong' ? 'chi' : 'luong')

/**
 * Full VND for a chip on this board: a reading at the board's multiplier (or a self-describing full number such as
 * "135.300.000"). When nothing fits the board unit, the board's own reading is returned anyway so the range check can
 * say what is wrong ("too low per lượng: per chỉ?"). Null when the digits cannot be read as a number.
 */
export function chipValue(chip: Pick<Chip, 'digits'>, unit: Unit, scale: Scale): number | null {
  const readings = readingsFor(chip.digits, scale === 10_000 ? [10_000] : [])
  const fit = readings.find((r) => r.unit === unit && (r.scale === scale || r.scale === 1))
  if (fit) return fit.value
  const raws = rawValues(chip.digits)
  for (const raw of raws) {
    const v = Math.round(raw * scale)
    if (inRange(v, otherUnit(unit))) return v
  }
  return raws.length ? Math.round(raws[0] * scale) : null
}

export function entryValue(state: Pick<ConfirmState, 'unit' | 'scale' | 'chips'>, entry: SlotEntry): number | null {
  if (entry.from === 'typed') return Math.round(entry.number * state.scale)
  const chip = state.chips.find((c) => c.id === entry.chipId)
  return chip ? chipValue(chip, state.unit, state.scale) : null
}

/** What would fix an out-of-range value, if one obvious fix exists. */
export type Suggestion = 'per-chi' | 'per-luong' | 'thousands-on' | 'thousands-off'
export type SlotIssue = { code: 'too-low' | 'too-high' | 'unreadable'; suggestion: Suggestion | null }

export function checkValue(value: number | null, unit: Unit, scale: Scale): SlotIssue | null {
  if (value === null || !Number.isFinite(value)) return { code: 'unreadable', suggestion: null }
  if (inRange(value, unit)) return null
  const code = value < RANGE_VND[unit].min ? 'too-low' : 'too-high'
  let suggestion: Suggestion | null = null
  if (inRange(value, otherUnit(unit))) suggestion = unit === 'luong' ? 'per-chi' : 'per-luong'
  else if (scale === 1 && inRange(value * 1000, unit)) suggestion = 'thousands-on'
  else if (scale === 1000 && inRange(value / 1000, unit)) suggestion = 'thousands-off'
  return { code, suggestion }
}

export interface SlotView {
  key: SlotKey
  kind: Kind
  side: Side
  entry: SlotEntry | null
  value: number | null
  issue: SlotIssue | null
}

export interface RowView {
  kind: Kind
  b: SlotView
  s: SlotView
  /** Mua vào above Bán ra. */
  reversed: boolean
  filled: boolean
  hasIssue: boolean
}

export interface Evaluation {
  rows: RowView[]
  /** At least one row has a value and nothing is in error. */
  ready: boolean
  /** Why it is not ready: no value yet, or the first row in error. */
  blocker: { code: 'empty' } | { code: 'row'; kind: Kind } | null
}

export function evaluate(state: ConfirmState): Evaluation {
  const rows: RowView[] = KINDS.map((kind) => {
    const view = (side: Side): SlotView => {
      const key = slotKey(kind, side)
      const entry = state.slots[key] ?? null
      const value = entry ? entryValue(state, entry) : null
      const issue = entry ? checkValue(value, state.unit, state.scale) : null
      return { key, kind, side, entry, value, issue }
    }
    const b = view('b')
    const s = view('s')
    const reversed = b.value !== null && s.value !== null && !b.issue && !s.issue && b.value > s.value
    const filled = Boolean(b.entry || s.entry)
    return { kind, b, s, reversed, filled, hasIssue: Boolean(b.issue || s.issue || reversed) }
  })
  const firstBad = rows.find((r) => r.hasIssue)
  const anyFilled = rows.some((r) => r.filled)
  const blocker = firstBad
    ? { code: 'row' as const, kind: firstBad.kind }
    : anyFilled
      ? null
      : { code: 'empty' as const }
  return { rows, ready: blocker === null, blocker }
}

/** The rows for lib/report.buildReportDraft (filled rows only, full VND integers). */
export function confirmedRows(evaluation: Evaluation): ConfirmedRow[] {
  return evaluation.rows
    .filter((r) => r.filled)
    .map((r) => ({ k: r.kind, b: r.b.value ?? undefined, s: r.s.value ?? undefined }))
}

/** Where each chip is locked, for its label ("assigned to SJC, Bán ra"). */
export function chipPlacements(state: ConfirmState): Map<number, SlotKey> {
  const out = new Map<number, SlotKey>()
  for (const [key, entry] of Object.entries(state.slots) as [SlotKey, SlotEntry][]) {
    if (entry.from === 'chip') out.set(entry.chipId, key)
  }
  return out
}

/** Digits a person typed: separators and spaces dropped; null when there is no positive whole number. */
export function parseTyped(text: string): number | null {
  const digits = text.replace(/[\s.,_ ]/g, '')
  if (!/^\d{1,12}$/.test(digits)) return null
  const n = Number(digits)
  return n > 0 ? n : null
}
