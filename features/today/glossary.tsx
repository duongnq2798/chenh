/**
 * Today's small glossary (PLAN-TOP1 M2): a compact pill toggle, "What lượng, Mua vào, Bán ra mean", that opens a
 * sunken panel with the three facts a first-time reader needs to read a Vietnamese gold board:
 * 1 lượng = 37.5 g = 10 chỉ (docs/CONTRACT.md "Units and words"), Mua vào = what the shop pays you, Bán ra = what you
 * pay the shop. Words only, no numbers from any service.
 * Look: the Chip's idle material (`surface`, `lineStrong` edge, `pill`), 36 dp visible and 48 dp to touch, the info
 * icon on the left and a chevron that says open or closed; a disclosure, so it reads as a button with
 * `expanded` state, never as a selected chip. The panel is the maths panel's sunken well, interface voice only.
 */
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Card, ChevronDownIcon, ChevronUpIcon, InfoIcon, Text, useColors } from '@/components/ui'
import { layout, radii, spacing } from '@/constants/theme'
import { useT, type I18nKey } from '@/lib/i18n'

const LINES: { key: I18nKey; id: string }[] = [
  { key: 'today.glossaryLuong', id: 'luong' },
  { key: 'today.glossaryBuy', id: 'buy' },
  { key: 'today.glossarySell', id: 'sell' },
]

const SLOP = (48 - layout.chipHeight) / 2

export function Glossary({ testID = 'today-glossary' }: { testID?: string }) {
  const { t } = useT()
  const colors = useColors()
  const [open, setOpen] = useState(false)
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon

  return (
    <View style={styles.stack}>
      <Pressable
        testID={testID}
        onPress={() => setOpen((v) => !v)}
        hitSlop={{ top: SLOP, bottom: SLOP, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={t('today.glossary')}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.toggle,
          { backgroundColor: colors.surface, borderColor: colors.lineStrong, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <InfoIcon size={18} color={colors.ink} strokeWidth={1.75} />
        <Text variant="label" style={styles.shrink}>
          {t('today.glossary')}
        </Text>
        <Chevron size={18} color={colors.inkMuted} strokeWidth={1.75} />
      </Pressable>
      {open ? (
        <Card variant="sunken" testID={`${testID}-panel`} style={styles.panel}>
          {LINES.map((line) => (
            <Text key={line.id} variant="body" testID={`${testID}-${line.id}`}>
              {t(line.key)}
            </Text>
          ))}
        </Card>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm, alignItems: 'flex-start' },
  toggle: {
    minHeight: layout.chipHeight,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.md,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    maxWidth: '100%',
  },
  shrink: { flexShrink: 1 },
  panel: { gap: spacing.xs, alignSelf: 'stretch' },
})
