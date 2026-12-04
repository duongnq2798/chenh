import { ApiError, json, route } from '@/lib/api'
import { BASE58_ADDRESS, sgtMints, skrName } from '@/lib/seeker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Read-only mainnet lookup: Seeker Genesis Token and primary .skr name of any address. */
export const GET = route('read', async (_req, ctx) => {
  const { address } = await ctx.params
  if (!BASE58_ADDRESS.test(address)) throw new ApiError(400, 'bad-address', 'address must be base58')
  let mints: string[]
  let skr: string | null
  try {
    ;[mints, skr] = await Promise.all([sgtMints(address), skrName(address)])
  } catch (e) {
    if (e instanceof Error && /address/i.test(e.message) && /invalid|length|base58/i.test(e.message))
      throw new ApiError(400, 'bad-address', 'Not a valid Solana address')
    console.error('seeker lookup failed:', e instanceof Error ? e.message : 'unknown')
    throw new ApiError(503, 'mainnet-unavailable', 'Mainnet lookup failed; try again shortly')
  }
  return json(
    { sgt: mints[0] ? { mint: mints[0] } : null, skr },
    { cache: 'public, s-maxage=600, stale-while-revalidate=600' },
  )
})
