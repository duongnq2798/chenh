/**
 * Times on receipts: 24-hour, always UTC plus the phone's local time (DESIGN §7).
 * Pure functions; the local offset is a parameter so tests do not depend on the machine's zone.
 */
import { MINUS } from '@/lib/format'

const pad = (n: number) => String(n).padStart(2, '0')

/** Minutes east of UTC for this phone at `date` (UTC+7 -> 420). */
export function localOffsetMinutes(date: Date): number {
  return -date.getTimezoneOffset()
}

function shifted(date: Date, offsetMinutes: number): Date {
  return new Date(date.getTime() + offsetMinutes * 60_000)
}

/** "09:41" (or "09:41:13" with seconds) at the given offset; 0 = UTC. */
export function clockAt(date: Date, offsetMinutes = 0, opts: { seconds?: boolean } = {}): string {
  const d = shifted(date, offsetMinutes)
  const hm = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
  return opts.seconds ? `${hm}:${pad(d.getUTCSeconds())}` : hm
}

/** "UTC+7", "UTC+5:30", "UTC−3" (U+2212), "UTC" for zero. */
export function utcOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return 'UTC'
  const sign = offsetMinutes > 0 ? '+' : MINUS
  const abs = Math.abs(offsetMinutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `UTC${sign}${h}${m ? `:${pad(m)}` : ''}`
}

/** "2026-12-07" in UTC. */
export function utcDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export interface DualTime {
  utc: string
  local: string
  offset: string
  /** True when the local day differs from the UTC day (shown next to the local time). */
  dayDiffers: boolean
}

/** Both clocks for one instant, ready for a receipt line. */
export function dualTime(date: Date, offsetMinutes = localOffsetMinutes(date), opts: { seconds?: boolean } = {}) {
  const local = shifted(date, offsetMinutes)
  const result: DualTime = {
    utc: clockAt(date, 0, opts),
    local: clockAt(date, offsetMinutes, opts),
    offset: utcOffsetLabel(offsetMinutes),
    dayDiffers: local.getUTCDate() !== date.getUTCDate(),
  }
  return result
}

/** Report time "2026-12-07T09:41Z" -> Date, or null when it is not a valid minute-precision UTC time. */
export function parseReportTime(t: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(t)) return null
  const ms = Date.parse(t)
  return Number.isNaN(ms) ? null : new Date(ms)
}
