/**
 * Buttons say what happens ("Scan a board", "Looks right"). At least 48 dp tall, `control` radius.
 * - primary: `ink` fill (one per screen)
 * - secondary: outlined in `lineStrong`
 * - seal: `seal` fill, reserved for signing (DESIGN §5.2)
 * - text: a link-coloured text button (still 48 dp to touch)
 * A disabled button can carry its reason, shown under it and read with it.
 */
import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { radii, spacing } from '@/constants/theme'
import { Text, type TextTone } from './text'
import { useColors } from './theme'

export type ButtonVariant = 'primary' | 'secondary' | 'seal' | 'text'

export interface ButtonProps {
  label: string
  onPress?: () => void
  variant?: ButtonVariant
  disabled?: boolean
  /** Shown under a disabled button, e.g. "Signing needs the internet". */
  disabledReason?: string
  /** Shows a spinner and reads as busy; the label stays (it names the action). */
  loading?: boolean
  /** Something to the left of the label (a glyph). */
  icon?: ReactNode
  accessibilityHint?: string
  /** Stretch to the content width (default true except for `text`). */
  block?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  disabledReason,
  loading = false,
  icon,
  accessibilityHint,
  block,
  style,
  testID,
}: ButtonProps) {
  const colors = useColors()
  const inactive = disabled || loading
  const stretch = block ?? variant !== 'text'

  const fill =
    variant === 'primary'
      ? colors.ink
      : variant === 'seal'
        ? colors.seal
        : variant === 'secondary'
          ? colors.surface
          : 'transparent'
  const tone: TextTone =
    variant === 'primary' ? 'onInk' : variant === 'seal' ? 'onSeal' : variant === 'text' ? 'link' : 'ink'

  return (
    <View style={[stretch ? styles.block : styles.inline, style]}>
      <Pressable
        testID={testID}
        onPress={inactive ? undefined : onPress}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={disabled && disabledReason ? disabledReason : accessibilityHint}
        accessibilityState={{ disabled: inactive, busy: loading }}
        android_ripple={variant === 'text' ? undefined : { color: colors.line }}
        style={({ pressed }) => [
          styles.base,
          variant === 'text' ? styles.textBase : null,
          {
            backgroundColor: fill,
            borderColor: variant === 'secondary' ? colors.lineStrong : 'transparent',
            opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors[tone]} importantForAccessibility="no" />
        ) : icon ? (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {icon}
          </View>
        ) : null}
        <Text variant="button" tone={tone} align="center">
          {label}
        </Text>
      </Pressable>
      {disabled && disabledReason ? (
        <Text variant="small" tone="inkMuted" align={stretch ? 'center' : 'left'} importantForAccessibility="no">
          {disabledReason}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  block: { alignSelf: 'stretch', gap: spacing.xs },
  inline: { alignSelf: 'flex-start', gap: spacing.xs },
  base: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: radii.control,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  textBase: { paddingHorizontal: spacing.sm },
})
