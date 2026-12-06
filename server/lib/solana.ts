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

/**
 * Waits before the 2nd and 3rd attempt of an idempotent devnet read when the RPC sent no Retry-After, each spread by
 * up to 20% either way so two callers refused at the same moment do not ask again at the same moment.
 */
export const READ_RETRY_DELAYS_MS = [1_000, 3_000]
/** A longer Retry-After is not waited out: the route answers 503 instead. */
export const MAX_RETRY_AFTER_MS = 10_000
/**
 * Every attempt of one latestBlockhash call ends within this, whatever the route's deadline. A fast refusal (HTTP 429,
 * a gateway error) gets its retries; an attempt that used its whole DEVNET_TIMEOUT_MS leaves no room for another, so
 * a slow devnet costs the person one time-out, not three.
 */
export const BLOCKHASH_BUDGET_MS = 15_000
/**
 * The build route's own deadline for the blockhash read. Counted from the handler's start, after a cold start and the
 * body read, and the app gives up after 45 s (BUILD_TIMEOUT_MS in the app) counting the phone's network too.
 */
export const BUILD_BUDGET_MS = 35_000

/** The Retry-After of an HTTP error from the RPC transport, in ms (delta-seconds or an HTTP date), else undefined. */
export function retryAfterMs(e: unknown, now = Date.now()): number | undefined {
  if (!isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)) return undefined
  const raw = (e.context.headers as Headers | undefined)?.get?.('retry-after')?.trim()
  if (!raw) return undefined
  if (/^\d+$/.test(raw)) return Number(raw) * 1_000
  const at = Date.parse(raw)
  return Number.isNaN(at) ? undefined : Math.max(0, at - now)
}

/** "HTTP 429 retry-after 10", "timeout", or the error message. Never the RPC URL: a private one carries its key. */
export function describeRpcError(e: unknown): string {
  if (isTimeout(e)) return 'timeout'
  if (isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)) {
    const ra = (e.context.headers as Headers | undefined)?.get?.('retry-after')
    return `HTTP ${e.context.statusCode}${ra ? ` retry-after ${ra}` : ''}`
  }
  return e instanceof Error ? e.message : 'unknown'
}

const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Runs an IDEMPOTENT devnet read again after a failure (HTTP 429/5xx, a time-out, a dropped connection, a node error)
 * while attempts remain and the next attempt can end, even at its own DEVNET_TIMEOUT_MS, before `deadline`. Waits the
 * Retry-After the RPC sends, but does not retry when it asks for more than MAX_RETRY_AFTER_MS.
 * NEVER wrap sendTransaction with this: its 429 is a definite refusal the caller turns into send-failed
 * (isDefiniteRefusal), and a send repeated after a lost answer could land twice.
 */
async function retryRead<T>(
  label: string,
  read: () => Promise<T>,
  {
    deadline,
    delays = READ_RETRY_DELAYS_MS,
    sleep = sleepMs,
    random = Math.random,
  }: { deadline: number; delays?: number[]; sleep?: (ms: number) => Promise<void>; random?: () => number },
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read()
    } catch (e) {
      const asked = retryAfterMs(e)
      const wait = asked ?? Math.round((delays[attempt] ?? 0) * (0.8 + 0.4 * random()))
      const again =
        attempt < delays.length &&
        (asked === undefined || asked <= MAX_RETRY_AFTER_MS) &&
        Date.now() + wait + DEVNET_TIMEOUT_MS <= deadline
      console.error(
        `${label} failed (attempt ${attempt + 1}${again ? `, retry in ${wait} ms` : ''}):`,
        describeRpcError(e),
      )
      if (!again) throw e
      await sleep(wait)
    }
  }
}

/**
 * The devnet blockhash for a new transaction. A refused or failed read is asked again (retryRead), ending by the
 * route's `deadline` and within BLOCKHASH_BUDGET_MS of this call; if it still fails, a 503 the app already explains
 * ("try again shortly"), not a 500.
 */
export async function latestBlockhash({
  deadline = Infinity,
  sleep,
  random,
}: { deadline?: number; sleep?: (ms: number) => Promise<void>; random?: () => number } = {}) {
  try {
    return await retryRead(
      'blockhash',
      async () => (await devnetRpc().getLatestBlockhash({ commitment: 'confirmed' }).send()).value,
      { deadline: Math.min(deadline, Date.now() + BLOCKHASH_BUDGET_MS), sleep, random },
    )
  } catch {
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
