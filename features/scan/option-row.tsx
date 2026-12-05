/**
 * One way into Confirm on the Scan screen ("Choose photo", "Type prices", a sample board): a 56 dp row on the slip
 * paper with its icon, the words, an optional second line and a chevron. The whole row is one button whose spoken
 * label is the visible words. `OptionList` stacks rows in one `surface` card with hairlines between them.
 */
import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronRightIcon, Text, useColors } from '@/components/ui'
import { radii, spacing } from '@/constants/theme'

export interface OptionRowProps {
  label: string
  /** A second line under the label (sample board: who took it and when). */
  detail?: string
  icon?: ReactNode
  onPress: () => void
  disabled?: boolean
  accessibilityLabel?: string
  accessibilityHint?: string
  testID?: string
}

export function OptionRow({
  label,
  detail,
  icon,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: OptionRowProps) {
  const colors = useColors()
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}, ${detail}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      android_ripple={{ color: colors.line }}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }]}
    >
      {icon ? (
        <View
          style={[styles.seat, { backgroundColor: colors.surfaceSunken }]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {icon}
        </View>
      ) : null}
      <View style={styles.words}>
        <Text variant="bodyStrong">{label}</Text>
        {detail ? (
          <Text variant="small" tone="inkMuted">
            {detail}
          </Text>
        ) : null}
      </View>
      <ChevronRightIcon size={20} color={colors.inkMuted} />
    </Pressable>
  )
}

/** Rows in one card, a hairline between each. Falsy children are skipped. */
export function OptionList({ children, testID }: { children: ReactNode; testID?: string }) {
  const colors = useColors()
  const rows = Children.toArray(children).filter(isValidElement)
  return (
    <View testID={testID} style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {rows.map((row, i) => (
        <Fragment key={row.key ?? i}>
          {i > 0 ? <View style={[styles.hairline, { backgroundColor: colors.line }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { borderRadius: radii.card, borderWidth: 1, overflow: 'hidden' },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  seat: { width: 40, height: 40, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0 },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg + 40 + spacing.md },
})
