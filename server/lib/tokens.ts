/**
 * Stateless HMAC tokens: base64url(JSON) + "." + base64url(HMAC-SHA256(secret, kind + "." + body)).
 * `kind` separates nonce, session and build tokens so one can never stand in for another.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from './env'

export type TokenKind = 'nonce' | 'session'

const b64u = (b: Buffer | Uint8Array) => Buffer.from(b).toString('base64url')

function mac(secret: string, data: string | Uint8Array): Buffer {
  return createHmac('sha256', secret).update(data).digest()
}

export function signToken<T extends { exp: number }>(kind: TokenKind, payload: T, secret = env.hmacSecret()): string {
  const body = b64u(Buffer.from(JSON.stringify(payload), 'utf8'))
  return `${body}.${b64u(mac(secret, `${kind}.${body}`))}`
}

export type TokenResult<T> = { ok: true; payload: T } | { ok: false; reason: 'malformed' | 'bad-mac' | 'expired' }

export function verifyToken<T extends { exp: number }>(
  kind: TokenKind,
  token: unknown,
  secret = env.hmacSecret(),
  now = Date.now(),
): TokenResult<T> {
  if (typeof token !== 'string' || token.length > 4096) return { ok: false, reason: 'malformed' }
  const parts = token.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'malformed' }
  const [body, sig] = parts
  const want = mac(secret, `${kind}.${body}`)
  const got = Buffer.from(sig, 'base64url')
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, reason: 'bad-mac' }
  let payload: T
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (typeof payload?.exp !== 'number' || payload.exp <= now) return { ok: false, reason: 'expired' }
  return { ok: true, payload }
}

/** MAC over the compiled message bytes of a Path A transaction (base64url). */
export function messageMac(messageBytes: Uint8Array, secret = env.hmacSecret()): string {
  return b64u(mac(secret, Buffer.concat([Buffer.from('build.', 'utf8'), Buffer.from(messageBytes)])))
}

export function checkMessageMac(messageBytes: Uint8Array, given: unknown, secret = env.hmacSecret()): boolean {
  if (typeof given !== 'string' || given.length > 100) return false
  const want = Buffer.from(messageMac(messageBytes, secret), 'base64url')
  const got = Buffer.from(given, 'base64url')
  return got.length === want.length && timingSafeEqual(got, want)
}

export interface Session {
  address: string
  exp: number
}

export const SESSION_MS = 24 * 60 * 60_000

export function issueSession(address: string, now = Date.now(), secret?: string): string {
  return signToken<Session>('session', { address, exp: now + SESSION_MS }, secret)
}
