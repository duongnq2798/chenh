/** Devnet writes and mainnet reads. The sponsor key never leaves this module's memory. */
import {
  createDefaultRpcTransport,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcFromTransport,
  isSolanaError,
  SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  type Base64EncodedWireTransaction,
  type Blockhash,
  type KeyPairSigner,
  type RpcTransport,
  type Signature,
} from '@solana/kit'
import { ApiError } from './api'
import { env } from './env'

export const CLUSTER = 'devnet'
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'

/**
 * Time limit per RPC request. A public RPC that stops answering must end as the existing "unavailable" outcomes
 * (seekerCheck 'unavailable', 503 devnet-unavailable / limit-check-unavailable), not hold a route until the host
 * kills it. Mainnet only serves the SGT and .skr lookups; devnet serves the chain scans, blockhash and sends.
 */
export const MAINNET_TIMEOUT_MS = 6_000
export const DEVNET_TIMEOUT_MS = 8_000

/** Wraps an RPC transport so every request aborts with a TimeoutError after `ms`; a caller's own signal still works. */
export function withTimeout<T extends RpcTransport>(transport: T, ms: number): T {
  const timed = (config: Parameters<RpcTransport>[0]) => {
    const limit = AbortSignal.timeout(ms)
    return transport({ ...config, signal: config.signal ? AbortSignal.any([config.signal, limit]) : limit })
  }
  return timed as T
}

/** True for the abort a time limit causes (directly or as an error's cause). */
export function isTimeout(e: unknown): boolean {
  for (let x = e, depth = 0; x && typeof x === 'object' && depth < 5; x = (x as { cause?: unknown }).cause, depth++)
    if ((x as { name?: unknown }).name === 'TimeoutError') return true
  return false
}

const rpcWithTimeout = (url: string, ms: number) =>
  createSolanaRpcFromTransport(withTimeout(createDefaultRpcTransport({ url }), ms))

let devnet: ReturnType<typeof createSolanaRpc> | null = null
let mainnet: ReturnType<typeof createSolanaRpc> | null = null
export const devnetRpc = () => (devnet ??= rpcWithTimeout(env.rpcDevnet(), DEVNET_TIMEOUT_MS))
export const mainnetRpc = () => (mainnet ??= rpcWithTimeout(env.rpcMainnet(), MAINNET_TIMEOUT_MS))

let sponsor: Promise<KeyPairSigner> | null = null
export function getSponsor(): Promise<KeyPairSigner> {
  sponsor ??= createKeyPairSignerFromBytes(env.sponsorSecret()).catch((e) => {
    sponsor = null
    throw e
  })
  return sponsor
}

