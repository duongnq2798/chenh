/**
 * The words and rows Result prints from one gap() (DESIGN §9.4, direction C's layout in A's materials):
 * the comparison bars (world gold vs Mua vào vs Bán ra, one honest scale from zero), the gap note and the bars'
 * basis line under them (unit, zero baseline, how the world value is made), and the two tiles (Sell back now,
 * Break-even). Pure: every number here is a field of `Gap`, the board row or the formula's own constants, formatted
 * by lib/format; nothing is computed that gap() did not compute.
 * `paxgRow` is the one exception, and it is labelled as such: the PAXG token line (PLAN-TOP1 M6) from the CoinGecko
 * cross-check prices /api/gold/ref already returns (`cross[]`, CoinGecko /simple/price for pax-gold in vnd and xau).
 */
import type { ComparisonRow } from '@/components/ui'
import { moneyA11yLabel } from '@/components/ui/money'
import { ozPerUnit, type Gap, type Row, type Unit } from '@/shared/gold'
import type { CrossPrice } from '@/lib/api'
import { formatPct, formatVnd, formatVndCompact, NBSP } from '@/lib/format'
import { translate, type Lang } from '@/lib/i18n'
import { PER_UNIT_KEY } from '@/features/sign/labels'
import { freshness } from '@/features/today/freshness'
import { whenWords } from '@/features/today/when'
import { ozFactorText, purityText, type Headline } from './result-maths'

export interface ResultTile {
  /** The figure, e.g. "−2M ₫", "+1.33%". */
  value: string
  /** The line under it, e.g. "lose 1.32%", "buy-back must rise". */
  caption: string
  /** The whole sentence a screen reader hears (the long form the screen used before). */
  spoken: string
}

export interface ResultFigures {
  bars: ComparisonRow[]
  /** "+32.9M ₫ above world gold", under the bars; null when there is no headline. */
  gapNote: string | null
  /** Under the bars: the unit, the zero baseline and how the world value is made from CoinGecko XAU. */
  barsBasis: string
  sellBack: ResultTile | null
  breakEven: ResultTile | null
}

const compactVnd = (n: number, lang: Lang, signed = false) => `${formatVndCompact(n, lang, { signed })}${NBSP}₫`

export function resultFigures(row: Row, g: Gap, h: Headline | null, lang: Lang): ResultFigures {
  const tr = (key: Parameters<typeof translate>[1], params?: Record<string, string>) => translate(lang, key, params)
  // Board prices and the world value are spoken as words ("150,000,000 đồng"), as everywhere else in the app.
  const spokenVnd = (n: number) => moneyA11yLabel(n, lang, (k) => translate(lang, k))

  const bars: ComparisonRow[] = [
    {
      key: 'world',
      label: tr('result.barWorld'),
      sublabel: tr('result.barWorldSub'),
      value: g.worldValue,
      // World value is derived (CoinGecko XAU × oz × purity), so it is shown rounded; the board's own prices in full.
      valueText: compactVnd(g.worldValue, lang),
      kind: 'reference',
      accessibilityLabel: `${tr('result.barWorld')} ${tr('result.barWorldSub')}: ${spokenVnd(g.worldValue)}`,
    },
  ]
  if (row.b !== undefined) {
    bars.push({
      key: 'buy',
      label: tr('result.barBuy'),
      sublabel: tr('result.barBuySub'),
      value: row.b,
      valueText: formatVnd(row.b, lang),
      kind: 'board',
      accessibilityLabel: `${tr('result.barBuy')} ${tr('result.barBuySub')}: ${spokenVnd(row.b)}`,
      gapFrom: h?.mode === 'buy' ? g.worldValue : undefined,
    })
  }
  if (row.s !== undefined) {
    bars.push({
      key: 'sell',
      label: tr('result.barSell'),
      sublabel: tr('result.barSellSub'),
      value: row.s,
      valueText: formatVnd(row.s, lang),
      kind: 'board',
      accessibilityLabel: `${tr('result.barSell')} ${tr('result.barSellSub')}: ${spokenVnd(row.s)}`,
      gapFrom: h?.mode === 'sell' ? g.worldValue : undefined,
    })
  }

  // The direction word carries the sign: "+32.9M ₫ above world gold", "2M ₫ below world gold" (never "−2M ₫ below").
  const gapNote = h
    ? h.amount < 0
      ? tr('result.gapBelow', { value: compactVnd(Math.abs(h.amount), lang) })
      : tr('result.gapAbove', { value: compactVnd(h.amount, lang, true) })
    : null

  const barsBasis = tr('result.barsBasis', {
    unit: tr(PER_UNIT_KEY[g.unit]),
    oz: ozFactorText(g.unit, lang),
    purity: purityText(g.kind, lang),
  })

  const sellBack =
    g.sellBackLoss !== null && g.sellBackLossPct !== null
      ? {
          // Shown as a loss (the board guarantees Bán ra ≥ Mua vào, so this is never a gain).
          value: compactVnd(-g.sellBackLoss, lang, true),
          caption: tr('result.tileLose', { pct: formatPct(g.sellBackLossPct, lang, { signed: false }) }),
          spoken: tr('result.sellBackLose', {
            value: compactVnd(g.sellBackLoss, lang),
            pct: formatPct(g.sellBackLossPct, lang, { signed: false }),
          }),
        }
      : null

  const breakEven =
    g.breakEvenPct !== null
      ? {
          value: formatPct(g.breakEvenPct, lang, { signed: true, decimals: 2 }),
          caption: tr('result.tileBreakEvenCaption'),
          spoken: tr('result.breakEven', { pct: formatPct(g.breakEvenPct, lang, { signed: false, decimals: 2 }) }),
        }
      : null

  return { bars, gapNote, barsBasis, sellBack, breakEven }
}

