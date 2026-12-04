import { encodeURI as base64url } from 'js-base64'
import { describe, expect, it, vi } from 'vitest'
import type { AuthNonce } from '@/lib/api'
import {
  decodeSessionToken,
  isSessionValid,
  msUntilExpiry,
  parseStoredSession,
  seekerState,
  sessionFromVerify,
  SESSION_MARGIN_MS,
} from './session'
import { signInWithWallet, type SignInApi, type SignInWallet } from './sign-in'

const ADDR = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const OTHER = '11111111111111111111111111111111'
const NOW = Date.UTC(2026, 11, 5, 9, 0)
const DAY = 24 * 3_600_000

/** Same shape as server/lib/tokens.ts: base64url(JSON) + "." + mac (the app never checks the mac). */
function token(payload: unknown) {
  return `${base64url(JSON.stringify(payload))}.bWFj`
}

describe('session token', () => {
  it('reads address and exp', () => {
    expect(decodeSessionToken(token({ address: ADDR, exp: NOW + DAY }))).toEqual({ address: ADDR, exp: NOW + DAY })
  })

  it('rejects anything else', () => {
    expect(decodeSessionToken('')).toBeNull()
    expect(decodeSessionToken('abc')).toBeNull()
    expect(decodeSessionToken(`${base64url('not json')}.x`)).toBeNull()
    expect(decodeSessionToken(token({ address: 'nope', exp: 1 }))).toBeNull()
    expect(decodeSessionToken(token({ address: ADDR, exp: '1' }))).toBeNull()
    expect(decodeSessionToken(`${token({ address: ADDR, exp: 1 })}.extra`)).toBeNull()
  })
})

describe('session expiry', () => {
  const s = { session: 't', address: ADDR, sgt: null, skr: null, seekerCheck: 'ok' as const, exp: NOW + DAY }

  it('is valid until a minute before exp', () => {
    expect(isSessionValid(s, NOW)).toBe(true)
    expect(isSessionValid(s, NOW + DAY - SESSION_MARGIN_MS - 1)).toBe(true)
    expect(isSessionValid(s, NOW + DAY - SESSION_MARGIN_MS)).toBe(false)
    expect(isSessionValid(null, NOW)).toBe(false)
    expect(msUntilExpiry(s, NOW)).toBe(DAY - SESSION_MARGIN_MS)
    expect(msUntilExpiry(s, NOW + 2 * DAY)).toBe(0)
  })

  it('drops stored sessions that are expired, malformed or tampered', () => {
    const good = {
      session: token({ address: ADDR, exp: NOW + DAY }),
      address: ADDR,
      sgt: { mint: OTHER },
      skr: 'lan.skr',
    }
    expect(parseStoredSession(JSON.stringify(good), NOW)).toMatchObject({
      address: ADDR,
      exp: NOW + DAY,
      skr: 'lan.skr',
    })
    expect(parseStoredSession(JSON.stringify(good), NOW + DAY)).toBeNull()
    expect(parseStoredSession(JSON.stringify({ ...good, address: OTHER }), NOW)).toBeNull()
    expect(parseStoredSession('{', NOW)).toBeNull()
    expect(parseStoredSession(null, NOW)).toBeNull()
  })
})

describe('sessionFromVerify', () => {
  it('keeps the server answer and the token expiry', () => {
    const s = sessionFromVerify({
      session: token({ address: ADDR, exp: NOW + DAY }),
      address: ADDR,
      sgt: null,
      skr: null,
      seekerCheck: 'unavailable',
    })
    expect(s).toMatchObject({ address: ADDR, sgt: null, skr: null, seekerCheck: 'unavailable', exp: NOW + DAY })
  })

  it('refuses a token for another address', () => {
    expect(() =>
      sessionFromVerify({ session: token({ address: OTHER, exp: NOW + DAY }), address: ADDR, sgt: null, skr: null }),
    ).toThrow()
  })

  it('says Verified Seeker only with an SGT', () => {
    expect(seekerState({ sgt: { mint: OTHER }, seekerCheck: 'ok' })).toBe('verified')
    expect(seekerState({ sgt: null, seekerCheck: 'ok' })).toBe('none')
    expect(seekerState({ sgt: null, seekerCheck: 'unavailable' })).toBe('unchecked')
    expect(seekerState(null)).toBe('none')
  })
})

