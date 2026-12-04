/**
 * Chênh shared maths and report format. Pure TypeScript, no imports, so the app and the server run the same code.
 * This file is copied byte-identical to `server/lib/gold.ts`; a server test fails when the two drift.
 * See docs/CONTRACT.md for the words and units.
 */

export const GRAMS_PER_TROY_OZ = 31.1034768
export const GRAMS_PER_LUONG = 37.5
export const GRAMS_PER_CHI = 3.75
/** 1 lượng = 37.5 g = 1.205653 troy oz. */
export const OZ_PER_LUONG = GRAMS_PER_LUONG / GRAMS_PER_TROY_OZ
export const OZ_PER_CHI = GRAMS_PER_CHI / GRAMS_PER_TROY_OZ

export type Unit = 'luong' | 'chi'
export type Kind = 'sjc' | 'nhan9999' | '24k' | '18k'
export const KINDS: readonly Kind[] = ['sjc', 'nhan9999', '24k', '18k']
export const UNITS: readonly Unit[] = ['luong', 'chi']

/** Fine-gold share used to compare a kind with world gold. */
export const PURITY: Record<Kind, number> = { sjc: 0.9999, nhan9999: 0.9999, '24k': 0.9999, '18k': 0.75 }

/** Accepted board prices in full VND, per unit. Anything outside is a misread or a typo. */
export const RANGE_VND: Record<Unit, { min: number; max: number }> = {
  luong: { min: 30_000_000, max: 400_000_000 },
  chi: { min: 3_000_000, max: 40_000_000 },
}

export function ozPerUnit(unit: Unit): number {
  return unit === 'luong' ? OZ_PER_LUONG : OZ_PER_CHI
}

/** World value in VND of one board unit of a kind, from the VND price of one troy ounce of fine gold. */
export function worldValue(vndPerOz: number, unit: Unit, kind: Kind): number {
  return vndPerOz * ozPerUnit(unit) * PURITY[kind]
}

export interface Row {
  k: Kind
  /** Mua vào: the shop buys at this price (what you get when you sell back), VND per unit. */
  b?: number
  /** Bán ra: the shop sells at this price (what you pay), VND per unit. */
  s?: number
}

export interface Gap {
  kind: Kind
  unit: Unit
  worldValue: number
  premiumSell: number | null
  premiumSellPct: number | null
  premiumBuy: number | null
  premiumBuyPct: number | null
  sellBackLoss: number | null
  sellBackLossPct: number | null
  breakEvenPct: number | null
}

/** Everything the result card shows for one row. Null where the board did not give the needed side. */
export function gap(row: Row, unit: Unit, vndPerOz: number): Gap {
  const w = worldValue(vndPerOz, unit, row.k)
  const s = row.s ?? null
  const b = row.b ?? null
  return {
    kind: row.k,
    unit,
    worldValue: w,
    premiumSell: s === null ? null : s - w,
    premiumSellPct: s === null ? null : s / w - 1,
    premiumBuy: b === null ? null : b - w,
    premiumBuyPct: b === null ? null : b / w - 1,
    sellBackLoss: s === null || b === null ? null : s - b,
    sellBackLossPct: s === null || b === null ? null : 1 - b / s,
    breakEvenPct: s === null || b === null ? null : s / b - 1,
  }
}

/** VND per troy oz of gold from CoinGecko `/exchange_rates` (both rates are per BTC). */
export function vndPerOzFromRates(vndPerBtc: number, xauPerBtc: number): number {
  if (!(vndPerBtc > 0) || !(xauPerBtc > 0)) throw new Error('rates must be positive')
  return vndPerBtc / xauPerBtc
}

export interface Report {
  v: 1
  /** Observed time, UTC, minute precision: 2026-12-07T09:41Z */
  t: string
  u: Unit
  rows: Row[]
  shop?: string
  /** Geohash, 5 characters. */
  area?: string
  /** SHA-256 hex of the photo. */
  img?: string
  /** Reporter address (base58). */
  r: string
  /** Seeker Genesis Token mint, set only by the server after checking. */
  sgt?: string
}

export const MEMO_PREFIX_A = 'chenh:v1:'
export const MEMO_PREFIX_B = 'chenh:v1b:'
export const MEMO_MAX_BYTES = 600

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const GEOHASH5 = /^[0-9b-hjkmnp-z]{5}$/
const SHA256_HEX = /^[0-9a-f]{64}$/
const MINUTE_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/

/** Minute-precision UTC timestamp used in reports. */
export function toMinuteUtc(date: Date): string {
  return date.toISOString().slice(0, 16) + 'Z'
}

