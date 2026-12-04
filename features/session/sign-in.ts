/**
 * Connect and sign in, in one wallet approval when the wallet supports SIWS (BRIEF §5.2 flow 1):
 *   POST /api/auth/nonce -> wallet signIn(payload) -> POST /api/auth/verify -> session.
 * A wallet without SIWS: connect, then signMessages over utf8(payload.statement); server/lib/auth.ts accepts
 * exactly those bytes because the statement carries the nonce.
 * Dependencies are passed in, so this runs in unit tests without a wallet or a network.
 */
import type { SeekerSignInPayload } from '@solana-mobile/seeker-connect-react-native'
import type { AuthNonce, AuthSession, AuthVerifyInput } from '@/lib/api'
import { signatureFromSignedMessage, toBase64, utf8 } from '@/features/wallet/bytes'
import { classifyWalletError } from '@/features/wallet/wallet-errors'
import { sessionFromVerify, type StoredSession } from './session'

export interface SignInWallet {
  signIn: (
    payload: SeekerSignInPayload,
  ) => Promise<{ address: string; signedMessage: Uint8Array; signature: Uint8Array }>
  connect: () => Promise<{ address: string }>
  signMessages: (payloads: Uint8Array[], address?: string) => Promise<Uint8Array[]>
}

export interface SignInApi {
  authNonce: (address?: string) => Promise<AuthNonce>
  authVerify: (input: AuthVerifyInput) => Promise<AuthSession>
}

export type SignInStep = 'nonce' | 'wallet' | 'verify'

export interface SignInResult {
  session: StoredSession
  method: 'siws' | 'message'
}

export async function signInWithWallet(
  wallet: SignInWallet,
  api: SignInApi,
  opts: { address?: string; onStep?: (step: SignInStep) => void } = {},
): Promise<SignInResult> {
  const step = opts.onStep ?? (() => {})
  step('nonce')
  let nonce = await api.authNonce(opts.address)

  step('wallet')
  let siws: { address: string; signedMessage: Uint8Array; signature: Uint8Array } | null = null
  try {
    siws = await wallet.signIn(nonce.payload)
  } catch (e) {
    if (classifyWalletError(e).kind !== 'not-supported') throw e
  }

  if (siws) {
    step('verify')
    const res = await api.authVerify({
      token: nonce.token,
      address: siws.address,
      signedMessage: toBase64(siws.signedMessage),
      signature: toBase64(siws.signature),
    })
    return { session: sessionFromVerify(res), method: 'siws' }
  }

  // Fallback: plain message signing over the issued statement.
  const account = await wallet.connect()
  if (nonce.payload.address && nonce.payload.address !== account.address) {
    step('nonce')
    nonce = await api.authNonce(account.address)
    step('wallet')
  }
  const statement = nonce.payload.statement
  if (!statement) throw new Error('The server sent a sign-in request without a statement')
  const message = utf8(statement)
  const [signed] = await wallet.signMessages([message], account.address)
  const signature = signatureFromSignedMessage(signed, message)

  step('verify')
  const res = await api.authVerify({
    token: nonce.token,
    address: account.address,
    signedMessage: toBase64(message),
    signature: toBase64(signature),
  })
  return { session: sessionFromVerify(res), method: 'message' }
}
