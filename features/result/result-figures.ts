/**
 * The words and rows Result prints from one gap() (DESIGN §9.4, direction C's layout in A's materials):
 * the comparison bars (world gold vs Mua vào vs Bán ra, one honest scale from zero), the gap note and the bars'
 * basis line under them (unit, zero baseline, how the world value is made), and the two tiles (Sell back now,
 * Break-even). Pure: every number here is a field of `Gap`, the board row or the formula's own constants, formatted
 * by lib/format; nothing is computed that gap() did not compute.
 */
import type { ComparisonRow } from '@/components/ui'
import { moneyA11yLabel } from '@/components/ui/money'
import type { Gap, Row } from '@/shared/gold'
import { formatPct, formatVnd, formatVndCompact, NBSP } from '@/lib/format'
import { translate, type Lang } from '@/lib/i18n'
import { PER_UNIT_KEY } from '@/features/sign/labels'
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
