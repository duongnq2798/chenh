/**
 * Byte plumbing between the wallet (Uint8Array), the Chênh server (base64) and Solana (base58).
 * Pure and synchronous so it is unit-tested without a device.
 */
import { getBase58Decoder, getBase58Encoder } from '@solana/kit'
import { fromUint8Array, isValid, toUint8Array } from 'js-base64'

export const SIGNATURE_BYTES = 64

/** Standard base64 with padding (what the server's Buffer.from(v, 'base64') reads). */
export function toBase64(bytes: Uint8Array): string {
  return fromUint8Array(bytes)
}

/** Strict base64 -> bytes. Throws on anything that is not base64, so a bad server answer never reaches the wallet. */
export function fromBase64(text: string): Uint8Array {
  const clean = typeof text === 'string' ? text.trim() : ''
  if (!clean || !isValid(clean) || /[-_]/.test(clean)) throw new Error('Not base64')
  const bytes = toUint8Array(clean)
  if (bytes.length === 0) throw new Error('Empty base64 payload')
  return bytes
}

export function toBase58(bytes: Uint8Array): string {
  return getBase58Decoder().decode(bytes)
}

export function fromBase58(text: string): Uint8Array {
  return new Uint8Array(getBase58Encoder().encode(text))
}

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

/**
 * The 64-byte ed25519 signature from what `signMessages` returned. Wallets answer either the bare signature
 * or `message || signature` (MWA 1.x style); both end in the signature.
 */
export function signatureFromSignedMessage(signed: Uint8Array, message?: Uint8Array): Uint8Array {
  if (!(signed instanceof Uint8Array) || signed.length < SIGNATURE_BYTES)
    throw new Error('The wallet returned no signature')
  if (signed.length === SIGNATURE_BYTES) return signed
  if (message && signed.length !== message.length + SIGNATURE_BYTES)
    throw new Error('The wallet returned a signed message of an unexpected length')
  if (message && !equalBytes(signed.subarray(0, message.length), message))
    throw new Error('The wallet signed a different message')
  return signed.slice(signed.length - SIGNATURE_BYTES)
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
