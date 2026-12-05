/**
 * One honest scale for ComparisonBars: every bar starts at zero and the longest real value fills the track.
 * No cropped baseline (that would turn a 27 % gap into a wall). Pure functions, unit-tested.
 */

const usable = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

/** The largest finite positive value; 0 when there is nothing to draw. */
export function sharedScaleMax(values: readonly (number | null | undefined)[]): number {
  let max = 0
  for (const v of values) if (usable(v) && v > max) max = v
  return max
}

/** value / max, clamped to 0..1; 0 for anything that cannot be placed. */
export function barFraction(value: number, max: number): number {
  if (!usable(max) || !Number.isFinite(value) || value <= 0) return 0
  return Math.min(1, value / max)
}

export interface GapSegment {
  /** Left edge as a fraction of the track. */
  start: number
  /** Width as a fraction of the track. */
  width: number
  /** 'above': the board sits above the reference; 'below': under it; 'none': equal or not drawable. */
  direction: 'above' | 'below' | 'none'
}

/** The part of a bar between the reference (world gold) and the board value, on the shared scale. */
export function gapSegment(reference: number, value: number, max: number): GapSegment {
  if (!usable(reference) || !usable(value) || !usable(max)) return { start: 0, width: 0, direction: 'none' }
  const a = barFraction(reference, max)
  const b = barFraction(value, max)
  if (a === b) return { start: a, width: 0, direction: 'none' }
  return { start: Math.min(a, b), width: Math.abs(b - a), direction: b > a ? 'above' : 'below' }
}
