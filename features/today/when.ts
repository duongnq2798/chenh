/** Time words shared by Today, Result and Boards: both clocks and the age, from one ISO time. */
import type { I18nKey, I18nParams } from '@/lib/i18n'
import { dualTime } from '@/utils/time'
import { ageCopy, ageMs } from './freshness'

type T = (key: I18nKey, params?: I18nParams) => string

export interface WhenWords {
  /** "09:41" */
  utc: string
  /** "16:41" */
  local: string
  /** "UTC+7" */
  offset: string
  /** "23 min ago" */
  age: string
  /** "2026-12-07" (UTC day) */
  day: string
}

/** Null when the time cannot be read. */
export function whenWords(iso: string | null | undefined, now: number, t: T): WhenWords | null {
  if (typeof iso !== 'string') return null
  const ms = Date.parse(iso)
  const age = ageMs(iso, now)
  if (Number.isNaN(ms) || age === null) return null
  const d = new Date(ms)
  const both = dualTime(d)
  const a = ageCopy(age)
  return {
    utc: both.utc,
    local: both.local,
    offset: both.offset,
    age: t(a.key, { n: a.n }),
    day: d.toISOString().slice(0, 10),
  }
}
