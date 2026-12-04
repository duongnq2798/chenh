import { generateKeyPairSigner, signBytes } from '@solana/kit'
import { createSignInMessage } from '@solana/wallet-standard-util'
import { describe, expect, it } from 'vitest'
import { issueNonce, verifyAuth } from './auth'

const SECRET = 'auth-test-secret'.padEnd(64, 'z')
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64')

async function signIn(opts: { address?: string } = {}) {
  const wallet = await generateKeyPairSigner()
  const { payload, token } = issueNonce({ host: 'chenh.example', address: opts.address, secret: SECRET })
  const message = createSignInMessage({ ...payload, address: wallet.address })
  const signature = await signBytes(wallet.keyPair.privateKey, message)
  return { wallet, payload, token, message, signature: new Uint8Array(signature) }
}

describe('nonce payload', () => {
  it('is a full SIWS payload for devnet, valid 5 minutes', () => {
    const now = Date.parse('2026-12-07T09:41:00Z')
    const { payload } = issueNonce({ host: 'chenh.example', now, secret: SECRET })
    expect(payload).toMatchObject({
      domain: 'chenh.example',
      uri: 'https://chenh.example',
      version: '1',
      chainId: 'solana:devnet',
    })
    expect(Date.parse(payload.expirationTime) - Date.parse(payload.issuedAt)).toBe(5 * 60_000)
    expect(payload.statement).toContain(payload.nonce)
  })
})

describe('verifyAuth', () => {
  it('accepts a SIWS sign-in by a generated keypair', async () => {
    const s = await signIn()
    const r = verifyAuth(
      { token: s.token, address: s.wallet.address, signedMessage: b64(s.message), signature: b64(s.signature) },
      { secret: SECRET },
    )
    expect(r).toEqual({ ok: true, address: s.wallet.address, method: 'siws' })
  })

  it('accepts message || signature as returned by some signMessages', async () => {
    const s = await signIn()
    const joined = new Uint8Array([...s.message, ...s.signature])
    const r = verifyAuth(
      { token: s.token, address: s.wallet.address, signedMessage: b64(joined), signature: b64(s.signature) },
      { secret: SECRET },
    )
    expect(r.ok).toBe(true)
  })

  it('accepts a plain signMessages over the exact issued statement', async () => {
    const wallet = await generateKeyPairSigner()
    const { payload, token } = issueNonce({ host: 'chenh.example', secret: SECRET })
    const msg = new TextEncoder().encode(payload.statement)
    const sig = new Uint8Array(await signBytes(wallet.keyPair.privateKey, msg))
    const r = verifyAuth(
      { token, address: wallet.address, signedMessage: b64(msg), signature: b64(sig) },
      { secret: SECRET },
    )
    expect(r).toEqual({ ok: true, address: wallet.address, method: 'message' })
  })

  it('rejects a signature claimed for another address', async () => {
    const s = await signIn()
    const other = await generateKeyPairSigner()
    const r = verifyAuth(
      { token: s.token, address: other.address, signedMessage: b64(s.message), signature: b64(s.signature) },
      { secret: SECRET },
    )
    expect(r.ok).toBe(false)
  })

  it('rejects a message that differs from the issued payload', async () => {
    const s = await signIn()
    const wrong = createSignInMessage({ ...s.payload, address: s.wallet.address, nonce: 'deadbeef' })
    const sig = new Uint8Array(await signBytes(s.wallet.keyPair.privateKey, wrong))
    const r = verifyAuth(
      { token: s.token, address: s.wallet.address, signedMessage: b64(wrong), signature: b64(sig) },
      { secret: SECRET },
    )
    expect(r.ok).toBe(false)
  })

  it('rejects an expired or forged token', async () => {
    const s = await signIn()
    const body = {
      token: s.token,
      address: s.wallet.address,
      signedMessage: b64(s.message),
      signature: b64(s.signature),
    }
    expect(verifyAuth(body, { secret: SECRET, now: Date.now() + 6 * 60_000 })).toMatchObject({
      ok: false,
      code: 'nonce-expired',
    })
    expect(verifyAuth(body, { secret: 'another-secret'.padEnd(64, 'q') })).toMatchObject({
      ok: false,
      code: 'nonce-bad-mac',
    })
  })

  it('binds the address when the nonce was requested for one', async () => {
    const a = await generateKeyPairSigner()
    const s = await signIn({ address: a.address })
    const r = verifyAuth(
      { token: s.token, address: s.wallet.address, signedMessage: b64(s.message), signature: b64(s.signature) },
      { secret: SECRET },
    )
    expect(r).toMatchObject({ ok: false, code: 'address-mismatch' })
  })
})
