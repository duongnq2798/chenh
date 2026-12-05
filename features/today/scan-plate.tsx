/**
 * Today's one primary action, "Scan a board", as a raised gold-leaf plate (DESIGN §8 Button `primary`, §9.1): the
 * `goldLeaf` fill with its 1 dp `gold` edge and decorative inner frame, elevation 2 (flat while pressed), a viewfinder
 * in a sunken seat, the action in `button` and one short line under it saying what you get, a chevron to Scan.
 * One voice (Be Vietnam Pro). One accessible button named "Scan a board"; the short line is its hint.
 * Built here because the kit Button carries a single label.
 */
import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronRightIcon, ScanIcon, Text, useColors } from '@/components/ui'
import { elevation, radii, spacing } from '@/constants/theme'

export interface ScanPlateProps {
  label: string
  lead: string
  onPress: () => void
  testID?: string
}

export function ScanPlate({ label, lead, onPress, testID }: ScanPlateProps) {
  const colors = useColors()
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={lead}
      android_ripple={{ color: colors.goldFrame }}
      style={({ pressed }) => [
        styles.plate,
        {
          backgroundColor: colors.goldLeaf,
          borderColor: colors.gold,
          shadowColor: colors.shadow,
          elevation: pressed ? elevation.flat : elevation.button,
        },
      ]}
    >
      <View pointerEvents="none" style={[styles.frame, { borderColor: colors.goldFrame }]} />
      <View
        style={[styles.seat, { borderColor: colors.goldFrame }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <ScanIcon size={26} color={colors.onGoldLeaf} strokeWidth={1.75} />
      </View>
      <View style={styles.words}>
        <Text variant="button" tone="onGoldLeaf" maxFontSizeMultiplier={1.4}>
          {label}
        </Text>
        <Text variant="small" tone="onGoldLeaf" maxFontSizeMultiplier={1.4}>
          {lead}
        </Text>
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <ChevronRightIcon size={22} color={colors.onGoldLeaf} strokeWidth={1.75} />
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  plate: {
    minHeight: 72,
    borderRadius: radii.control,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    overflow: 'hidden',
  },
  frame: {
    position: 'absolute',
    top: 3,
    left: 3,
    right: 3,
    bottom: 3,
    borderWidth: 1,
    borderRadius: radii.control - 3,
  },
  seat: {
    width: 44,
    height: 44,
    borderRadius: radii.control - 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: spacing.xxs },
})
