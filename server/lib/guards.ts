/** Checks shared by the report routes. */
import { ApiError } from './api'
import { onClearCache } from './cache'
import { countToday, DAILY_LIMIT, GLOBAL_DAILY_LIMIT, noteSent, scanChain, type ChainItem } from './feed'
import { sgtMints } from './seeker'
import { vnDay } from './solana'
import { verifyToken, type Session } from './tokens'

/**
 * The chain snapshot of the last limit check on this instance and when it was read (sends since then are in feed.ts
 * `recent`). Empty on an instance that has not run a check: a cold one, or one Vercel did not send the build to.
 */
let lastChecked: ChainItem[] = []
let lastCheckedAt = -Infinity
onClearCache(() => {
  lastChecked = []
  lastCheckedAt = -Infinity
})

/**
 * How old this instance's chain snapshot may be for the submit check. A Path A message is built with a blockhash
 * that devnet stops accepting after about 150 blocks (roughly 60-90 s), and a build always reads the chain first;
 * so on the instance that built the message the snapshot is always younger than this when the signed message comes
 * back. Older or missing means another instance built it: read the chain (cached for 30 s and shared).
 */
export const SNAPSHOT_FRESH_MS = 150_000

export function requireSession(token: unknown): string {
  const t = verifyToken<Session>('session', token)
  if (!t.ok) throw new ApiError(401, `session-${t.reason}`, 'Sign in again')
  return t.payload.address
}

/**
 * At most DAILY_LIMIT reports per reporter and GLOBAL_DAILY_LIMIT in total per UTC+7 day, counted from the chain.
 * With `reserve` (the signature about to be sent), the send is counted in the same synchronous step as the check,
 * so concurrent requests on one instance cannot all pass the check before any of them is counted.
 * Returns true when this call created the reservation (see `countAndReserve`).
 */
export async function checkDailyLimit(address: string, reserve?: string): Promise<boolean> {
  let scan
  try {
    scan = await scanChain()
  } catch {
    throw new ApiError(503, 'limit-check-unavailable', "Could not read today's reports from devnet; try again shortly")
  }
  lastChecked = scan.items
  lastCheckedAt = Date.parse(scan.fetchedAt) || Date.now()
  return countAndReserve(scan.items, address, reserve)
}

/**
 * The Path A submit check. By the time the reporter has approved in the wallet, a cold chain scan (several RPC
 * pages) would eat into the transaction's ~60-90 s blockhash lifetime, so the usual case does not wait for devnet:
 * when this instance read the chain within SNAPSHOT_FRESH_MS (on the same UTC+7 day), that snapshot plus the sends
 * noted in memory since then are counted, and `reserve` in the same synchronous step, so parallel submits on one
 * instance cannot all pass. Otherwise (a cold instance, or one that did not run the build) it reads the chain first,
 * like `checkDailyLimit`: counting only this instance's own sends would let a reporter who is already at the limit
 * through on every new instance.
 * Returns true when this call created the reservation.
 */
export async function checkDailyLimitForSubmit(address: string, reserve: string): Promise<boolean> {
  const now = Date.now()
  if (now - lastCheckedAt < SNAPSHOT_FRESH_MS && vnDay(lastCheckedAt) === vnDay(now))
    return countAndReserve(lastChecked, address, reserve)
  return checkDailyLimit(address, reserve)
}

/**
 * Counts and, with `reserve`, records the send. Returns true only when this call created the reservation: a
 * resubmitted signed transaction carries the signature of one already reserved (and maybe already on chain), and
 * the caller must not drop that earlier reservation when devnet refuses the copy ("already processed").
 */
function countAndReserve(items: ChainItem[], address: string, reserve?: string): boolean {
  const now = Date.now()
  if (countToday(items, address, now) >= DAILY_LIMIT)
    throw new ApiError(429, 'daily-limit', `At most ${DAILY_LIMIT} reports per address per day`)
  if (countToday(items, null, now) >= GLOBAL_DAILY_LIMIT)
    throw new ApiError(429, 'global-daily-limit', 'The free report budget for today is used up; try again tomorrow')
  return reserve ? noteSent(reserve, address, now) : false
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
