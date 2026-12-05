/**
 * Geometry for the SVG primitives (seal rim lettering, ink grain, torn slip edge). Pure functions, unit-tested,
 * so the drawings are deterministic: the same report always renders the same stamp.
 */

/** Angles in degrees for `count` letters spread evenly over `spanDeg`, centred on 0 (the top or bottom of a ring). */
export function arcAngles(count: number, spanDeg: number): number[] {
  if (count <= 0) return []
  if (count === 1) return [0]
  const step = spanDeg / (count - 1)
  return Array.from({ length: count }, (_, i) => -spanDeg / 2 + i * step)
}

/** FNV-1a, 32 bit: a stable seed from text (the observed time, a signature). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32: a tiny seeded PRNG in [0, 1). */
function prng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface GrainDot {
  /** Offset from the disc centre. */
  x: number
  y: number
  r: number
  opacity: number
}

/** Paper-coloured specks inside a disc of `radius`, so a stamp looks pressed, not printed. */
export function seededGrain(seed: number, count: number, radius: number): GrainDot[] {
  const rand = prng(seed)
  const unit = radius / 68
  const out: GrainDot[] = []
  for (let i = 0; i < count; i++) {
    const r = unit * (0.35 + rand() * 0.85)
    const reach = Math.max(0, radius - r)
    const dist = Math.sqrt(rand()) * reach
    const angle = rand() * Math.PI * 2
    out.push({ x: dist * Math.cos(angle), y: dist * Math.sin(angle), r, opacity: 0.25 + rand() * 0.45 })
  }
  return out
}

const n = (v: number) => String(Math.round(v * 100) / 100)

/**
 * A torn paper edge `depth` tall across `width`: whole teeth about `tooth` wide. 'top' points the teeth up
 * (the slip continues below), 'bottom' points them down. Closed along the straight side for filling, or open
 * (`closed: false`) to stroke only the torn line.
 */
export function zigzagPath(width: number, tooth: number, depth: number, side: 'top' | 'bottom', closed = true): string {
  if (!(width > 0) || !(tooth > 0)) return ''
  const count = Math.max(1, Math.round(width / tooth))
  const step = width / count
  const base = side === 'top' ? depth : 0
  const peak = side === 'top' ? 0 : depth
  const parts = [`M0 ${n(base)}`]
  for (let i = 0; i < count; i++) {
    parts.push(`L${n(i * step + step / 2)} ${n(peak)}`)
    parts.push(`L${n((i + 1) * step)} ${n(base)}`)
  }
  return closed ? `${parts.join(' ')} Z` : parts.join(' ')
}
