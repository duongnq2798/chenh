/**
 * A small `pill` label in `caption` with an optional glyph. Neutral = `ink` on `surfaceSunken`
 * (the "Verified Seeker" look: no hue of its own, DESIGN §5.2). State tones use their tint pair.
 */
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { radii, spacing } from '@/constants/theme'
import { Text, type TextTone } from './text'
import { useColors } from './theme'

export type BadgeTone = 'neutral' | 'ok' | 'warn' | 'danger' | 'seal'

export interface BadgeProps {
  label: string
  tone?: BadgeTone
  glyph?: ReactNode
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Badge({ label, tone = 'neutral', glyph, style, testID }: BadgeProps) {
  const colors = useColors()
  const bg =
    tone === 'ok'
      ? colors.okTint
      : tone === 'warn'
        ? colors.warnTint
        : tone === 'danger'
          ? colors.dangerTint
          : tone === 'seal'
            ? colors.sealTint
            : colors.surfaceSunken
  const text: TextTone = tone === 'neutral' ? 'ink' : tone
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={[styles.badge, { backgroundColor: bg }, style]}>
      {glyph}
      <Text variant="caption" tone={text} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
  },
})
