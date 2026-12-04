/** Checks shared by the report routes. */
import { ApiError } from './api'
import { countToday, DAILY_LIMIT, scanChain } from './feed'
import { sgtMints } from './seeker'
import { verifyToken, type Session } from './tokens'

export function requireSession(token: unknown): string {
  const t = verifyToken<Session>('session', token)
  if (!t.ok) throw new ApiError(401, `session-${t.reason}`, 'Sign in again')
  return t.payload.address
}

/** At most DAILY_LIMIT reports per reporter per UTC+7 day, counted from the chain. */
export async function checkDailyLimit(address: string) {
  let items
  try {
    items = (await scanChain()).items
  } catch {
    throw new ApiError(503, 'limit-check-unavailable', "Could not read today's reports from devnet; try again shortly")
  }
  if (countToday(items, address) >= DAILY_LIMIT)
    throw new ApiError(429, 'daily-limit', `At most ${DAILY_LIMIT} reports per address per day`)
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
