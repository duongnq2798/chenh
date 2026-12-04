import { json, route } from '@/lib/api'
import { cached } from '@/lib/cache'
import { CLUSTER, devnetRpc, getSponsor } from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Sponsor address and devnet balance. Says whether config is present, never what it is. */
export const GET = route('read', async () => {
  const config = {
    coingecko: !!process.env.COINGECKO_API_KEY?.trim(),
    hmac: (process.env.HMAC_SECRET?.trim().length ?? 0) >= 32,
  }
  let sponsor: string | null = null
  let sponsorLamports: number | null = null
  try {
    const addr = (sponsor = (await getSponsor()).address)
    // Cached briefly: this route is public and unauthenticated, so each hit should not be a devnet RPC call.
    sponsorLamports = await cached('health:balance', 15_000, async () => {
      const { value } = await devnetRpc()
        .getBalance(addr as never, { commitment: 'confirmed' })
        .send()
      return Number(value)
    })
  } catch (e) {
    console.error('health:', e instanceof Error ? e.message : 'unknown')
  }
  const ok = config.coingecko && config.hmac && sponsorLamports !== null
  return json({ ok, sponsor, sponsorLamports, cluster: CLUSTER, config }, { status: ok ? 200 : 503 })
})
