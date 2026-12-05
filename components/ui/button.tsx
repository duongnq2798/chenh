/**
 * Buttons say what happens ("Scan a board", "Looks right"). At least 48 dp tall, `control` radius.
 * - primary: gold leaf. `goldLeaf` fill, 1 dp `gold` edge (required: the fill alone is 1.8:1 on paper), a
 *   decorative inner frame and elevation 2, like a raised metal plate. One per screen.
 * - seal: lacquer red, reserved for signing (DESIGN §5.2), same inner frame motif.
 * - secondary: `surface` with a `lineStrong` border.
 * - ghost: no fill, no border, ink label ("Not now", "Cancel").
 * - text: ink label with a gold-leaf underline ("Try a sample board"); still 48 dp to touch.
 * Primary and seal are 56 dp tall by default (`size="md"` for 48). A disabled button can carry its reason,
 * shown under it and read with it.
 */
import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { elevation, layout, radii, spacing } from '@/constants/theme'
import { Text, type TextTone } from './text'
import { useColors } from './theme'

export type ButtonVariant = 'primary' | 'secondary' | 'seal' | 'ghost' | 'text'
export type ButtonSize = 'md' | 'lg'

export interface ButtonProps {
  label: string
  onPress?: () => void
  variant?: ButtonVariant
  /** 'lg' = 56 dp, 'md' = 48 dp. Default: lg for primary and seal, md otherwise. */
  size?: ButtonSize
  disabled?: boolean
  /** Shown under a disabled button, e.g. "Signing needs the internet". */
  disabledReason?: string
  /** Shows a spinner and reads as busy; the label stays (it names the action). */
  loading?: boolean
  /** Something to the left of the label (an icon from icons.tsx, coloured by the caller or left default). */
  icon?: ReactNode
  accessibilityHint?: string
  /** Overrides the spoken label (defaults to `label`). */
  accessibilityLabel?: string
  /** Stretch to the content width (default true except for `text` and `ghost`). */
  block?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size,
  disabled = false,
  disabledReason,
  loading = false,
  icon,
  accessibilityHint,
  accessibilityLabel,
  block,
  style,
  testID,
}: ButtonProps) {
  const colors = useColors()
  const inactive = disabled || loading
  const plain = variant === 'text' || variant === 'ghost'
  const stretch = block ?? !plain
  const framed = variant === 'primary' || variant === 'seal'
  const height = (size ?? (framed ? 'lg' : 'md')) === 'lg' ? layout.primaryHeight : 48

  const fill =
    variant === 'primary'
      ? colors.goldLeaf
      : variant === 'seal'
        ? colors.seal
        : variant === 'secondary'
          ? colors.surface
          : 'transparent'
  const border = variant === 'primary' ? colors.gold : variant === 'secondary' ? colors.lineStrong : 'transparent'
  const tone: TextTone = variant === 'primary' ? 'onGoldLeaf' : variant === 'seal' ? 'onSeal' : 'ink'
  const frame = variant === 'primary' ? colors.goldFrame : colors.sealFrame

  return (
    <View style={[stretch ? styles.block : styles.inline, style]}>
      <Pressable
        testID={testID}
        onPress={inactive ? undefined : onPress}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={disabled && disabledReason ? disabledReason : accessibilityHint}
        accessibilityState={{ disabled: inactive, busy: loading }}
        android_ripple={plain ? undefined : { color: variant === 'seal' ? colors.sealDeep : colors.goldFrame }}
        style={({ pressed }) => [
          styles.base,
          plain ? styles.plainBase : null,
          {
            minHeight: height,
            backgroundColor: fill,
            borderColor: border,
            opacity: disabled ? 0.45 : pressed && plain ? 0.7 : 1,
          },
          framed && !disabled
            ? { elevation: pressed ? elevation.flat : elevation.button, shadowColor: colors.shadow }
            : null,
        ]}
      >
        {framed ? (
          <View pointerEvents="none" style={[styles.frame, { borderColor: frame }]} importantForAccessibility="no" />
        ) : null}
        {loading ? (
          <ActivityIndicator size="small" color={colors[tone]} importantForAccessibility="no" />
        ) : icon ? (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {icon}
          </View>
        ) : null}
        {variant === 'text' ? (
          <View style={[styles.underline, { borderBottomColor: colors.goldLeaf }]}>
            <Text variant="button" tone={tone} align="center">
              {label}
            </Text>
          </View>
        ) : (
          <Text variant="button" tone={tone} align="center">
            {label}
          </Text>
        )}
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
  plainBase: { paddingHorizontal: spacing.sm },
  frame: {
    position: 'absolute',
    top: 3,
    left: 3,
    right: 3,
    bottom: 3,
    borderWidth: 1,
    borderRadius: radii.control - 3,
  },
  underline: { borderBottomWidth: 2, paddingBottom: 1 },
})
