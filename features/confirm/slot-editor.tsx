/**
 * Manual entry for one slot: a numeric keypad, the board multiplier spelled out, the full amount it becomes and the
 * same range check as the grid. Used when there are no chips, to correct a chip, or to clear a slot.
 * Direction A: a paper sheet from the bottom (`surface`, top hairline, elevation 8). The price is typed into a
 * sunken well in the ledger voice, the amount it becomes is written under it like a line on a slip, Save is the
 * gold-leaf action, Clear and Cancel are quiet.
 * The sheet's body mounts each time it opens, so the field always starts from the slot's current number.
 */
import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { AlertGlyph, Button, Rule, Text, useColors } from '@/components/ui'
import { elevation, radii, spacing, typography } from '@/constants/theme'
import { formatVnd, groupDigits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import type { Unit } from '@/shared/gold'
import type { Scale } from '@/features/scan/parse-board'
import { checkValue, parseTyped } from './board-state'
import { issueSentence } from './copy'

export interface SlotEditorProps {
  visible: boolean
  title: string
  unit: Unit
  scale: Scale
  /** The number as on the board (before the multiplier), to start from. */
  initial: number | null
  canClear: boolean
  onSave: (number: number) => void
  onClear: () => void
  onClose: () => void
}

export function SlotEditor(props: SlotEditorProps) {
  const { visible, initial, onClose } = props
  const colors = useColors()

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        {/* Touch only, like the sign sheet's backdrop: no key click, no key focus, hidden from screen readers.
            Cancel and Back stay the way out for keyboards and screen readers. */}
        <Pressable
          style={styles.fill}
          onPress={onClose}
          focusable={false}
          accessible={false}
          importantForAccessibility="no"
          testID="slot-editor-backdrop"
        >
          <View style={[styles.fill, styles.scrim, { backgroundColor: colors.shadow }]} />
        </Pressable>
        {visible ? <EditorSheet key={initial ?? 'empty'} {...props} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  )
}

function EditorSheet({ title, unit, scale, initial, canClear, onSave, onClear, onClose }: SlotEditorProps) {
  const { t, lang } = useT()
  const colors = useColors()
  const [text, setText] = useState(() => (initial ? String(initial) : ''))

  const number = parseTyped(text)
  const value = number === null ? null : Math.round(number * scale)
  const issue = value === null ? null : checkValue(value, unit, scale)
  const invalid = text.trim().length > 0 && number === null

  return (
    <View
      testID="slot-editor"
      style={[
        styles.sheet,
        {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          shadowColor: colors.shadow,
        },
      ]}
      accessibilityViewIsModal
    >
      <View style={[styles.grabber, { backgroundColor: colors.lineStrong }]} importantForAccessibility="no" />
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="small" tone="inkMuted">
        {t('confirm.editLabel')}
      </Text>
      <View style={styles.inputRow}>
        <TextInput
          testID="slot-editor-input"
          value={text}
          onChangeText={setText}
          keyboardType="number-pad"
          inputMode="numeric"
          autoFocus
          maxLength={15}
          accessibilityLabel={t('confirm.editLabel')}
          placeholder="0"
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.focus}
          style={[
            styles.input,
            typography.ledgerLarge,
            {
              color: colors.ink,
              backgroundColor: colors.surfaceSunken,
              borderColor: invalid || issue ? colors.danger : colors.lineStrong,
            },
          ]}
          onSubmitEditing={() => {
            if (number !== null) onSave(number)
          }}
        />
        {scale !== 1 ? (
          <Text variant="ledger" tone="inkMuted">
            {t('confirm.editTimes', { n: groupDigits(scale, lang) })}
          </Text>
        ) : null}
      </View>
      {value !== null ? (
        <View style={styles.preview}>
          <Rule kind="dotted" />
          <Text variant="ledgerLarge" align="right" testID="slot-editor-preview" accessibilityLiveRegion="polite">
            {t('confirm.editPreview', { value: formatVnd(value, lang) })}
          </Text>
        </View>
      ) : null}
      {invalid ? (
        <View style={styles.issueLine}>
          <AlertGlyph size={16} color={colors.danger} />
          <Text variant="small" tone="danger" style={styles.grow} testID="slot-editor-invalid">
            {t('confirm.editInvalid')}
          </Text>
        </View>
      ) : issue ? (
        <View style={styles.issueLine}>
          <AlertGlyph size={16} color={colors.danger} />
          <Text variant="small" tone="danger" style={styles.grow} testID="slot-editor-issue">
            {issueSentence(t, lang, issue, value, unit)}
          </Text>
        </View>
      ) : null}
      <Button
        label={t('confirm.save')}
        disabled={number === null}
        onPress={() => {
          if (number !== null) onSave(number)
        }}
        testID="slot-editor-save"
      />
      <View style={styles.row}>
        {canClear ? (
          <Button label={t('confirm.clear')} variant="ghost" onPress={onClear} testID="slot-editor-clear" />
        ) : (
          <View />
        )}
        <Button label={t('common.cancel')} variant="ghost" onPress={onClose} testID="slot-editor-cancel" />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: { opacity: 0.45 },
  sheet: {
    borderTopLeftRadius: radii.control,
    borderTopRightRadius: radii.control,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
    elevation: elevation.sheet,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: spacing.xs, opacity: 0.6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 52,
    borderRadius: radii.control,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    includeFontPadding: true,
  },
  preview: { gap: spacing.xs },
  issueLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  grow: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
})