export const explorerUrl = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`

/** A slow or failing devnet answer is a 503 the app already explains ("try again shortly"), not a 500. */
export async function latestBlockhash() {
  try {
    const { value } = await devnetRpc().getLatestBlockhash({ commitment: 'confirmed' }).send()
    return value
  } catch (e) {
    console.error('blockhash failed:', isTimeout(e) ? 'timeout' : e instanceof Error ? e.message : 'unknown')
    throw new ApiError(503, 'devnet-unavailable', 'Could not reach Solana devnet; try again shortly')
  }
}

type DevnetRpc = Pick<ReturnType<typeof createSolanaRpc>, 'sendTransaction' | 'getSignatureStatuses'> &
  Partial<Pick<ReturnType<typeof createSolanaRpc>, 'isBlockhashValid'>>

/**
 * The report routes declare `maxDuration = 60`. A route that passes `deadline: start + ROUTE_BUDGET_MS` ends its
 * last status request (at most DEVNET_TIMEOUT_MS) before the host cuts it off, so the app gets an answer it can
 * read (not-confirmed, "may still land") rather than the host's bare 504.
 */
export const ROUTE_BUDGET_MS = 50_000
/** Below this much budget a send is not started: one send request plus a few seconds to see `confirmed`. */
export const MIN_SEND_BUDGET_MS = DEVNET_TIMEOUT_MS + 4_000
/** How often, at most, the blockhash is checked while the status stays empty. */
const BLOCKHASH_CHECK_MS = 2_000

/**
 * True when the RPC answered the send with a definite refusal, so the transaction was not forwarded and can never
 * land: a JSON-RPC error from the node (preflight failure such as BlockhashNotFound, node unhealthy, bad params) or an
 * HTTP 429 (rate limited before it reached the node). JSON-RPC -32603 "internal error" is left out: a gateway can
 * send it after it already forwarded the request. Everything else (fetch failed, a socket closed mid-answer, HTTP 5xx,
 * an unreadable answer, unknown errors) may hide a transaction that was forwarded.
 */
export function isDefiniteRefusal(e: unknown): boolean {
  if (!isSolanaError(e)) return false
  const code = e.context.__code
  if (code === SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) return (e.context as { statusCode?: number }).statusCode === 429
  return code < 0 && code !== SOLANA_ERROR__JSON_RPC__INTERNAL_ERROR
}

/**
 * The outcomes that mean this transaction is not on chain and never will be, so its daily-limit reservation can be
 * dropped and the app may build a new one: devnet refused the send (send-failed), its blockhash ran out before it
 * landed (expired), or it was never sent (devnet-unavailable, thrown only before a send).
 */
export function landedNothing(e: unknown): boolean {
  return e instanceof ApiError && (e.code === 'send-failed' || e.code === 'expired' || e.code === 'devnet-unavailable')
}

/**
 * Sends a fully signed transaction and waits for `confirmed` (polling, about 30 s at most).
 * - `send-failed` (502) only for a definite refusal (isDefiniteRefusal): nothing was forwarded, the app may rebuild.
 * - Any other send error may hide a forwarded transaction (a timeout, a socket closed mid-answer, a gateway 5xx), so
 *   it is polled like an accepted send. Once the RPC may have the transaction, a failed status poll is retried, never
 *   reported as a failed send: the client would build and send the same report again and it would land twice.
 * - With `blockhash`, while the status stays empty the same RPC is asked whether that blockhash is still valid. Once
 *   it is not and one more status poll is still empty, the transaction can no longer land: `expired` (502), which the
 *   app treats like send-failed (rebuild once). Without that check the poll would end as not-confirmed ("may still be
 *   recorded") for a transaction that never can be.
 * - Polling ends as `not-confirmed` (504) after `timeoutMs` or at `deadline`, whichever comes first.
 * - With `deadline` (the route's own budget), a send is not started when less than `minSendBudgetMs` is left:
 *   503 devnet-unavailable, nothing sent.
 */
export async function sendAndConfirm(
  wire: Base64EncodedWireTransaction,
  signature: Signature,
  rpc: DevnetRpc = devnetRpc(),
  {
    timeoutMs = 30_000,
    pollMs = 800,
    blockhash,
    deadline,
    minSendBudgetMs = MIN_SEND_BUDGET_MS,
  }: { timeoutMs?: number; pollMs?: number; blockhash?: string; deadline?: number; minSendBudgetMs?: number } = {},
): Promise<void> {
  if (deadline !== undefined && deadline - Date.now() < minSendBudgetMs) {
    console.error('not sending: too little of the route budget left')
    throw new ApiError(
      503,
      'devnet-unavailable',
      'Solana devnet is slow right now; nothing was sent, try again shortly',
    )
  }
  try {
    await rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
  } catch (e) {
    if (isDefiniteRefusal(e)) {
      console.error('send refused:', e instanceof Error ? e.message : 'unknown')
      throw new ApiError(
        502,
        'send-failed',
        'Solana devnet refused the transaction; nothing was recorded (build it again)',
      )
    }
    console.error(
      'send answer lost; polling for',
      signature,
      isTimeout(e) ? '(timeout)' : e instanceof Error ? `(${e.message})` : '',
    )
  }
  const polledFrom = Date.now()
  const end = Math.min(polledFrom + timeoutMs, deadline ?? Infinity)
  let lastBlockhashCheck = -Infinity
  let blockhashGone = false
  while (Date.now() < end) {
    try {
      const { value } = await rpc.getSignatureStatuses([signature]).send()
      const s = value[0]
      if (s?.err) throw new ApiError(502, 'tx-failed', 'The transaction failed onchain')
      if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return
      if (!s && blockhashGone)
        throw new ApiError(
          502,
          'expired',
          'The transaction expired before Solana devnet included it; nothing was recorded (build it again)',
        )
      if (!s && blockhash && rpc.isBlockhashValid && Date.now() - lastBlockhashCheck >= BLOCKHASH_CHECK_MS) {
        lastBlockhashCheck = Date.now()
        const valid = await rpc
          .isBlockhashValid(blockhash as Blockhash, { commitment: 'confirmed' })
          .send()
          .then((r) => r.value)
          .catch(() => true) // unknown: keep waiting
        // One more status poll after this decides: the transaction may have landed just before the blockhash ran out.
        if (!valid) blockhashGone = true
      }
    } catch (e) {
      if (e instanceof ApiError) throw e
      console.error('status poll failed:', e instanceof Error ? e.message : 'unknown')
    }
    await new Promise((r) => setTimeout(r, pollMs))
  }
  throw new ApiError(
    504,
    'not-confirmed',
    `Sent as ${signature}, but not confirmed within ${Math.round((Date.now() - polledFrom) / 1000)} s; check the explorer later`,
  )
}

export type Sender = typeof sendAndConfirm

/** Calendar day in Vietnam (UTC+7), as YYYY-MM-DD. */
export function vnDay(ms: number): string {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10)
}
