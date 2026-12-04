/**
 * The 30-day line on Today, as plain numbers: one close per UTC day from /api/gold/history, then scaled into a box.
 * Pure, so the drawing component only lays out what this returns.
 */

export interface HistoryPoint {
  t: string
  vndPerLuong: number
}

export interface DayClose {
  /** UTC day, "2026-12-07". */
  day: string
  /** The last point of that day, VND per lượng. */
  value: number
  t: string
}

/** The last valid point of each UTC day, oldest first. Points with a bad time or value are dropped. */
export function dailyCloses(points: readonly HistoryPoint[]): DayClose[] {
  const byDay = new Map<string, { ms: number; value: number; t: string }>()
  for (const p of points) {
    const ms = Date.parse(p.t)
    if (Number.isNaN(ms) || !(typeof p.vndPerLuong === 'number' && Number.isFinite(p.vndPerLuong))) continue
    if (p.vndPerLuong <= 0) continue
    const day = new Date(ms).toISOString().slice(0, 10)
    const prev = byDay.get(day)
    if (!prev || prev.ms < ms) byDay.set(day, { ms, value: p.vndPerLuong, t: p.t })
  }
  return [...byDay.entries()].sort((a, b) => a[1].ms - b[1].ms).map(([day, v]) => ({ day, value: v.value, t: v.t }))
}

export interface SparkSummary {
  first: DayClose
  last: DayClose
  low: DayClose
  high: DayClose
}

export function summarize(closes: readonly DayClose[]): SparkSummary | null {
  if (closes.length < 2) return null
  let low = closes[0]
  let high = closes[0]
  for (const c of closes) {
    if (c.value < low.value) low = c
    if (c.value > high.value) high = c
  }
  return { first: closes[0], last: closes[closes.length - 1], low, high }
}

export interface XY {
  x: number
  y: number
}

/**
 * Points in a width × height box (y grows downwards). The range is the data's own low to high: a sparkline shows
 * shape, and the low and high are written next to it in words, so the cut baseline is never implied to be zero.
 * A flat series sits in the middle.
 */
export function layoutPoints(values: readonly number[], width: number, height: number, pad = 2): XY[] {
  if (values.length === 0 || width <= 0 || height <= 0) return []
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const innerH = Math.max(0, height - pad * 2)
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0
  return values.map((v, i) => ({
    x: pad + step * i,
    y: span === 0 ? height / 2 : pad + innerH - ((v - min) / span) * innerH,
  }))
}

export interface Segment {
  /** Centre of the segment. */
  cx: number
  cy: number
  length: number
  /** Radians, for a rotate transform around the centre. */
  angle: number
}

/** Straight pieces between consecutive points, each drawn as a thin rotated View. */
export function segments(points: readonly XY[]): Segment[] {
  const out: Segment[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    out.push({ cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, length: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) })
  }
  return out
}
