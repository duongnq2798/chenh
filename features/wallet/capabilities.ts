/**
 * Which signing path a wallet can take (docs/CONTRACT.md "Signing paths"):
 * Path A needs `solana:signTransactions` and v0 transactions; Path B (signMessages) is mandatory in MWA.
 * Wallets that report nothing (MWA 1.x style) get Path A tried first, with a fallback on a not-supported error.
 */
export type SignPath = 'A' | 'B'

/** The part of Seeker Connect's SeekerWalletCapabilities this decision reads. */
export interface CapabilitiesLike {
  features?: readonly string[] | null
  supportedTransactionVersions?: readonly (string | number)[] | null
}

export const FEATURE_SIGN_TRANSACTIONS = 'solana:signTransactions'
export const FEATURE_SIGN_IN = 'solana:signInWithSolana'

function supportsV0(versions: readonly (string | number)[] | null | undefined): boolean | null {
  if (!versions || versions.length === 0) return null
  return versions.some((v) => v === 0 || v === '0' || v === 'v0')
}

/**
 * 'A' when the wallet says it signs v0 transactions, 'B' when it says it cannot,
 * and 'A' (to be confirmed by trying) when it says nothing.
 */
export function choosePath(caps: CapabilitiesLike | null | undefined): SignPath {
  if (!caps) return 'A'
  const features = caps.features ?? []
  const v0 = supportsV0(caps.supportedTransactionVersions)
  if (v0 === false) return 'B'
  if (features.includes(FEATURE_SIGN_TRANSACTIONS)) return 'A'
  // A wallet that lists optional features but not signTransactions does not have it.
  return features.length > 0 ? 'B' : 'A'
}

/** Whether a not-supported error on Path A should fall back to Path B (always true: B is mandatory in MWA). */
export function fallbackPath(from: SignPath): SignPath | null {
  return from === 'A' ? 'B' : null
}
