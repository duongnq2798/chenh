import { describe, expect, it } from 'vitest'
import { checkMessageMac, issueSession, messageMac, signToken, verifyToken, type Session } from './tokens'

const SECRET = 'test-secret-'.padEnd(64, 'x')
const OTHER = 'other-secret'.padEnd(64, 'y')

describe('HMAC tokens', () => {
  it('round-trips a payload', () => {
    const tok = signToken('session', { address: 'abc', exp: Date.now() + 1000 }, SECRET)
    const r = verifyToken<Session>('session', tok, SECRET)
    expect(r.ok && r.payload.address).toBe('abc')
  })

  it('rejects an expired token', () => {
    const now = Date.now()
    const tok = issueSession('abc', now, SECRET)
    expect(verifyToken('session', tok, SECRET, now + 24 * 3_600_000 + 1)).toEqual({ ok: false, reason: 'expired' })
    expect(verifyToken('session', tok, SECRET, now + 23 * 3_600_000).ok).toBe(true)
  })

  it('rejects a tampered body', () => {
    const tok = signToken('session', { address: 'abc', exp: Date.now() + 60_000 }, SECRET)
    const [, sig] = tok.split('.')
    const forged = Buffer.from(JSON.stringify({ address: 'evil', exp: Date.now() + 60_000 })).toString('base64url')
    expect(verifyToken('session', `${forged}.${sig}`, SECRET)).toEqual({ ok: false, reason: 'bad-mac' })
  })

  it('rejects a tampered mac, a wrong secret and malformed input', () => {
    const tok = signToken('session', { address: 'abc', exp: Date.now() + 60_000 }, SECRET)
    const flipped = tok.slice(0, -2) + (tok.endsWith('AA') ? 'AB' : 'AA')
    expect(verifyToken('session', flipped, SECRET).ok).toBe(false)
    expect(verifyToken('session', tok, OTHER).ok).toBe(false)
    expect(verifyToken('session', 'nope', SECRET)).toEqual({ ok: false, reason: 'malformed' })
    expect(verifyToken('session', 42, SECRET)).toEqual({ ok: false, reason: 'malformed' })
  })

  it('does not accept a nonce token as a session token', () => {
    const tok = signToken('nonce', { address: 'abc', exp: Date.now() + 60_000 }, SECRET)
    expect(verifyToken('session', tok, SECRET)).toEqual({ ok: false, reason: 'bad-mac' })
  })

  it('macs message bytes and rejects any change', () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const mac = messageMac(bytes, SECRET)
    expect(checkMessageMac(bytes, mac, SECRET)).toBe(true)
    expect(checkMessageMac(new Uint8Array([1, 2, 3, 5]), mac, SECRET)).toBe(false)
    expect(checkMessageMac(bytes, mac, OTHER)).toBe(false)
    expect(checkMessageMac(bytes, undefined, SECRET)).toBe(false)
  })
})
