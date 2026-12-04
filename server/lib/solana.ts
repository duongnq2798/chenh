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

type DevnetRpc = Pick<ReturnType<typeof createSolanaRpc>, 'sendTransaction' | 'getSignatureStatuses'>

/**
 * Sends a fully signed transaction and waits for `confirmed` (polling, about 30 s at most).
 * Once the RPC accepted the transaction, a failed status poll is retried, never reported as a failed send:
 * the client would build and send the same report again and it would land twice.
 */
export async function sendAndConfirm(
  wire: Base64EncodedWireTransaction,
  signature: Signature,
  rpc: DevnetRpc = devnetRpc(),
  { timeoutMs = 30_000, pollMs = 800 } = {},
): Promise<void> {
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
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const { value } = await rpc.getSignatureStatuses([signature]).send()
      const s = value[0]
      if (s?.err) throw new ApiError(502, 'tx-failed', 'The transaction failed onchain')
      if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return
    } catch (e) {
      if (e instanceof ApiError) throw e
      console.error('status poll failed:', e instanceof Error ? e.message : 'unknown')
    }
    await new Promise((r) => setTimeout(r, pollMs))
  }
  throw new ApiError(
    504,
    'not-confirmed',
    `Sent as ${signature}, but not confirmed within ${Math.round(timeoutMs / 1000)} s; check the explorer later`,
  )
}

export type Sender = typeof sendAndConfirm

/** Calendar day in Vietnam (UTC+7), as YYYY-MM-DD. */
export function vnDay(ms: number): string {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10)
}
