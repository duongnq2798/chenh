/**
 * Sorts whatever a wallet call threw into the few outcomes the UI treats differently.
 * Seeker Connect rejects with SeekerConnectError { code } (see the seeker-connect skill); misuse is a plain Error.
 * Duck-typed on `code` so this file stays pure (no native module import) and testable.
 */
export type WalletErrorKind =
  /** The person said no (or closed the wallet sheet): nothing was signed. */
  | 'declined'
  /** The wallet cannot do this request (no SIWS, no signTransactions, …): try the other path. */
  | 'not-supported'
  /** No Mobile Wallet Adapter wallet on this phone. */
  | 'no-wallet'
  /** The native module is missing: a development client built before the package was added. */
  | 'not-configured'
  /** The wallet did not answer the launch (timeout, wrong device). */
  | 'unreachable'
  /** The session dropped before an answer; nothing to retry automatically. */
  | 'session-closed'
  | 'error'

export interface WalletErrorInfo {
  kind: WalletErrorKind
  /** The SDK's code, or 'wallet-error' for a plain Error. */
  code: string
  message: string
}

const NOT_SUPPORTED = /not[\s_-]?supported|unsupported|method not found|-32601|not implemented|no support/i

export function classifyWalletError(error: unknown): WalletErrorInfo {
  const code =
    error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : 'wallet-error'
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : String(error ?? '')

  switch (code) {
    case 'request-declined':
    case 'authorization-declined':
    case 'cancelled':
      return { kind: 'declined', code, message }
    case 'no-wallet-found':
      return { kind: 'no-wallet', code, message }
    case 'not-configured':
      return { kind: 'not-configured', code, message }
    case 'association-failed':
      return { kind: 'unreachable', code, message }
    case 'session-closed':
      return { kind: 'session-closed', code, message }
  }
  if (NOT_SUPPORTED.test(message)) return { kind: 'not-supported', code, message }
  return { kind: 'error', code, message }
}

export function isWalletDecline(error: unknown): boolean {
  return classifyWalletError(error).kind === 'declined'
}
