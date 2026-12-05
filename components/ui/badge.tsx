/**
 * A small `pill` tag in `caption` with an optional glyph, 26 dp tall. Neutral = `ink` on `surfaceSunken`
 * (the "Verified Seeker" and "Test input" look: no hue of its own, DESIGN §5.2). `gold` = `gold` on `goldTint`
 * (the "+27.6%" beside the big number). State tones use their tint pair.
 */
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { radii, spacing } from '@/constants/theme'
import { Text, type TextTone } from './text'
import { useColors } from './theme'

export type BadgeTone = 'neutral' | 'gold' | 'ok' | 'warn' | 'danger' | 'seal'

export interface BadgeProps {
  label: string
  tone?: BadgeTone
  glyph?: ReactNode
  /** Spoken label when it differs from the visible words. */
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Badge({ label, tone = 'neutral', glyph, accessibilityLabel, style, testID }: BadgeProps) {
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
            : tone === 'gold'
              ? colors.goldTint
              : colors.surfaceSunken
  const text: TextTone = tone === 'neutral' ? 'ink' : tone
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      style={[styles.badge, { backgroundColor: bg }, style]}
    >
      {glyph ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {glyph}
        </View>
      ) : null}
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
    gap: spacing.xs + 2,
    minHeight: 26,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
  },
})
