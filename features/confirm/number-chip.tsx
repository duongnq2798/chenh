/**
 * NumberChip (DESIGN §8), direction A: one number read from the board, laid over the photo, in the ledger voice.
 * - loose: dark scrim fill, dashed white edge (reads on any photo)
 * - selected: lifted onto paper: `surface` fill, 2 dp `gold` edge, ink digits
 * - locked: gold leaf, the material you touch: `goldLeaf` fill, `gold` edge, the lock icon, and its slot code on a
 *   `goldTint` tag under it
 * - out of range: `dangerTint` fill, `danger` edge, the alert glyph (the lock stays when it is locked)
 * Colour is never the only signal: fill, edge, glyph and the spoken label all change.
 */
import { useEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { AlertGlyph, LockIcon, Text, useColors, type TextTone } from '@/components/ui'
import { layout, motion, radii, spacing } from '@/constants/theme'
import { useReducedMotion } from '@/utils/a11y'

export type ChipLook = 'loose' | 'selected' | 'locked'

export interface NumberChipProps {
  digits: string
  look: ChipLook
  /** The number does not fit the board unit (or cannot be read). */
  outOfRange: boolean
  /** Slot code under a locked chip, e.g. "SJC, Bán ra". */
  code?: string
  accessibilityLabel: string
  accessibilityHint?: string
  onPress: () => void
  style?: StyleProp<ViewStyle>
  testID?: string
}

const SLOP = (48 - layout.chipHeight) / 2

export function NumberChip({
  digits,
  look,
  outOfRange,
  code,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  style,
  testID,
}: NumberChipProps) {
  const colors = useColors()
  const reduced = useReducedMotion()
  const [scale] = useState(() => new Animated.Value(1))
  const wasLocked = useRef(look === 'locked')

  // Chip lock: 1 -> 0.96 -> 1 over `quick` (DESIGN §3.6); no movement under reduced motion.
  useEffect(() => {
    const locked = look === 'locked'
    if (locked && !wasLocked.current && !reduced) {
      const half = motion.duration.quick / 2
      Animated.sequence([
        Animated.timing(scale, { toValue: 0.96, duration: half, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: half, useNativeDriver: true }),
      ]).start()
    }
    wasLocked.current = locked
  }, [look, reduced, scale])

  const locked = look === 'locked'
  const selected = look === 'selected'
  const fill = outOfRange ? colors.dangerTint : locked ? colors.goldLeaf : selected ? colors.surface : colors.chipScrim
  const edge = outOfRange ? colors.danger : locked || selected ? colors.gold : colors.onChip
  const tone: TextTone = outOfRange ? 'danger' : locked ? 'onGoldLeaf' : selected ? 'ink' : 'onChip'

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        testID={testID}
        onPress={onPress}
        hitSlop={{ top: SLOP, bottom: SLOP, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ selected }}
        style={({ pressed }) => [
          styles.chip,
          {
            backgroundColor: fill,
            borderColor: edge,
            borderStyle: look === 'loose' && !outOfRange ? 'dashed' : 'solid',
            borderWidth: selected || outOfRange ? 2 : 1,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        {locked ? <LockIcon size={14} strokeWidth={2} color={colors[tone]} /> : null}
        {outOfRange ? <AlertGlyph size={14} color={colors.danger} /> : null}
        <Text variant="ledger" tone={tone} numberOfLines={1}>
          {digits}
        </Text>
      </Pressable>
      {locked && code ? (
        <View style={[styles.code, { backgroundColor: colors.goldTint, borderColor: colors.gold }]}>
          <Text variant="caption" tone="ink" numberOfLines={1} importantForAccessibility="no">
            {code}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  chip: {
    minHeight: layout.chipHeight,
    minWidth: layout.chipMinWidth,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  code: {
    alignSelf: 'center',
    marginTop: spacing.xxs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
})
