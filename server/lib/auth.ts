/**
 * Sign-in: the server issues the whole SIWS payload and an HMAC token binding it (5 min, no database).
 * Accepted proofs for /api/auth/verify:
 *  1. SIWS (`solana:signIn`): signedMessage is the SIWS text for the issued payload plus the address.
 *  2. Plain signMessages (wallets without SIWS): signedMessage is exactly utf8(payload.statement).
 *     The statement carries the nonce, so this proof is also bound to one issued token.
 * Replay inside the 5 min window is possible (stateless by design, see BRIEF §5.2).
 */
import { randomBytes } from 'node:crypto'
import { getBase58Encoder } from '@solana/kit'
import { verifyMessageSignature, verifySignIn } from '@solana/wallet-standard-util'
import { signToken, verifyToken } from './tokens'

export const NONCE_MS = 5 * 60_000
export const SIWS_CHAIN = 'solana:devnet'
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export interface SignInPayload {
  domain: string
  address?: string
  statement: string
  uri: string
  version: '1'
  chainId: string
  nonce: string
  issuedAt: string
  expirationTime: string
}

interface NonceToken {
  p: SignInPayload
  exp: number
}

export function statementFor(nonce: string): string {
  return `Sign in to Chênh to sign gold board reports. Code: ${nonce}`
}

export function issueNonce(opts: { host: string; proto?: string; address?: string; now?: number; secret?: string }) {
  const now = opts.now ?? Date.now()
  const nonce = randomBytes(12).toString('hex')
  const payload: SignInPayload = {
    domain: opts.host,
    ...(opts.address ? { address: opts.address } : {}),
    statement: statementFor(nonce),
    uri: `${opts.proto ?? 'https'}://${opts.host}`,
    version: '1',
    chainId: SIWS_CHAIN,
    nonce,
    issuedAt: new Date(now).toISOString(),
    expirationTime: new Date(now + NONCE_MS).toISOString(),
  }
  const token = signToken<NonceToken>('nonce', { p: payload, exp: now + NONCE_MS }, opts.secret)
  return { payload, token }
}

export type VerifyResult =
  { ok: true; address: string; method: 'siws' | 'message' } | { ok: false; code: string; message: string }

function bytesFrom(v: unknown): Uint8Array | null {
  if (typeof v !== 'string' || v.length > 4096) return null
  try {
    return new Uint8Array(Buffer.from(v, 'base64'))
  } catch {
    return null
  }
}

/** Checks the token, then the signature over the issued payload, against the key derived from `address`. */
export function verifyAuth(
  body: { token?: unknown; address?: unknown; signedMessage?: unknown; signature?: unknown },
  opts: { now?: number; secret?: string } = {},
): VerifyResult {
  const t = verifyToken<NonceToken>('nonce', body.token, opts.secret, opts.now)
  if (!t.ok) return { ok: false, code: `nonce-${t.reason}`, message: 'Sign-in code is invalid or expired; start again' }
  const issued = t.payload.p
  const address = body.address
  if (typeof address !== 'string' || !BASE58.test(address))
    return { ok: false, code: 'bad-address', message: 'address must be base58' }
  if (issued.address && issued.address !== address)
    return { ok: false, code: 'address-mismatch', message: 'Signed in with a different address than requested' }
  const publicKey = new Uint8Array(getBase58Encoder().encode(address))
  if (publicKey.length !== 32) return { ok: false, code: 'bad-address', message: 'address must be 32 bytes' }
  const signature = bytesFrom(body.signature)
  let signedMessage = bytesFrom(body.signedMessage)
  if (!signature || signature.length !== 64)
    return { ok: false, code: 'bad-signature', message: 'signature must be 64 bytes, base64' }
  if (!signedMessage || signedMessage.length === 0)
    return { ok: false, code: 'bad-message', message: 'signedMessage must be base64 bytes' }
  // Some wallets return message || signature from signMessages; accept that form too.
  if (signedMessage.length > 64 && Buffer.from(signedMessage.slice(-64)).equals(Buffer.from(signature)))
    signedMessage = signedMessage.slice(0, -64)

  const siwsOk = verifySignIn(
    { ...issued, address },
    { account: { address, publicKey, chains: [], features: [] }, signature, signedMessage },
  )
  if (siwsOk) return { ok: true, address, method: 'siws' }

  const statement = new TextEncoder().encode(issued.statement)
  if (Buffer.from(signedMessage).equals(Buffer.from(statement))) {
    const ok = verifyMessageSignature({ message: statement, signedMessage, signature, publicKey })
    if (ok) return { ok: true, address, method: 'message' }
  }
  return { ok: false, code: 'bad-signature', message: 'Signature does not match the issued sign-in message' }
}
