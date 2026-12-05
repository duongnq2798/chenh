/**
 * Number formatting for VND amounts and percentages, in Vietnamese and English.
 * Written by hand (no Intl) so output is the same on Hermes, Node and every device.
 * A no-break space (U+00A0) sits between a number and its unit so the two never wrap apart.
 * Negative numbers use the minus sign U+2212.
 */
import type { Lang } from './i18n'

export const NBSP = ' '
export const MINUS = '−'

function separators(lang: Lang) {
  return lang === 'vi' ? { group: '.', decimal: ',' } : { group: ',', decimal: '.' }
}

/** 135300000 -> "135.300.000" (vi) or "135,300,000" (en). Rounds to an integer. */
export function groupDigits(n: number, lang: Lang): string {
  const digits = String(Math.round(Math.abs(n)))
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separators(lang).group)
}

/** Fixed decimals with the language's decimal mark; no sign. */
function fixed(abs: number, decimals: number, lang: Lang, trimZeros: boolean): string {
  const factor = 10 ** decimals
  let text = (Math.round(abs * factor) / factor).toFixed(decimals)
  if (trimZeros && text.includes('.')) text = text.replace(/\.?0+$/, '')
  const [int, frac] = text.split('.')
  const intGrouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, separators(lang).group)
  return frac ? intGrouped + separators(lang).decimal + frac : intGrouped
}

function sign(n: number, signed: boolean): string {
  if (n < 0) return MINUS
  if (signed && n > 0) return '+'
  return ''
}

/** Full amount: "135.300.000 ₫" (vi), "135,300,000 ₫" (en), U+00A0 before ₫ (DESIGN §7). */
export function formatVnd(n: number, lang: Lang, opts: { signed?: boolean } = {}): string {
  const rounded = Math.round(n)
  const s = sign(rounded, opts.signed ?? false)
  const body = groupDigits(rounded, lang)
  return `${s}${body}${NBSP}₫`
}

/** Whole US dollars: "US$3,787" (en), "3.787 USD" (vi, U+00A0 before USD). The world quote, never a shop price. */
export function formatUsd(n: number, lang: Lang): string {
  const rounded = Math.round(n)
  const body = groupDigits(rounded, lang)
  return lang === 'vi' ? `${sign(rounded, false)}${body}${NBSP}USD` : `${sign(rounded, false)}US$${body}`
}

const COMPACT_UNITS: { size: number; vi: string; en: string }[] = [
  { size: 1e9, vi: 'tỷ', en: 'B' },
  { size: 1e6, vi: 'triệu', en: 'M' },
  { size: 1e3, vi: 'nghìn', en: 'K' },
]

/** Compact amount without the currency sign: "135,3 triệu" (vi), "135.3M" (en). One decimal at most. */
export function formatVndCompact(n: number, lang: Lang, opts: { signed?: boolean; decimals?: number } = {}): string {
  const decimals = opts.decimals ?? 1
  const abs = Math.abs(n)
  const factor = 10 ** decimals
  for (let i = 0; i < COMPACT_UNITS.length; i++) {
    const unit = COMPACT_UNITS[i]
    if (abs < unit.size) continue
    let scaled = Math.round((abs / unit.size) * factor) / factor
    let label = unit
    // 999.96M rounds to 1000.0M: move up to the next unit.
    if (scaled >= 1000 && i > 0) {
      label = COMPACT_UNITS[i - 1]
      scaled = Math.round((abs / label.size) * factor) / factor
    }
    const roundedSigned = n < 0 ? -scaled : scaled
    const body = fixed(scaled, decimals, lang, true)
    const s = sign(roundedSigned, opts.signed ?? false)
    return lang === 'vi' ? `${s}${body}${NBSP}${label.vi}` : `${s}${body}${label.en}`
  }
  const rounded = Math.round(n)
  return sign(rounded, opts.signed ?? false) + groupDigits(rounded, lang)
}

/** Signed change: "+17,1 triệu" / "+17.1M", "−4,5 triệu" / "−4.5M". Zero has no sign. */
export function formatVndDelta(n: number, lang: Lang, opts: { compact?: boolean } = {}): string {
  return opts.compact === false ? formatVnd(n, lang, { signed: true }) : formatVndCompact(n, lang, { signed: true })
}

/**
 * Percent from a fraction (0.145 -> 14.5%). Decimals default to 2 below 10% and 1 from 10% up.
 * Signed by default: "+14,5%" (vi), "+14.5%" (en). A value that rounds to zero has no sign.
 */
export function formatPct(fraction: number, lang: Lang, opts: { signed?: boolean; decimals?: 1 | 2 } = {}): string {
  const pct = fraction * 100
  const decimals = opts.decimals ?? (Math.abs(pct) < 10 ? 2 : 1)
  const factor = 10 ** decimals
  const rounded = Math.round(Math.abs(pct) * factor) / factor
  const s = rounded === 0 ? '' : sign(pct, opts.signed ?? true)
  return `${s}${fixed(rounded, decimals, lang, false)}%`
}
