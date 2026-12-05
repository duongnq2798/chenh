/**
 * The row × side grid (DESIGN §8 Slot, §9.3), set as the ledger of the slip: columns in the board's own order,
 * Mua vào then Bán ra, each with its helper line; one row per gold kind, a dotted rule between rows. Two voices
 * only: the interface voice for words, the ledger voice (Plex Mono, right-aligned) for every price.
 * A slot is a well:
 * - empty: `surfaceSunken`, dashed `lineStrong` edge, a dotted blank line where the price goes
 * - target while a chip is held: `surface`, 2 dp `gold` edge
 * - typed: `surfaceSunken`, solid `lineStrong` edge, the price in ink
 * - from a chip (locked): `goldTint`, `gold` edge, the lock icon, the price in ink
 * - in error: `dangerTint`, 2 dp `danger` edge, the alert glyph; the reason under the row with the fix when there is one
 */
import { Pressable, StyleSheet, View } from 'react-native'
import { AlertGlyph, Button, LockIcon, Rule, Text, useColors } from '@/components/ui'
import { radii, spacing } from '@/constants/theme'
import { groupDigits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import type { Kind, Unit } from '@/shared/gold'
import { KIND_KEY } from '@/features/sign/labels'
import { SIDES, type RowView, type SlotView, type Suggestion } from './board-state'
import { issueSentence, SIDE_HEAD_KEY, slotCode, SUGGESTION_KEY } from './copy'

export interface SlotGridProps {
  rows: RowView[]
  unit: Unit
  /** A chip is held: every slot is a target. */
  holding: boolean
  onSlot: (slot: SlotView) => void
  onFix: (suggestion: Suggestion) => void
  onSwap: (kind: Kind) => void
}

export function SlotGrid({ rows, unit, holding, onSlot, onFix, onSwap }: SlotGridProps) {
  const { t } = useT()
  return (
    <View style={styles.grid} testID="slot-grid">
      <View style={styles.pair}>
        {SIDES.map((side) => (
          <View key={side} style={styles.cell}>
            <Text variant="bodyStrong">{t(SIDE_HEAD_KEY[side])}</Text>
            <Text variant="small" tone="inkMuted">
              {t(side === 'b' ? 'confirm.colBuyHelp' : 'confirm.colSellHelp')}
            </Text>
          </View>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row.kind} style={styles.grid}>
          <Rule kind="dotted" />
          <SlotRow row={row} unit={unit} holding={holding} onSlot={onSlot} onFix={onFix} onSwap={onSwap} />
        </View>
      ))}
    </View>
  )
}

function SlotRow({ row, unit, holding, onSlot, onFix, onSwap }: { row: RowView } & Omit<SlotGridProps, 'rows'>) {
  const { t, lang } = useT()
  const colors = useColors()
  const bad = [row.b, row.s].find((s) => s.issue)
  return (
    <View style={styles.row} testID={`slot-row-${row.kind}`}>
      <Text variant="label">{t(KIND_KEY[row.kind])}</Text>
      <View style={styles.pair}>
        <Slot slot={row.b} holding={holding} onPress={() => onSlot(row.b)} reversed={row.reversed} />
        <Slot slot={row.s} holding={holding} onPress={() => onSlot(row.s)} reversed={row.reversed} />
      </View>
      {bad?.issue ? (
        <View style={styles.issue} testID={`slot-issue-${bad.kind}-${bad.side}`} accessibilityLiveRegion="polite">
          <View style={styles.issueLine}>
            <AlertGlyph size={16} color={colors.danger} />
            <Text variant="small" tone="danger" style={styles.grow} nativeID={`slot-issue-text-${bad.key}`}>
              {`${slotCode(t, bad.kind, bad.side)}: ${issueSentence(t, lang, bad.issue, bad.value, unit)}`}
            </Text>
          </View>
          {bad.issue.suggestion ? (
            <Button
              label={t(SUGGESTION_KEY[bad.issue.suggestion])}
              variant="text"
              onPress={() => onFix(bad.issue!.suggestion!)}
              testID={`slot-fix-${bad.kind}-${bad.side}`}
            />
          ) : null}
        </View>
      ) : row.reversed ? (
        <View style={styles.issue} testID={`slot-issue-${row.kind}`} accessibilityLiveRegion="polite">
          <View style={styles.issueLine}>
            <AlertGlyph size={16} color={colors.danger} />
            <Text variant="small" tone="danger" style={styles.grow}>
              {t('confirm.flagBuyAboveSell')}
            </Text>
          </View>
          <Button
            label={t('confirm.swap')}
            variant="text"
            onPress={() => onSwap(row.kind)}
            testID={`slot-swap-${row.kind}`}
          />
        </View>
      ) : null}
    </View>
  )
}

function Slot({
  slot,
  holding,
  reversed,
  onPress,
}: {
  slot: SlotView
  holding: boolean
  reversed: boolean
  onPress: () => void
}) {
  const { t, lang } = useT()
  const colors = useColors()
  const filled = slot.entry !== null
  const error = Boolean(slot.issue) || reversed
  const code = slotCode(t, slot.kind, slot.side)
  const shown = slot.value !== null ? groupDigits(slot.value, lang) : null
  const label = !filled
    ? t('confirm.slotEmpty', { slot: code })
    : error
      ? t('confirm.slotError', { slot: code, value: shown ?? '?' })
      : t('confirm.slotFilled', { slot: code, value: shown ?? '?' })
  const fromChip = slot.entry?.from === 'chip'
  const guessed = slot.entry?.from === 'chip' && slot.entry.guessed

  const fill = error
    ? colors.dangerTint
    : holding && !filled
      ? colors.surface
      : fromChip
        ? colors.goldTint
        : colors.surfaceSunken
  const edge = error ? colors.danger : holding || fromChip ? colors.gold : colors.lineStrong

  return (
    <Pressable
      testID={`slot-${slot.kind}-${slot.side}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t(holding ? 'confirm.slotHintAssign' : 'confirm.slotHintEdit')}
      style={({ pressed }) => [
        styles.slot,
        styles.cell,
        {
          backgroundColor: fill,
          borderColor: edge,
          borderStyle: filled || holding || error ? 'solid' : 'dashed',
          borderWidth: error || holding ? 2 : filled ? 1 : 1.5,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {filled ? (
        <View style={styles.valueLine}>
          {error ? (
            <AlertGlyph size={16} color={colors.danger} />
          ) : fromChip ? (
            <LockIcon size={16} strokeWidth={2} color={colors.gold} />
          ) : null}
          <Text
            variant="ledgerLarge"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={styles.value}
            importantForAccessibility="no"
          >
            {shown ?? '?'}
          </Text>
        </View>
      ) : (
        <View style={styles.blank}>
          <Rule kind="dotted" />
        </View>
      )}
      {guessed ? (
        <Text variant="caption" tone="inkMuted" align="right" importantForAccessibility="no">
          {t('confirm.guessed')}
        </Text>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  grid: { gap: spacing.md },
  pair: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1, minWidth: 0 },
  row: { gap: spacing.xs },
  slot: {
    minHeight: 56,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
  },
  valueLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  value: { flex: 1, textAlign: 'right' },
  blank: { paddingTop: spacing.md, paddingHorizontal: spacing.xxs },
  grow: { flex: 1 },
  issue: { gap: spacing.xxs },
  issueLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
})
