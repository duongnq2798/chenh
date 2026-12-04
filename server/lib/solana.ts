/** Devnet writes and mainnet reads. The sponsor key never leaves this module's memory. */
import {
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  type Base64EncodedWireTransaction,
  type KeyPairSigner,
  type Signature,
} from '@solana/kit'
import { ApiError } from './api'
import { env } from './env'

export const CLUSTER = 'devnet'
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'

let devnet: ReturnType<typeof createSolanaRpc> | null = null
let mainnet: ReturnType<typeof createSolanaRpc> | null = null
export const devnetRpc = () => (devnet ??= createSolanaRpc(env.rpcDevnet()))
export const mainnetRpc = () => (mainnet ??= createSolanaRpc(env.rpcMainnet()))

let sponsor: Promise<KeyPairSigner> | null = null
export function getSponsor(): Promise<KeyPairSigner> {
  sponsor ??= createKeyPairSignerFromBytes(env.sponsorSecret()).catch((e) => {
    sponsor = null
    throw e
  })
  return sponsor
}

export const explorerUrl = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`

export async function latestBlockhash() {
  const { value } = await devnetRpc().getLatestBlockhash({ commitment: 'confirmed' }).send()
  return value
}

export type Sender = (wire: Base64EncodedWireTransaction, signature: Signature) => Promise<void>

/** Sends a fully signed transaction and waits for `confirmed` (polling, about 30 s at most). */
export const sendAndConfirm: Sender = async (wire, signature) => {
  const rpc = devnetRpc()
  try {
    await rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
  } catch (e) {
    console.error('send failed:', e instanceof Error ? e.message : 'unknown')
    throw new ApiError(
      502,
      'send-failed',
      'Solana devnet rejected the transaction (it may have expired; build it again)',
    )
  }
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const s = value[0]
    if (s?.err) throw new ApiError(502, 'tx-failed', 'The transaction failed onchain')
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return
    await new Promise((r) => setTimeout(r, 800))
  }
  throw new ApiError(
    504,
    'not-confirmed',
    `Sent as ${signature}, but not confirmed within 30 s; check the explorer later`,
  )
}

/** Calendar day in Vietnam (UTC+7), as YYYY-MM-DD. */
export function vnDay(ms: number): string {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10)
}
