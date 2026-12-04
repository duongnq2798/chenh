/**
 * Manual entry for one slot: a numeric keypad, the board multiplier spelled out, the full amount it becomes and the
 * same range check as the grid. Used when there are no chips, to correct a chip, or to clear a slot.
 */
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Button, Text, useColors } from '@/components/ui'
import { radii, spacing, typography } from '@/constants/theme'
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

export function SlotEditor({
  visible,
  title,
  unit,
  scale,
  initial,
  canClear,
  onSave,
  onClear,
  onClose,
}: SlotEditorProps) {
  const { t, lang } = useT()
  const colors = useColors()
  const [text, setText] = useState('')

  useEffect(() => {
    if (visible) setText(initial ? String(initial) : '')
  }, [visible, initial])

  const number = parseTyped(text)
  const value = number === null ? null : Math.round(number * scale)
  const issue = value === null ? null : checkValue(value, unit, scale)
  const invalid = text.trim().length > 0 && number === null

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <Pressable
          style={[styles.fill, styles.backdrop]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          testID="slot-editor-backdrop"
        />
        <View
          testID="slot-editor"
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.line }]}
          accessibilityViewIsModal
        >
          <Text variant="heading">{title}</Text>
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
                { color: colors.ink, backgroundColor: colors.surfaceSunken, borderColor: colors.lineStrong },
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
            <Text variant="ledger" testID="slot-editor-preview" accessibilityLiveRegion="polite">
              {t('confirm.editPreview', { value: formatVnd(value, lang) })}
            </Text>
          ) : null}
          {invalid ? (
            <Text variant="small" tone="danger" testID="slot-editor-invalid">
              {t('confirm.editInvalid')}
            </Text>
          ) : issue ? (
            <Text variant="small" tone="danger" testID="slot-editor-issue">
              {issueSentence(t, lang, issue, value, unit)}
            </Text>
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
              <Button label={t('confirm.clear')} variant="text" onPress={onClear} testID="slot-editor-clear" />
            ) : null}
            <Button label={t('common.cancel')} variant="text" onPress={onClose} testID="slot-editor-cancel" />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    borderTopLeftRadius: radii.paper,
    borderTopRightRadius: radii.paper,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.sm,
    elevation: 8,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.control,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    includeFontPadding: true,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
})
