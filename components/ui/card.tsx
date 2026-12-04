/**
 * Paper: `surface`, `paper` radius, a hairline `line` border and no elevation (DESIGN §6).
 * `sunken` is the well (maths panel, inputs); `dashed` is the empty state outline.
 * Pass `onPress` to make the whole card one button (give it an accessibilityLabel).
 */
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { radii, spacing } from '@/constants/theme'
import { useColors } from './theme'

export type CardVariant = 'surface' | 'sunken' | 'dashed' | 'seal'

export interface CardProps {
  variant?: CardVariant
  onPress?: () => void
  accessibilityLabel?: string
  accessibilityHint?: string
  style?: StyleProp<ViewStyle>
  testID?: string
  children?: ReactNode
}

export function Card({
  variant = 'surface',
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
  children,
}: CardProps) {
  const colors = useColors()
  const look: ViewStyle =
    variant === 'sunken'
      ? { backgroundColor: colors.surfaceSunken, borderColor: colors.surfaceSunken }
      : variant === 'dashed'
        ? { backgroundColor: colors.surface, borderColor: colors.lineStrong, borderStyle: 'dashed' }
        : variant === 'seal'
          ? { backgroundColor: colors.sealTint, borderColor: colors.sealTint }
          : { backgroundColor: colors.surface, borderColor: colors.line }

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        android_ripple={{ color: colors.line }}
        style={({ pressed }) => [styles.card, look, { opacity: pressed ? 0.9 : 1 }, style]}
      >
        {children}
      </Pressable>
    )
  }
  return (
    <View testID={testID} style={[styles.card, look, style]}>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.paper,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
})
