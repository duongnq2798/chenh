/**
 * Pure pieces of the Result screen (DESIGN §9.4): which row leads, which number is "the one number",
 * USD formatting for Gold on Solana, authority states and the reserve-to-lượng ratio.
 * All maths on board rows goes through shared/gold.ts gap(); nothing here invents a value.
 */
import { gap, OZ_PER_LUONG, ozPerUnit, PURITY, type Gap, type Kind, type Row, type Unit } from '@/shared/gold'
import { formatVndCompact, groupDigits, NBSP } from '@/lib/format'
import type { Lang } from '@/lib/i18n'

/** The row Result leads with: the chosen kind when the board has it, else the first row. */
export function pickRow(rows: readonly Row[], kind: Kind | null): Row | null {
  if (kind) {
    const hit = rows.find((r) => r.k === kind)
    if (hit) return hit
  }
  return rows[0] ?? null
}

export interface Headline {
  /** sell: premiumSell (what you pay above world gold). buy: premiumBuy, when the board gave only Mua vào. */
  mode: 'sell' | 'buy'
  amount: number
  pct: number
}

export function headline(g: Gap): Headline | null {
  if (g.premiumSell !== null && g.premiumSellPct !== null)
    return { mode: 'sell', amount: g.premiumSell, pct: g.premiumSellPct }
  if (g.premiumBuy !== null && g.premiumBuyPct !== null)
    return { mode: 'buy', amount: g.premiumBuy, pct: g.premiumBuyPct }
  return null
}

/** gap() for every row, keyed by kind, from the live VND per troy oz. */
export function gaps(rows: readonly Row[], unit: Unit, vndPerOz: number): Map<Kind, Gap> {
  return new Map(rows.map((r) => [r.k, gap(r, unit, vndPerOz)]))
}

/** "1.205653" / "1,205653" (per lượng), "0.1205653" (per chỉ): the oz factor as written in the formula. */
export function ozFactorText(unit: Unit, lang: Lang): string {
  const text = unit === 'luong' ? ozPerUnit(unit).toFixed(6) : ozPerUnit(unit).toFixed(7)
  return lang === 'vi' ? text.replace('.', ',') : text
}

export function purityText(kind: Kind, lang: Lang): string {
  const text = String(PURITY[kind])
  return lang === 'vi' ? text.replace('.', ',') : text
}

// USD (Gold on Solana), DESIGN §7: "$3,734" (en), "3.734 US$" (vi); whole dollars from $100 up.

export function formatUsd(n: number, lang: Lang): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  let body: string
  if (abs >= 100) body = groupDigits(abs, lang)
  else {
    const [int, frac] = abs.toFixed(2).split('.')
    body = `${groupDigits(Number(int), lang)}${lang === 'vi' ? ',' : '.'}${frac}`
  }
  return lang === 'vi' ? `${sign}${body}${NBSP}US$` : `${sign}$${body}`
}

/** "$128.2K" (en), "128,2 nghìn US$" (vi). */
export function formatUsdCompact(n: number, lang: Lang): string {
  const body = formatVndCompact(n, lang)
  return lang === 'vi' ? `${body}${NBSP}US$` : body.startsWith('−') ? `−$${body.slice(1)}` : `$${body}`
}

export type AuthorityState = 'none' | 'set' | 'unknown'

/**
 * The server sends true/false from GeckoTerminal token info ("yes"/"no"), null when it could not tell.
 * The contract also allows an address string (set). Anything else is unknown, never guessed.
 */
export function authorityState(v: unknown): AuthorityState {
  if (v === true || v === 'yes') return 'set'
  if (v === false || v === 'no') return 'none'
  if (typeof v === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) return 'set'
  return 'unknown'
}

/**
 * How many lượng of world gold the token's reported reserve is worth: reserveUsd ÷ (USD per oz × 1.205653).
 * A plain ratio, labelled as computed; null when an input is missing.
 */
export function reserveInLuong(reserveUsd: number | null | undefined, usdPerOz: number | null | undefined) {
  if (typeof reserveUsd !== 'number' || !Number.isFinite(reserveUsd) || reserveUsd <= 0) return null
  if (typeof usdPerOz !== 'number' || !Number.isFinite(usdPerOz) || usdPerOz <= 0) return null
  return reserveUsd / (usdPerOz * OZ_PER_LUONG)
}

/** "27" from 10 up, "3.4" / "3,4" below 10, "<0.1" / "<0,1" when tiny. */
export function ratioText(n: number, lang: Lang): string {
  const dec = lang === 'vi' ? ',' : '.'
  if (n < 0.1) return `<0${dec}1`
  if (n >= 10) return groupDigits(n, lang)
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', dec)
}
