/**
 * Looks up a signature's status on Solana devnet before the seal (DESIGN §3.2, "Sealed only after confirmation").
 * The server already waited for `confirmed` before answering; this is the phone checking for itself.
 * Plain JSON-RPC over fetch, so it needs nothing but the public devnet endpoint.
 */
import { AppConfig } from '@/constants/app-config'
import type { ConfirmStatus } from './sign-flow'

export const DEVNET_RPC_URL =
  AppConfig.networks.find((n) => n.id === 'solana:devnet')?.url ?? 'https://api.devnet.solana.com'

interface StatusValue {
  err: unknown
  confirmationStatus?: 'processed' | 'confirmed' | 'finalized' | null
}

/** Reads one `getSignatureStatuses` answer: confirmed, failed onchain, or not known yet. */
export function readStatus(json: unknown): ConfirmStatus {
  const value = (json as { result?: { value?: (StatusValue | null)[] } } | null)?.result?.value?.[0]
  if (!value) return 'unknown'
  if (value.err) return 'failed'
  return value.confirmationStatus === 'confirmed' || value.confirmationStatus === 'finalized' ? 'confirmed' : 'unknown'
}

export interface ConfirmOptions {
  rpcUrl?: string
  /** Total time to keep asking (default 15 s). */
  budgetMs?: number
  intervalMs?: number
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export async function confirmSignature(signature: string, opts: ConfirmOptions = {}): Promise<ConfirmStatus> {
  const doFetch = opts.fetchImpl ?? fetch
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const now = opts.now ?? Date.now
  const deadline = now() + (opts.budgetMs ?? 15_000)
  const interval = opts.intervalMs ?? 1_000
  for (;;) {
    let status: ConfirmStatus = 'unknown'
    try {
      const res = await doFetch(opts.rpcUrl ?? DEVNET_RPC_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getSignatureStatuses',
          params: [[signature], { searchTransactionHistory: true }],
        }),
      })
      if (res.ok) status = readStatus(await res.json())
    } catch {
      status = 'unknown'
    }
    if (status !== 'unknown') return status
    if (now() + interval > deadline) return 'unknown'
    await sleep(interval)
  }
}
