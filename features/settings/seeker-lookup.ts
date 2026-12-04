/**
 * "Check any address for a Seeker Genesis Token" (DESIGN §9.9): validates the address on the phone (base58 that
 * decodes to 32 bytes), then asks GET /api/seeker/:address (a read-only mainnet lookup on the server).
 */
import { api, type ApiOptions, type SeekerStatus } from '@/lib/api'
import { fromBase58 } from '@/features/wallet/bytes'

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/** The trimmed address when it is a Solana public key, else null. */
export function cleanAddress(input: string): string | null {
  const s = input.replace(/\s+/g, '')
  if (!BASE58.test(s)) return null
  try {
    return fromBase58(s).length === 32 ? s : null
  } catch {
    return null
  }
}

export type LookupResult = { kind: 'holds'; mint: string; skr: string | null } | { kind: 'none'; skr: string | null }

export function toLookupResult(status: SeekerStatus): LookupResult {
  return status.sgt ? { kind: 'holds', mint: status.sgt.mint, skr: status.skr } : { kind: 'none', skr: status.skr }
}

export async function lookupSeeker(
  address: string,
  opts?: ApiOptions,
  seeker: typeof api.seeker = api.seeker,
): Promise<LookupResult> {
  return toLookupResult(await seeker(address, opts))
}
