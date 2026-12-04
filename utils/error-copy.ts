/**
 * One place that turns an error (server ApiError, wallet error, anything else) into a sentence key and a code.
 * Errors say what happened and what to do, with a code (DESIGN §10.1).
 */
import { isApiError } from '@/lib/api'
import type { I18nKey } from '@/lib/i18n'
import { classifyWalletError } from '@/features/wallet/wallet-errors'

export interface ErrorCopy {
  key: I18nKey
  /** Shown as "Code: …" so a person can report it. */
  code: string
}

export function errorCopy(error: unknown): ErrorCopy {
  if (isApiError(error)) {
    const code = String(error.code)
    if (code === 'network') return { key: 'error.network', code }
    if (code === 'timeout') return { key: 'error.timeout', code }
    if (code === 'bad_response') return { key: 'error.badResponse', code }
    if (code === 'not_configured') return { key: 'error.notConfigured', code }
    if (code === 'rate-limited') return { key: 'error.rateLimited', code }
    if (code === 'daily-limit') return { key: 'error.dailyLimit', code }
    if (code === 'global-daily-limit') return { key: 'error.globalDailyLimit', code }
    if (
      [
        'devnet-unavailable',
        'mainnet-unavailable',
        'seeker-check-unavailable',
        'limit-check-unavailable',
        'upstream',
      ].includes(code)
    )
      return { key: 'error.serviceUnavailable', code }
    if (['tampered', 'bad-tx', 'unsigned', 'address-mismatch'].includes(code))
      return { key: 'error.signatureRejected', code }
    if (code === 'sgt-not-held') return { key: 'error.invalidReport', code }
    if (code === 'bad-report' || code === 'too-long') return { key: 'error.invalidReport', code }
    if (code.startsWith('nonce-')) return { key: 'session.nonceExpired', code }
    if (code.startsWith('session-') || error.status === 401) return { key: 'error.sessionExpired', code }
    if (code === 'send-failed' || code === 'tx-failed') return { key: 'sign.sendFailed', code }
    if (code === 'not-confirmed') return { key: 'sign.pending', code }
    return { key: 'error.unknown', code }
  }
  const w = classifyWalletError(error)
  switch (w.kind) {
    case 'declined':
      return { key: 'wallet.declined', code: w.code }
    case 'no-wallet':
      return { key: 'wallet.noWallet', code: w.code }
    case 'not-configured':
      return { key: 'wallet.notConfigured', code: w.code }
    case 'unreachable':
      return { key: 'wallet.unreachable', code: w.code }
    case 'session-closed':
      return { key: 'wallet.sessionClosed', code: w.code }
    case 'not-supported':
      return { key: 'wallet.notSupported', code: w.code }
    default:
      return { key: 'wallet.error', code: w.code }
  }
}

/** True for errors that mean "sign in again" (the session token was refused). */
export function isSessionError(error: unknown): boolean {
  return isApiError(error) && (error.status === 401 || String(error.code).startsWith('session-'))
}
