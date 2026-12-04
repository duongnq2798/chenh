/**
 * Seeker Genesis Token and .skr lookups on mainnet (read-only), via Solana Mobile's packages.
 * Never getProgramAccounts: only getTokenAccountsByOwner, getMultipleAccounts and getAccountInfo.
 * Results cached 10 min; RPC failures are not cached and surface as errors (an outage is not "no Seeker").
 */
import { getPrimarySkrDomain } from '@solana-mobile/skr-domain'
import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token'
import { address } from '@solana/kit'
import { cached } from './cache'
import { mainnetRpc } from './solana'

const TTL = 10 * 60_000
export const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/** SGT mints held by the wallet, sorted by member number. */
export async function sgtMints(owner: string): Promise<string[]> {
  return cached(`sgt:${owner}`, TTL, async () => {
    const tokens = await getSeekerGenesisTokens(mainnetRpc(), address(owner))
    return tokens.map((t) => t.mint as string)
  })
}

/** Primary .skr name, or null. */
export async function skrName(owner: string): Promise<string | null> {
  return cached(`skr:${owner}`, TTL, () => getPrimarySkrDomain(mainnetRpc(), address(owner)))
}

/** For display lists: a failed lookup reads as null instead of failing the page. */
export async function skrNameOrNull(owner: string): Promise<string | null> {
  try {
    return await skrName(owner)
  } catch {
    return null
  }
}
