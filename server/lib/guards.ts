/** Checks shared by the report routes. */
import { ApiError } from './api'
import { countToday, DAILY_LIMIT, GLOBAL_DAILY_LIMIT, noteSent, scanChain } from './feed'
import { sgtMints } from './seeker'
import { verifyToken, type Session } from './tokens'

export function requireSession(token: unknown): string {
  const t = verifyToken<Session>('session', token)
  if (!t.ok) throw new ApiError(401, `session-${t.reason}`, 'Sign in again')
  return t.payload.address
}

/**
 * At most DAILY_LIMIT reports per reporter and GLOBAL_DAILY_LIMIT in total per UTC+7 day, counted from the chain.
 * With `reserve` (the signature about to be sent), the send is counted in the same synchronous step as the check,
 * so concurrent requests on one instance cannot all pass the check before any of them is counted.
 */
export async function checkDailyLimit(address: string, reserve?: string) {
  let items
  try {
    items = (await scanChain()).items
  } catch {
    throw new ApiError(503, 'limit-check-unavailable', "Could not read today's reports from devnet; try again shortly")
  }
  const now = Date.now()
  if (countToday(items, address, now) >= DAILY_LIMIT)
    throw new ApiError(429, 'daily-limit', `At most ${DAILY_LIMIT} reports per address per day`)
  if (countToday(items, null, now) >= GLOBAL_DAILY_LIMIT)
    throw new ApiError(429, 'global-daily-limit', 'The free report budget for today is used up; try again tomorrow')
  if (reserve) noteSent(reserve, address, now)
}

/** First SGT mint the address holds, or undefined. `check` says whether mainnet answered. */
export async function sgtFor(address: string): Promise<{ mint?: string; check: 'ok' | 'unavailable' }> {
  try {
    const mints = await sgtMints(address)
    return { mint: mints[0], check: 'ok' }
  } catch (e) {
    console.error('sgt lookup failed:', e instanceof Error ? e.message : 'unknown')
    return { check: 'unavailable' }
  }
}
