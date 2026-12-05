/**
 * A tile for one derived number beside another (Result: "Sell back now" and "Break-even", C's layout):
 * a raised paper card with a muted label, the value in `figure` (Spectral, proportional figures) and a short caption.
 * Two tiles sit in a row; each takes `flex: 1`. The value is passed formatted (or as <Money variant="figure" />).
 * Read as one element: "{label}: {value}. {caption}" (pass `accessibilityLabel` when `value` is a node).
 */
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { elevation, radii, spacing } from '@/constants/theme'
import { Text } from './text'
import { useColors } from './theme'

export interface StatTileProps {
  label: string
  /** A formatted string ("+1.33%") or a node (<Money amount={…} variant="figure" signed />). */
  value: ReactNode
  caption?: string
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function StatTile({ label, value, caption, accessibilityLabel, style, testID }: StatTileProps) {
  const colors = useColors()
  const spoken =
    accessibilityLabel ?? (typeof value === 'string' ? `${label}: ${value}${caption ? `. ${caption}` : ''}` : undefined)
  return (
    <View
      testID={testID}
      accessible={spoken !== undefined}
      accessibilityLabel={spoken}
      style={[
        styles.tile,
        { backgroundColor: colors.surface, borderColor: colors.line, shadowColor: colors.shadow },
        style,
      ]}
    >
      <Text variant="small" tone="inkMuted">
        {label}
      </Text>
      {typeof value === 'string' ? <Text variant="figure">{value}</Text> : value}
      {caption ? <Text variant="small">{caption}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.card,
    elevation: elevation.card,
    padding: spacing.lg,
    gap: spacing.xxs,
  },
})
