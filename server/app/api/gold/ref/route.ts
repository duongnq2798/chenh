import { route, json } from '@/lib/api'
import {
  cacheHeader,
  CROSS_IDS,
  CROSS_SYMBOLS,
  exchangeRates,
  paxgSeries,
  simplePrice,
  vndPerOzAt,
} from '@/lib/coingecko'
import { OZ_PER_CHI, OZ_PER_LUONG, vndPerOzFromRates } from '@/lib/gold'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** World gold in VND from CoinGecko's XAU rate (/exchange_rates), plus gold-token cross-checks. Pct fields are fractions. */
export const GET = route('read', async () => {
  const [rates, sp, day] = await Promise.all([exchangeRates(), simplePrice(), paxgSeries(1).catch(() => null)])
  const vndPerOz = vndPerOzFromRates(rates.vndPerBtc, rates.xauPerBtc)
  const usdPerOz = rates.usdPerBtc / rates.xauPerBtc
  // 24h change of VND per oz, from the CoinGecko history pair (pax-gold in vnd / in xau).
  let change24hPct: number | null = null
  if (day && day.points.length >= 2) {
    const last = day.points[day.points.length - 1]
    const then = vndPerOzAt(day.points, last.t - 24 * 3_600_000) ?? day.points[0]
    if (then.t < last.t) change24hPct = last.vndPerOz / then.vndPerOz - 1
  }
  const cross = CROSS_IDS.filter((id) => sp.data[id]).map((id) => {
    const p = sp.data[id]
    return {
      id,
      symbol: CROSS_SYMBOLS[id],
      vnd: p.vnd ?? null,
      usd: p.usd ?? null,
      xau: p.xau ?? null,
      lastUpdatedAt: p.last_updated_at ? new Date(p.last_updated_at * 1000).toISOString() : null,
    }
  })
  return json(
    {
      at: rates.fetchedAt,
      vndPerOz,
      usdPerOz,
      vndPerLuong: vndPerOz * OZ_PER_LUONG,
      vndPerChi: vndPerOz * OZ_PER_CHI,
      change24hPct,
      cross,
      basis: 'CoinGecko XAU rate: rates.vnd.value / rates.xau.value; 1 lượng = 1.205653 troy oz, fine gold',
      source: { endpoint: rates.endpoint, fetchedAt: rates.fetchedAt },
      sources: [
        { endpoint: rates.endpoint, fetchedAt: rates.fetchedAt },
        { endpoint: sp.endpoint, fetchedAt: sp.fetchedAt },
        ...(day ? [{ endpoint: day.endpoint, fetchedAt: day.fetchedAt }] : []),
      ],
      attribution: { text: 'Data provided by CoinGecko', url: 'https://www.coingecko.com/en/api' },
    },
    { cache: await cacheHeader(60) },
  )
})
