/** A decorative hairline in `line`; hidden from screen readers. Optional small label in the middle. */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { spacing } from '@/constants/theme'
import { Text } from './text'
import { useColors } from './theme'

export function Divider({ label, style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  const colors = useColors()
  if (!label) {
    return (
      <View
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={[styles.line, { backgroundColor: colors.line }, style]}
      />
    )
  }
  return (
    <View style={[styles.row, style]}>
      <View importantForAccessibility="no" style={[styles.line, styles.grow, { backgroundColor: colors.line }]} />
      <Text variant="caption" tone="inkMuted">
        {label}
      </Text>
      <View importantForAccessibility="no" style={[styles.line, styles.grow, { backgroundColor: colors.line }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  line: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
})