/** CoinGecko's coin id for PAX Gold, as the server lists it in /api/gold/ref cross[] (server/lib/coingecko.ts). */
export const PAXG_COIN_ID = 'pax-gold'

export interface TokenRow {
  /** "PAXG token". */
  label: string
  /** "(Chênh's calculation from CoinGecko's PAXG price)": the per-lượng figure is ours, not a CoinGecko field. */
  sub: string
  /** VND per board unit: CoinGecko's PAXG price in VND (one token is one troy ounce) × troy oz per unit. */
  value: number
  /** "118.2M ₫", compact like the world value (derived, so shown rounded). */
  valueText: string
  /** "per lượng (37.5 g)". */
  unitText: string
  /** CoinGecko's PAXG price in XAU − 1, a fraction; null when CoinGecko gave no XAU price. */
  vsWorldPct: number | null
  /** "Token price, not world gold: 0.80% below it" ("level with it" when the gap rounds to 0.00%). */
  note: string
  /** How the line is made, with the CoinGecko number it uses and, when CoinGecko gave one, that price's time. */
  basis: string
  /** The whole row for a screen reader. */
  spoken: string
}

const finitePositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

/**
 * The PAXG token line, information only: per lượng = CoinGecko PAXG price in VND × 1.205653 oz (per chỉ a tenth of
 * that), and its gap to world gold = CoinGecko PAXG price in XAU − 1. A token price, never world gold, and the
 * per-lượng figure is Chênh's arithmetic (KIT §5), so the row says so. The PAXG quote comes from /simple/price, a
 * separate call from the XAU rate, so the basis carries CoinGecko's own `last_updated_at` for it; a quote older than
 * a day is not shown. Null (no row, no fallback number) when cross[] has no PAXG entry with a VND price.
 */
export function paxgRow(
  cross: readonly CrossPrice[] | null | undefined,
  unit: Unit,
  lang: Lang,
  { now = Date.now() }: { now?: number } = {},
): TokenRow | null {
  const tr = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(lang, key, params)
  const paxg = cross?.find((c) => c.id === PAXG_COIN_ID)
  if (!paxg || !finitePositive(paxg.vnd)) return null
  const updated = whenWords(paxg.lastUpdatedAt, now, tr)
  if (updated && freshness(paxg.lastUpdatedAt, now) === 'expired') return null

  const value = paxg.vnd * ozPerUnit(unit)
  const vsWorldPct = finitePositive(paxg.xau) ? paxg.xau - 1 : null
  const pct = vsWorldPct === null ? '' : formatPct(Math.abs(vsWorldPct), lang, { signed: false })
  // formatPct rounds to 2 decimals below 10%: a gap that prints as 0.00% has no direction.
  const level = vsWorldPct !== null && Math.round(Math.abs(vsWorldPct) * 10_000) === 0
  const note =
    vsWorldPct === null
      ? tr('result.paxgNoGap')
      : level
        ? tr('result.paxgAt')
        : tr(vsWorldPct < 0 ? 'result.paxgBelow' : 'result.paxgAbove', { pct })
  const label = tr('result.paxgLabel')
  const sub = tr('result.paxgSub')
  const spokenValue = moneyA11yLabel(value, lang, (k) => translate(lang, k), { unit })
  const basis = tr('result.paxgBasis', { price: formatVnd(paxg.vnd, lang), oz: ozFactorText(unit, lang) })

  return {
    label,
    sub,
    value,
    valueText: compactVnd(value, lang),
    unitText: tr(PER_UNIT_KEY[unit]),
    vsWorldPct,
    note,
    basis: updated ? `${basis} ${tr('result.paxgTime', { utc: updated.utc, age: updated.age })}` : basis,
    spoken: `${label} ${sub}: ${spokenValue}. ${note}`,
  }
}
