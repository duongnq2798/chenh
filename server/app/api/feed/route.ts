import { ApiError, json, route } from '@/lib/api'
import { limiter } from '@/lib/cache'
import { paxgSeries } from '@/lib/coingecko'
import { consensus, isTestReport, premiumsFor, scanChain, visibleItems } from '@/lib/feed'
import { KINDS, type Kind } from '@/lib/gold'
import { skrNameOrNull } from '@/lib/seeker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const skrLimit = limiter(4)

/**
 * Signed reports from the sponsor's devnet history, newest first. Premiums are recomputed now from
 * CoinGecko history at each report's observed time (never stored). `premium` is the row for `kind`
 * (or the first row); `premiums` has every row. Reports listed in FEED_DENYLIST are left out (they stay on chain);
 * reports from a shop named TEST carry `test: true` and do not vote in the consensus.
 */
export const GET = route('read', async (req) => {
  const q = new URL(req.url).searchParams
  const kind = q.get('kind') || undefined
  const area = q.get('area') || undefined
  const limitRaw = q.get('limit') || '30'
  if (kind && !KINDS.includes(kind as Kind))
    throw new ApiError(400, 'bad-kind', `kind must be one of ${KINDS.join(', ')}`)
  if (area && !/^[0-9b-hjkmnp-z]{5}$/.test(area))
    throw new ApiError(400, 'bad-area', 'area must be a 5-character geohash')
  if (!/^\d{1,3}$/.test(limitRaw) || Number(limitRaw) < 1 || Number(limitRaw) > 100)
    throw new ApiError(400, 'bad-limit', 'limit must be 1..100')
  const limit = Number(limitRaw)

  let chain
  try {
    chain = await scanChain()
  } catch (e) {
    console.error('feed scan failed:', e instanceof Error ? e.message : 'unknown')
    throw new ApiError(503, 'devnet-unavailable', 'Could not read the feed from Solana devnet; try again shortly')
  }
  const series = await paxgSeries(90).catch(() => null)
  const match = visibleItems(chain.items).filter(
    (i) => (!kind || i.report.rows.some((r) => r.k === kind)) && (!area || i.report.area === area),
  )
  const page = match.slice(0, limit)
  const names = new Map<string, string | null>()
  await Promise.all(
    [...new Set(page.map((i) => i.report.r))].map((r) => skrLimit(async () => names.set(r, await skrNameOrNull(r)))),
  )
  const items = page.map((i) => {
    const premiums = premiumsFor(i.report, series?.points ?? null)
    const idx = kind ? i.report.rows.findIndex((r) => r.k === kind) : 0
    return {
      signature: i.signature,
      at: i.at,
      path: i.path,
      report: i.report,
      skr: names.get(i.report.r) ?? null,
      verifiedSeeker: !!i.report.sgt,
      test: isTestReport(i.report),
      premium: premiums ? premiums[Math.max(idx, 0)] : null,
      premiums,
      explorer: `https://explorer.solana.com/tx/${i.signature}?cluster=devnet`,
    }
  })
  return json(
    {
      items,
      consensus: consensus(match).filter((c) => !kind || c.kind === kind),
      sponsor: chain.sponsor,
      fetchedAt: chain.fetchedAt,
      premiumSource: series ? { endpoint: series.endpoint, fetchedAt: series.fetchedAt } : null,
      attribution: { text: 'Data provided by CoinGecko', url: 'https://www.coingecko.com' },
    },
    { cache: 'public, s-maxage=30, stale-while-revalidate=60' },
  )
})
