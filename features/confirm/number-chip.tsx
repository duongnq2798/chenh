/**
 * NumberChip (DESIGN §8): one number read from the board, laid over the photo.
 * States: loose (scrim fill, dashed border), selected (focus ring), locked (gold tint, gold border, lock glyph and its
 * slot code), out of range (danger border and "!"). Colour is never the only signal: the label says the state.
 */
import { useEffect, useRef } from 'react'
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Text, useColors } from '@/components/ui'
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

/** A small padlock built from Views (no icon font in the bundle). Decorative. */
export function LockGlyph({ color, size = 12 }: { color: string; size?: number }) {
  const body = Math.round(size * 0.62)
  const shackle = Math.round(size * 0.58)
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}
    >
      <View
        style={{
          width: shackle,
          height: Math.round(size * 0.5),
          borderWidth: 1.5,
          borderBottomWidth: 0,
          borderColor: color,
          borderTopLeftRadius: shackle / 2,
          borderTopRightRadius: shackle / 2,
          marginBottom: -1,
        }}
      />
      <View style={{ width: size, height: body, backgroundColor: color, borderRadius: 2 }} />
    </View>
  )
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
  const scale = useRef(new Animated.Value(1)).current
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
  const fill = locked ? colors.goldTint : colors.chipScrim
  const border = outOfRange ? colors.danger : locked ? colors.gold : look === 'selected' ? colors.focus : colors.onChip
  const textTone = locked ? 'ink' : 'onChip'

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        testID={testID}
        onPress={onPress}
        hitSlop={{ top: SLOP, bottom: SLOP, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ selected: look === 'selected' }}
        style={({ pressed }) => [
          styles.chip,
          {
            backgroundColor: fill,
            borderColor: border,
            borderStyle: look === 'loose' && !outOfRange ? 'dashed' : 'solid',
            borderWidth: look === 'selected' ? 2 : 1,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        {locked ? <LockGlyph color={colors.gold} /> : null}
        {outOfRange ? (
          <Text variant="caption" tone={locked ? 'danger' : 'onChip'} importantForAccessibility="no">
            !
          </Text>
        ) : null}
        <Text variant="ledger" tone={textTone} numberOfLines={1}>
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
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  code: {
    alignSelf: 'center',
    marginTop: spacing.xxs,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
})
