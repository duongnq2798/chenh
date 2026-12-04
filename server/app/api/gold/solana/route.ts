import { json, route } from '@/lib/api'
import { cacheHeader, exchangeRates, goldSolanaMints, onchainTokenPrices, tokenInfo } from '@/lib/coingecko'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** PAXG and XAUt0: each token is backed by 1 troy oz, so vsXauPct (a fraction) compares price with XAU. */
const WATCHED = [
  { coinId: 'pax-gold', mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW' },
  { coinId: 'tether-gold-tokens', mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P' },
]

/**
 * Gold on Solana. A watched mint is shown only if CoinGecko /rwas/gold?tokens=true lists it as that coin's
 * Solana platform address (checked at runtime). Price and reserve from the onchain token_price endpoint,
 * risk lines from token info.
 */
export const GET = route('read', async () => {
  const [mints, rates] = await Promise.all([goldSolanaMints(), exchangeRates()])
  const list = mints.list.filter((t) => WATCHED.some((w) => w.coinId === t.coinId && w.mint === t.mint))
  const usdPerOz = rates.usdPerBtc / rates.xauPerBtc
  const prices = list.length
    ? await onchainTokenPrices(list.map((t) => t.mint))
    : { byMint: {}, fetchedAt: rates.fetchedAt }
  const infos = await Promise.all(list.map((t) => tokenInfo(t.mint).catch(() => null)))
  const tokens = list.map((t, i) => {
    const p = (
      prices.byMint as Record<
        string,
        { priceUsd: number | null; reserveUsd: number | null; volume24hUsd: number | null }
      >
    )[t.mint]
    const info = infos[i]
    return {
      symbol: info?.symbol ?? t.symbol.toUpperCase(),
      name: info?.name ?? t.name,
      mint: t.mint,
      coinId: t.coinId,
      priceUsd: p?.priceUsd ?? null,
      vsXauPct: p?.priceUsd ? p.priceUsd / usdPerOz - 1 : null,
      reserveUsd: p?.reserveUsd ?? null,
      volume24hUsd: p?.volume24hUsd ?? null,
      mintAuthority: info?.mintAuthority ?? null,
      freezeAuthority: info?.freezeAuthority ?? null,
      gtScore: info?.gtScore ?? null,
    }
  })
  return json(
    {
      tokens,
      usdPerOz,
      source: {
        endpoint: '/onchain/simple/networks/solana/token_price/{mints}',
        fetchedAt: prices.fetchedAt,
        mintsFrom: '/rwas/gold?tokens=true',
        mintsFetchedAt: mints.fetchedAt,
        xauFrom: '/exchange_rates',
      },
      attribution: [
        { text: 'On-chain data provided by GeckoTerminal', url: 'https://www.geckoterminal.com' },
        { text: 'Data provided by CoinGecko', url: 'https://www.coingecko.com/en/api' },
      ],
    },
    { cache: await cacheHeader(60) },
  )
})
