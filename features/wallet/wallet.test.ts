import { describe, expect, it } from 'vitest'
import { equalBytes, fromBase58, fromBase64, signatureFromSignedMessage, toBase58, toBase64, utf8 } from './bytes'
import { choosePath, fallbackPath } from './capabilities'
import { classifyWalletError } from './wallet-errors'

const bytes = (n: number, fill = 7) => new Uint8Array(n).fill(fill)

describe('base64', () => {
  it('round-trips arbitrary bytes, padding included', () => {
    for (const len of [1, 2, 3, 64, 255, 1232]) {
      const b = Uint8Array.from({ length: len }, (_, i) => (i * 37 + 11) % 256)
      const text = toBase64(b)
      expect(text).toMatch(/^[A-Za-z0-9+/]+={0,2}$/)
      expect(equalBytes(fromBase64(text), b)).toBe(true)
    }
  })

  it('matches Node Buffer, which the server uses to decode', () => {
    const b = utf8('Chênh: vàng miếng')
    expect(toBase64(b)).toBe(Buffer.from(b).toString('base64'))
    expect(equalBytes(fromBase64(Buffer.from(b).toString('base64')), b)).toBe(true)
  })

  it('refuses text that is not standard base64', () => {
    expect(() => fromBase64('')).toThrow()
    expect(() => fromBase64('not base64!')).toThrow()
    expect(() => fromBase64('ab-_')).toThrow()
  })
})

describe('base58', () => {
  it('round-trips a 32-byte key and a 64-byte signature', () => {
    const key = fromBase58('GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1')
    expect(key.length).toBe(32)
    expect(toBase58(key)).toBe('GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1')
    const sig = bytes(64, 200)
    expect(equalBytes(fromBase58(toBase58(sig)), sig)).toBe(true)
  })
})

describe('signatureFromSignedMessage', () => {
  const message = utf8('hello')
  const sig = Uint8Array.from({ length: 64 }, (_, i) => i)

  it('takes a bare 64-byte signature as is', () => {
    expect(signatureFromSignedMessage(sig, message)).toBe(sig)
  })

  it('takes the tail of message || signature', () => {
    const joined = new Uint8Array([...message, ...sig])
    expect(equalBytes(signatureFromSignedMessage(joined, message), sig)).toBe(true)
  })

  it('refuses short answers, the wrong length and a different message', () => {
    expect(() => signatureFromSignedMessage(bytes(10), message)).toThrow()
    expect(() => signatureFromSignedMessage(new Uint8Array([...message, 1, ...sig]), message)).toThrow()
    expect(() => signatureFromSignedMessage(new Uint8Array([...utf8('HELLO'), ...sig]), message)).toThrow()
  })
})

describe('choosePath', () => {
  it('Path A when the wallet signs v0 transactions', () => {
    expect(choosePath({ features: ['solana:signTransactions'], supportedTransactionVersions: ['legacy', 0] })).toBe('A')
    expect(choosePath({ features: ['solana:signTransactions'], supportedTransactionVersions: [] })).toBe('A')
  })

  it('Path B when the wallet lists features without signTransactions', () => {
    expect(choosePath({ features: ['solana:signInWithSolana', 'solana:cloneAuthorization'] })).toBe('B')
  })

  it('Path B when the wallet cannot take v0 transactions', () => {
    expect(choosePath({ features: ['solana:signTransactions'], supportedTransactionVersions: ['legacy'] })).toBe('B')
  })

  it('tries Path A when the wallet says nothing (falls back on a not-supported error)', () => {
    expect(choosePath(null)).toBe('A')
    expect(choosePath({ features: [], supportedTransactionVersions: [] })).toBe('A')
    expect(fallbackPath('A')).toBe('B')
    expect(fallbackPath('B')).toBeNull()
  })
})

describe('classifyWalletError', () => {
  const err = (code: string, message = 'x') => Object.assign(new Error(message), { code })

  it('declines and cancels are declines', () => {
    expect(classifyWalletError(err('request-declined')).kind).toBe('declined')
    expect(classifyWalletError(err('authorization-declined')).kind).toBe('declined')
    expect(classifyWalletError(err('cancelled')).kind).toBe('declined')
  })

  it('names the device problems', () => {
    expect(classifyWalletError(err('no-wallet-found')).kind).toBe('no-wallet')
    expect(classifyWalletError(err('not-configured')).kind).toBe('not-configured')
    expect(classifyWalletError(err('association-failed')).kind).toBe('unreachable')
    expect(classifyWalletError(err('session-closed')).kind).toBe('session-closed')
  })

  it('spots not-supported in a wallet error or a plain Error', () => {
    expect(classifyWalletError(err('wallet-error', 'signTransactions is not supported')).kind).toBe('not-supported')
    expect(classifyWalletError(new Error('Method not found (-32601)')).kind).toBe('not-supported')
    expect(classifyWalletError(err('wallet-error', 'internal error')).kind).toBe('error')
    expect(classifyWalletError('boom')).toMatchObject({ kind: 'error', code: 'wallet-error' })
  })
})