describe('signInWithWallet', () => {
  const nonce = (address?: string): AuthNonce => ({
    payload: {
      domain: 'chenh-api.vercel.app',
      ...(address ? { address } : {}),
      statement: 'Sign in to Chênh (chenh-api.vercel.app) to sign gold board reports. Code: abc',
      uri: 'https://chenh-api.vercel.app',
      version: '1',
      chainId: 'solana:devnet',
      nonce: 'abc',
    },
    token: `nonce-token-${address ?? 'any'}`,
  })
  const verified = { session: token({ address: ADDR, exp: NOW + DAY }), address: ADDR, sgt: null, skr: null }

  function makeApi(): SignInApi & { authNonce: ReturnType<typeof vi.fn>; authVerify: ReturnType<typeof vi.fn> } {
    return {
      authNonce: vi.fn(async (address?: string) => nonce(address)),
      authVerify: vi.fn(async () => verified),
    }
  }

  it('SIWS: one wallet call, base64 proof to verify', async () => {
    const api = makeApi()
    const signedMessage = new Uint8Array([1, 2, 3])
    const signature = new Uint8Array(64).fill(9)
    const wallet: SignInWallet = {
      signIn: vi.fn(async () => ({ address: ADDR, signedMessage, signature })),
      connect: vi.fn(),
      signMessages: vi.fn(),
    }
    const steps: string[] = []
    const r = await signInWithWallet(wallet, api, { onStep: (s) => steps.push(s) })
    expect(r.method).toBe('siws')
    expect(r.session.address).toBe(ADDR)
    expect(wallet.signIn).toHaveBeenCalledWith(nonce().payload)
    expect(api.authVerify).toHaveBeenCalledWith({
      token: 'nonce-token-any',
      address: ADDR,
      signedMessage: Buffer.from(signedMessage).toString('base64'),
      signature: Buffer.from(signature).toString('base64'),
    })
    expect(wallet.connect).not.toHaveBeenCalled()
    expect(steps).toEqual(['nonce', 'wallet', 'verify'])
  })

  it('no SIWS: connect, then signMessages over utf8(statement)', async () => {
    const api = makeApi()
    const statement = nonce().payload.statement!
    const sig = new Uint8Array(64).fill(4)
    const wallet: SignInWallet = {
      signIn: vi.fn(async () => {
        throw Object.assign(new Error('solana:signInWithSolana not supported'), { code: 'wallet-error' })
      }),
      connect: vi.fn(async () => ({ address: ADDR })),
      // An MWA 1.x style answer: message || signature.
      signMessages: vi.fn(async (payloads: Uint8Array[]) => [new Uint8Array([...payloads[0], ...sig])]),
    }
    const r = await signInWithWallet(wallet, api)
    expect(r.method).toBe('message')
    expect(wallet.signMessages).toHaveBeenCalledWith([new TextEncoder().encode(statement)], ADDR)
    expect(api.authVerify).toHaveBeenCalledWith({
      token: 'nonce-token-any',
      address: ADDR,
      signedMessage: Buffer.from(statement, 'utf8').toString('base64'),
      signature: Buffer.from(sig).toString('base64'),
    })
  })

  it('asks for a new nonce when the connected address differs from the requested one', async () => {
    const api = makeApi()
    const wallet: SignInWallet = {
      signIn: vi.fn(async () => {
        throw new Error('method not found')
      }),
      connect: vi.fn(async () => ({ address: ADDR })),
      signMessages: vi.fn(async () => [new Uint8Array(64)]),
    }
    await signInWithWallet(wallet, api, { address: OTHER })
    expect(api.authNonce).toHaveBeenNthCalledWith(1, OTHER)
    expect(api.authNonce).toHaveBeenNthCalledWith(2, ADDR)
    expect(api.authVerify.mock.calls[0][0].token).toBe(`nonce-token-${ADDR}`)
  })

  it('a decline stops sign-in without trying the fallback', async () => {
    const api = makeApi()
    const wallet: SignInWallet = {
      signIn: vi.fn(async () => {
        throw Object.assign(new Error('declined'), { code: 'authorization-declined' })
      }),
      connect: vi.fn(),
      signMessages: vi.fn(),
    }
    await expect(signInWithWallet(wallet, api)).rejects.toMatchObject({ code: 'authorization-declined' })
    expect(wallet.connect).not.toHaveBeenCalled()
    expect(api.authVerify).not.toHaveBeenCalled()
  })
})
