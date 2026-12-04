/**
 * The signed-in session, pure parts. The server's session token is base64url(JSON { address, exp }) + "." + HMAC
 * (server/lib/tokens.ts); the app reads `exp` from it to know when to sign in again, and never trusts it for
 * anything else (the server checks the HMAC on every report call).
 */
import { decode as decodeBase64 } from 'js-base64'
import type { AuthSession } from '@/lib/api'

export type SeekerCheck = 'ok' | 'unavailable'

export interface StoredSession {
  session: string
  address: string
  /** Seeker Genesis Token mint, as the server found it on mainnet; null = none found (or not checked). */
  sgt: { mint: string } | null
  skr: string | null
  /** 'unavailable' when mainnet did not answer at sign-in: then "no SGT" is not known, only unchecked. */
  seekerCheck: SeekerCheck
  /** ms since epoch, from the token. */
  exp: number
}

/** Treat a session as over a minute before it really expires, so a report never races the deadline. */
export const SESSION_MARGIN_MS = 60_000
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/** { address, exp } from a session token, or null when it is not one. */
export function decodeSessionToken(token: string): { address: string; exp: number } | null {
  if (typeof token !== 'string' || token.length > 4096) return null
  const parts = token.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null
  try {
    const payload = JSON.parse(decodeBase64(parts[0])) as unknown
    if (typeof payload !== 'object' || payload === null) return null
    const { address, exp } = payload as { address?: unknown; exp?: unknown }
    if (typeof address !== 'string' || !BASE58.test(address)) return null
    if (typeof exp !== 'number' || !Number.isFinite(exp)) return null
    return { address, exp }
  } catch {
    return null
  }
}

export function isSessionValid(
  s: StoredSession | null | undefined,
  now = Date.now(),
  marginMs = SESSION_MARGIN_MS,
): s is StoredSession {
  return Boolean(s && s.exp - marginMs > now)
}

/** ms until the session should be treated as expired (0 when it already is). */
export function msUntilExpiry(s: StoredSession | null | undefined, now = Date.now(), marginMs = SESSION_MARGIN_MS) {
  return s ? Math.max(0, s.exp - marginMs - now) : 0
}

/** Turns the /api/auth/verify answer into what the app keeps. Throws when the token does not match the answer. */
export function sessionFromVerify(res: AuthSession & { seekerCheck?: unknown }): StoredSession {
  const decoded = decodeSessionToken(res.session)
  if (!decoded) throw new Error('The server sent a session token the app cannot read')
  if (decoded.address !== res.address) throw new Error('The session token is for a different address')
  return {
    session: res.session,
    address: res.address,
    sgt: res.sgt && typeof res.sgt.mint === 'string' ? { mint: res.sgt.mint } : null,
    skr: typeof res.skr === 'string' && res.skr ? res.skr : null,
    seekerCheck: res.seekerCheck === 'unavailable' ? 'unavailable' : 'ok',
    exp: decoded.exp,
  }
}

/** Reads what was stored; anything malformed or expired is dropped. */
export function parseStoredSession(raw: string | null | undefined, now = Date.now()): StoredSession | null {
  if (!raw) return null
  let o: unknown
  try {
    o = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof o !== 'object' || o === null) return null
  const v = o as Record<string, unknown>
  if (typeof v.session !== 'string' || typeof v.address !== 'string') return null
  const decoded = decodeSessionToken(v.session)
  if (!decoded || decoded.address !== v.address) return null
  const sgt = v.sgt as { mint?: unknown } | null | undefined
  const s: StoredSession = {
    session: v.session,
    address: v.address,
    sgt: sgt && typeof sgt.mint === 'string' ? { mint: sgt.mint } : null,
    skr: typeof v.skr === 'string' && v.skr ? v.skr : null,
    seekerCheck: v.seekerCheck === 'unavailable' ? 'unavailable' : 'ok',
    exp: decoded.exp,
  }
  return isSessionValid(s, now) ? s : null
}

/** The honest Seeker line: verified only when the server found an SGT. */
export type SeekerState = 'verified' | 'none' | 'unchecked'

export function seekerState(s: Pick<StoredSession, 'sgt' | 'seekerCheck'> | null | undefined): SeekerState {
  if (s?.sgt) return 'verified'
  if (s?.seekerCheck === 'unavailable') return 'unchecked'
  return 'none'
}
