/**
 * A card on the paper ground (DESIGN §6). For the two story objects use PaperSlip (the slip with torn edges) and
 * LacquerBoard (the world-price board); Card is everything else.
 * - surface: `surface` fill, hairline `line` border, `card` radius
 * - raised: surface plus elevation 1 (C's Result tiles, "Gold on Solana")
 * - sunken: the well (maths panel, inputs, notices), `control` radius
 * - dashed: the empty state outline, transparent on the paper, `lineStrong` dashes
 * - seal: `sealTint`, the receipt band
 * Pass `onPress` to make the whole card one button (give it an accessibilityLabel).
 */
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { elevation, radii, spacing } from '@/constants/theme'
import { useColors } from './theme'

export type CardVariant = 'surface' | 'raised' | 'sunken' | 'dashed' | 'seal'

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
      ? { backgroundColor: colors.surfaceSunken, borderColor: colors.surfaceSunken, borderRadius: radii.control }
      : variant === 'dashed'
        ? { backgroundColor: 'transparent', borderColor: colors.lineStrong, borderStyle: 'dashed', borderWidth: 1.5 }
        : variant === 'seal'
          ? { backgroundColor: colors.sealTint, borderColor: colors.sealTint }
          : variant === 'raised'
            ? {
                backgroundColor: colors.surface,
                borderColor: colors.line,
                elevation: elevation.card,
                shadowColor: colors.shadow,
              }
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
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
})
