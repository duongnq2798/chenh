/**
 * The PAXG token line on Result (PLAN-TOP1 M6): CoinGecko's PAXG price per lượng (or per chỉ), and how far the token
 * trades from world gold, from the cross-check prices /api/gold/ref already returns. Labelled as a token price, not
 * world gold, and the per-lượng figure as Chênh's calculation from CoinGecko's PAXG price (KIT §5); the basis line
 * carries CoinGecko's per-token price and its time. Information only (no buy link, nothing to tap but the attribution). The words and numbers come from
 * `paxgRow` (result-figures.ts); with no PAXG price in cross[] the screen renders nothing here.
 * Look (direction A): a raised card like Gold on Solana's, the gold-tint token disc, the price in the ledger voice,
 * everything else in the interface voice; "Data provided by CoinGecko" inside the card, under the line it covers.
 */
import { StyleSheet, View } from 'react-native'
import { Attribution, Card, CoinIcon, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import type { TokenRow } from './result-figures'

export function PaxgRow({ row, testID = 'result-paxg-row' }: { row: TokenRow; testID?: string }) {
  const colors = useColors()
  return (
    <Card variant="raised" testID={testID} style={styles.card}>
      <View accessible accessibilityLabel={row.spoken} style={styles.lines}>
        <View style={styles.head}>
          <View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.disc, { backgroundColor: colors.goldTint, borderColor: colors.gold }]}
          >
            <CoinIcon size={18} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text variant="bodyStrong">{row.label}</Text>
            <Text variant="small" tone="inkMuted" testID={`${testID}-sub`}>
              {row.sub}
            </Text>
          </View>
          <View style={styles.amount}>
            <Text variant="ledgerLarge" align="right" testID={`${testID}-value`}>
              {row.valueText}
            </Text>
            <Text variant="small" tone="inkMuted" align="right">
              {row.unitText}
            </Text>
          </View>
        </View>
        <Text variant="body" testID={`${testID}-note`}>
          {row.note}
        </Text>
      </View>
      <Text variant="small" tone="inkMuted" testID={`${testID}-basis`}>
        {row.basis}
      </Text>
      <Attribution source="coingecko" testID="result-paxg-attribution-coingecko" />
    </Card>
  )
}

const DISC = 36

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  lines: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  amount: { alignItems: 'flex-end', flexShrink: 0 },
})
