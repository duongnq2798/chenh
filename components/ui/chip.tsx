/**
 * A compact chip: 36 dp visible, `pill`, with hit slop up to 48 dp (DESIGN §6). Used for filter and choice chips
 * and for the header "Connect" chip (pass `icon` and a longer `accessibilityLabel`).
 * - idle: `surface` fill, `lineStrong` border (>= 3:1), ink label
 * - selected: gold leaf, the material you touch. `goldTint` fill, `gold` border, SemiBold label, and the state
 *   read out (colour is never the only signal: the fill shape and weight change too)
 * The board's number chips (NumberChip) are a Confirm-screen component, not this one.
 */
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { fontFamily, layout, radii, spacing } from '@/constants/theme'
import { Text } from './text'
import { useColors } from './theme'

export interface ChipProps {
  /** The visible words. */
  label: string
  selected?: boolean
  onPress?: () => void
  disabled?: boolean
  /** An icon left of the label (e.g. <WalletIcon size={18} color={colors.ink} />); decorative. */
  icon?: ReactNode
  /** 'ledger' sets the words in IBM Plex Mono, for machine values (the header's .skr name or short address). */
  voice?: 'interface' | 'ledger'
  /** Spoken label when it says more than the visible words ("Connect with Seeker" for "Connect"). */
  accessibilityLabel?: string
  accessibilityHint?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

const HEIGHT = layout.chipHeight
const SLOP = (48 - HEIGHT) / 2

export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  icon,
  voice = 'interface',
  accessibilityLabel,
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
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.chip,
        icon ? styles.withIcon : null,
        {
          backgroundColor: selected ? colors.goldTint : colors.surface,
          borderColor: selected ? colors.gold : colors.lineStrong,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {icon}
        </View>
      ) : null}
      <Text
        variant={voice === 'ledger' ? 'ledger' : 'label'}
        tone="ink"
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={selected ? styles.selectedLabel : null}
      >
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  withIcon: { paddingLeft: spacing.sm + 2, paddingRight: spacing.md + 2 },
  selectedLabel: { fontFamily: fontFamily.uiSemiBold },
})
