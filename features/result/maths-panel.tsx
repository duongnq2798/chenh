/**
 * "Show the maths" (DESIGN §9.4): the formula, the CoinGecko number used, where and when it was fetched, and each
 * line of arithmetic with the board's own numbers. Sunken panel, ledger voice.
 */
import { StyleSheet, View } from 'react-native'
import { Card, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import type { Gap, Row } from '@/shared/gold'
import { formatPct, formatVnd } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { KIND_KEY } from '@/features/sign/labels'
import type { WhenWords } from '@/features/today/when'
import { ozFactorText, purityText } from './result-maths'

export interface MathsPanelProps {
  row: Row
  gap: Gap
  vndPerOz: number
  endpoint: string
  fetched: WhenWords | null
  testID?: string
}

export function MathsPanel({ row, gap: g, vndPerOz, endpoint, fetched, testID }: MathsPanelProps) {
  const { t, lang } = useT()
  const vnd = (n: number, signed = false) => formatVnd(n, lang, { signed })
  const pct = (f: number, signed = true) => formatPct(f, lang, { signed })
  const unitWord = t(g.unit === 'luong' ? 'unit.luong' : 'unit.chi')

  const lines: { key: string; text: string }[] = [
    {
      key: 'formula',
      text: t('maths.formula', {
        oz: ozFactorText(g.unit, lang),
        unit: unitWord,
        purity: purityText(row.k, lang),
        kind: t(KIND_KEY[row.k]),
      }),
    },
    { key: 'rate', text: t('maths.vndPerOz', { value: vnd(vndPerOz) }) },
    { key: 'world', text: t('maths.worldValue', { value: vnd(g.worldValue), unit: unitWord }) },
  ]
  if (row.s !== undefined && g.premiumSell !== null && g.premiumSellPct !== null) {
    lines.push({
      key: 'premium',
      text: t('maths.premiumLine', { s: vnd(row.s), w: vnd(g.worldValue), d: vnd(g.premiumSell, true) }),
    })
    lines.push({ key: 'premiumPct', text: t('maths.premiumPctLine', { pct: pct(g.premiumSellPct) }) })
  }
  if (row.b !== undefined && g.premiumBuy !== null && g.premiumBuyPct !== null) {
    lines.push({
      key: 'buy',
      text: t('maths.buyLine', {
        b: vnd(row.b),
        w: vnd(g.worldValue),
        d: vnd(g.premiumBuy, true),
        pct: pct(g.premiumBuyPct),
      }),
    })
  }
  if (
    row.s !== undefined &&
    row.b !== undefined &&
    g.sellBackLoss !== null &&
    g.sellBackLossPct !== null &&
    g.breakEvenPct !== null
  ) {
    lines.push({ key: 'loss', text: t('maths.lossLine', { s: vnd(row.s), b: vnd(row.b), d: vnd(g.sellBackLoss) }) })
    lines.push({ key: 'lossPct', text: t('maths.lossPctLine', { pct: pct(g.sellBackLossPct, false) }) })
    lines.push({
      key: 'breakEven',
      text: t('maths.breakEvenLine', { pct: formatPct(g.breakEvenPct, lang, { signed: false, decimals: 2 }) }),
    })
  }

  return (
    <Card variant="sunken" testID={testID}>
      {lines.map((l) => (
        <Text key={l.key} variant="ledger" testID={testID ? `${testID}-${l.key}` : undefined}>
          {l.text}
        </Text>
      ))}
      <View style={styles.source}>
        <Text variant="ledgerSmall" tone="inkMuted" testID={testID ? `${testID}-source` : undefined}>
          {fetched
            ? t('maths.source', { endpoint, utc: fetched.utc, local: fetched.local, offset: fetched.offset })
            : t('maths.sourceNoTime', { endpoint })}
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  source: { marginTop: spacing.xs },
})
