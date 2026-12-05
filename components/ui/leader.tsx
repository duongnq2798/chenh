/**
 * A receipt line: label, a dotted leader, the amount right-aligned ("Mua vào ........ 150,000,000 ₫").
 * Label in the interface voice (`body`), amount in the ledger voice (`ledgerLarge`), leader 1.5 dp dotted
 * `lineStrong`. The row is read as one element: "{label}: {value}" unless `accessibilityLabel` says otherwise.
 * When the two do not fit on one line the amount wraps under the label, still right-aligned.
 */
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { spacing, type TypeStep } from '@/constants/theme'
import { Rule } from './rules'
import { Text, type TextTone } from './text'

export interface LeaderProps {
  /** Left side: words (rendered in `labelVariant`) or a node. */
  label: ReactNode
  /** Right side: an already formatted amount (rendered in `valueVariant`) or a node such as <Money />. */
  value: ReactNode
  labelVariant?: TypeStep
  valueVariant?: TypeStep
  labelTone?: TextTone
  valueTone?: TextTone
  /** Spoken label for the whole row; default "{label}: {value}" when both are strings. */
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Leader({
  label,
  value,
  labelVariant = 'body',
  valueVariant = 'ledgerLarge',
  labelTone = 'ink',
  valueTone = 'ink',
  accessibilityLabel,
  style,
  testID,
}: LeaderProps) {
  const spoken =
    accessibilityLabel ?? (typeof label === 'string' && typeof value === 'string' ? `${label}: ${value}` : undefined)
  return (
    <View testID={testID} accessible={spoken !== undefined} accessibilityLabel={spoken} style={[styles.row, style]}>
      {typeof label === 'string' ? (
        <Text variant={labelVariant} tone={labelTone}>
          {label}
        </Text>
      ) : (
        label
      )}
      <View style={styles.leader}>
        <Rule kind="dotted" />
      </View>
      {typeof value === 'string' ? (
        <Text variant={valueVariant} tone={valueTone} style={styles.value}>
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: spacing.sm, minHeight: 28 },
  leader: { flex: 1, minWidth: spacing.md, marginBottom: 6 },
  value: { textAlign: 'right', marginLeft: 'auto' },
})
