/**
 * A filter or choice chip: `pill`, 36 dp visible with a hit slop up to 48 dp (DESIGN §6).
 * Selected = `ink` fill with `onInk` text and the word state read out (colour is never the only signal).
 * The board's number chips (NumberChip) are a Confirm-screen component, not this one.
 */
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { radii, spacing } from '@/constants/theme'
import { Text } from './text'
import { useColors } from './theme'

export interface ChipProps {
  label: string
  selected?: boolean
  onPress?: () => void
  disabled?: boolean
  accessibilityHint?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

const HEIGHT = 36
const SLOP = (48 - HEIGHT) / 2

export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  accessibilityHint,
  style,
  testID,
}: ChipProps) {
  const colors = useColors()
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      hitSlop={{ top: SLOP, bottom: SLOP, left: 4, right: 4 }}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.ink : colors.surface,
          borderColor: selected ? colors.ink : colors.lineStrong,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <Text variant="caption" tone={selected ? 'onInk' : 'ink'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  chip: {
    minHeight: HEIGHT,
    minWidth: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
