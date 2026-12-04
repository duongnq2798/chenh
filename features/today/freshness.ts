/**
 * How old a CoinGecko-derived value is, and what the screen may still show (DESIGN §9):
 * - fresh: under 10 minutes
 * - stale: 10 minutes to 24 hours (shown with its age and a refresh hint)
 * - expired: 24 hours or more, or no valid time at all: never shown (CoinGecko API Terms §6.1)
 * Pure functions: `now` is a parameter so tests do not depend on the clock.
 */
import type { I18nKey } from '@/lib/i18n'

export const STALE_AFTER_MS = 10 * 60_000
export const EXPIRE_AFTER_MS = 24 * 3_600_000
/** Boards: "stale" (`fetchedAt` over 2 min) only adds a pull-to-refresh hint. */
export const FEED_STALE_AFTER_MS = 2 * 60_000

export type Freshness = 'fresh' | 'stale' | 'expired'

/** Milliseconds since an ISO time, or null when the time cannot be read. A time in the future counts as 0. */
export function ageMs(iso: string | null | undefined, now: number): number | null {
  if (typeof iso !== 'string') return null
  const at = Date.parse(iso)
  if (Number.isNaN(at)) return null
  return Math.max(0, now - at)
}

export function freshness(iso: string | null | undefined, now: number): Freshness {
  const age = ageMs(iso, now)
  if (age === null || age >= EXPIRE_AFTER_MS) return 'expired'
  return age >= STALE_AFTER_MS ? 'stale' : 'fresh'
}

/** True while a CoinGecko-derived value may still be shown (under 24 h). */
export function isShowable(iso: string | null | undefined, now: number): boolean {
  return freshness(iso, now) !== 'expired'
}

/** "just now", "23 min ago", "5 h ago", "2 d ago" as an i18n key plus its count. */
export function ageCopy(ms: number): { key: I18nKey; n: number } {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return { key: 'age.justNow', n: 0 }
  if (min < 60) return { key: 'age.minutes', n: min }
  const h = Math.floor(min / 60)
  if (h < 24) return { key: 'age.hours', n: h }
  return { key: 'age.days', n: Math.floor(h / 24) }
}