/** Problems with a report, as short codes; an empty list means it is valid. `r` may be absent before the server fills it. */
export function validateReport(input: unknown, opts: { requireReporter?: boolean } = {}): string[] {
  const errors: string[] = []
  if (typeof input !== 'object' || input === null) return ['not-an-object']
  const r = input as Record<string, unknown>
  if (r.v !== 1) errors.push('v')
  if (typeof r.t !== 'string' || !MINUTE_UTC.test(r.t) || Number.isNaN(Date.parse(r.t))) errors.push('t')
  if (r.u !== 'luong' && r.u !== 'chi') errors.push('u')
  const unit = (r.u === 'chi' ? 'chi' : 'luong') as Unit
  if (!Array.isArray(r.rows) || r.rows.length < 1 || r.rows.length > 4) errors.push('rows')
  else {
    const seen = new Set<string>()
    r.rows.forEach((row: unknown, i: number) => {
      const x = row as Record<string, unknown>
      if (typeof x !== 'object' || x === null || !KINDS.includes(x.k as Kind)) return void errors.push(`rows.${i}.k`)
      if (seen.has(x.k as string)) errors.push(`rows.${i}.duplicate`)
      seen.add(x.k as string)
      if (x.b === undefined && x.s === undefined) errors.push(`rows.${i}.empty`)
      for (const side of ['b', 's'] as const) {
        const v = x[side]
        if (v === undefined) continue
        if (typeof v !== 'number' || !Number.isInteger(v) || v < RANGE_VND[unit].min || v > RANGE_VND[unit].max)
          errors.push(`rows.${i}.${side}`)
      }
      if (typeof x.b === 'number' && typeof x.s === 'number' && x.b > x.s) errors.push(`rows.${i}.b>s`)
      for (const key of Object.keys(x)) if (!['k', 'b', 's'].includes(key)) errors.push(`rows.${i}.${key}:unknown`)
    })
  }
  if (r.shop !== undefined && (typeof r.shop !== 'string' || r.shop.trim().length === 0 || [...r.shop].length > 40))
    errors.push('shop')
  if (r.area !== undefined && (typeof r.area !== 'string' || !GEOHASH5.test(r.area))) errors.push('area')
  if (r.img !== undefined && (typeof r.img !== 'string' || !SHA256_HEX.test(r.img))) errors.push('img')
  if (r.r !== undefined ? typeof r.r !== 'string' || !BASE58.test(r.r) : opts.requireReporter) errors.push('r')
  if (r.sgt !== undefined && (typeof r.sgt !== 'string' || !BASE58.test(r.sgt))) errors.push('sgt')
  for (const key of Object.keys(r))
    if (!['v', 't', 'u', 'rows', 'shop', 'area', 'img', 'r', 'sgt'].includes(key)) errors.push(`${key}:unknown`)
  return errors
}

/** Canonical JSON: fixed key order, absent keys left out, no spaces. The bytes a reporter signs. */
export function canonicalReport(report: Report): string {
  const rows = report.rows.map((row) => {
    const o: Record<string, unknown> = { k: row.k }
    if (row.b !== undefined) o.b = row.b
    if (row.s !== undefined) o.s = row.s
    return o
  })
  const o: Record<string, unknown> = { v: report.v, t: report.t, u: report.u, rows }
  if (report.shop !== undefined) o.shop = report.shop
  if (report.area !== undefined) o.area = report.area
  if (report.img !== undefined) o.img = report.img
  o.r = report.r
  if (report.sgt !== undefined) o.sgt = report.sgt
  return JSON.stringify(o)
}

/** UTF-8 byte length without TextEncoder, so it runs anywhere. */
export function utf8Length(text: string): number {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
  }
  return n
}

export function memoForPathA(report: Report): string {
  return MEMO_PREFIX_A + canonicalReport(report)
}

export function memoForPathB(report: Report, signatureBase58: string): string {
  return MEMO_PREFIX_B + canonicalReport(report) + ':' + signatureBase58
}

export type ParsedMemo = { path: 'A'; report: Report } | { path: 'B'; report: Report; signature: string }

/** Reads a Chênh memo back. Returns null for anything that is not a valid v1 report. */
export function parseMemo(memo: string): ParsedMemo | null {
  let path: 'A' | 'B'
  let body: string
  let signature = ''
  if (memo.startsWith(MEMO_PREFIX_B)) {
    path = 'B'
    const rest = memo.slice(MEMO_PREFIX_B.length)
    const cut = rest.lastIndexOf(':')
    if (cut < 0) return null
    body = rest.slice(0, cut)
    signature = rest.slice(cut + 1)
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) return null
  } else if (memo.startsWith(MEMO_PREFIX_A)) {
    path = 'A'
    body = memo.slice(MEMO_PREFIX_A.length)
  } else return null
  let report: Report
  try {
    report = JSON.parse(body)
  } catch {
    return null
  }
  if (validateReport(report, { requireReporter: true }).length) return null
  if (canonicalReport(report) !== body) return null
  return path === 'A' ? { path, report } : { path, report, signature }
}
