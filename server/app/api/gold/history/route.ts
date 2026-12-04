import { ApiError, json, route } from '@/lib/api'
import { cacheHeader, paxgSeries } from '@/lib/coingecko'
import { OZ_PER_LUONG } from '@/lib/gold'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** VND per lượng (fine gold) over time: pax-gold priced in VND divided by pax-gold priced in XAU. */
export const GET = route('read', async (req) => {
  const raw = new URL(req.url).searchParams.get('days') ?? '30'
  if (!/^\d{1,2}$/.test(raw)) throw new ApiError(400, 'bad-days', 'days must be an integer 1..90')
  const days = Number(raw)
  if (days < 1 || days > 90) throw new ApiError(400, 'bad-days', 'days must be an integer 1..90')
  const s = await paxgSeries(days)
  return json(
    {
      points: s.points.map((p) => ({ t: new Date(p.t).toISOString(), vndPerLuong: p.vndPerOz * OZ_PER_LUONG })),
      source: { endpoint: s.endpoint, fetchedAt: s.fetchedAt },
      attribution: { text: 'Data provided by CoinGecko', url: 'https://www.coingecko.com/en/api' },
    },
    { cache: await cacheHeader(600) },
  )
})
