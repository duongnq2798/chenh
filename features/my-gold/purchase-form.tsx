/** "Add a purchase": kind, weight and its unit, total price paid, day bought. Saved only on this phone. */
import { useState } from 'react'
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { Button, Card, Chip, Text, useColors } from '@/components/ui'
import { radii, spacing, typography } from '@/constants/theme'
import { formatVnd } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { KINDS, type Kind, type Unit } from '@/shared/gold'
import { KIND_KEY } from '@/features/sign/labels'
import { parseTyped } from '@/features/confirm/board-state'
import { addPurchase, checkPurchase, localDay, parseWeight, type PurchaseField } from './purchases'

export function PurchaseForm({ onDone }: { onDone: () => void }) {
  const { t, lang } = useT()
  const today = localDay(new Date())
  const [kind, setKind] = useState<Kind>('nhan9999')
  const [unit, setUnit] = useState<Unit>('chi')
  const [weight, setWeight] = useState('')
  const [paid, setPaid] = useState('')
  const [date, setDate] = useState(today)
  const [tried, setTried] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)

  const candidate = {
    kind,
    unit,
    weight: parseWeight(weight) ?? undefined,
    paid: parseTyped(paid) ?? undefined,
    date: date.trim(),
  }
  const bad = checkPurchase(candidate, today)
  const show = (f: PurchaseField) => tried && bad.includes(f)

  const save = async () => {
    setTried(true)
    if (bad.length || saving) return
    setSaving(true)
    setSaveError(false)
    try {
      await addPurchase({ kind, unit, weight: candidate.weight!, paid: candidate.paid!, date: candidate.date })
      onDone()
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card variant="raised" testID="my-gold-form">
      <Text variant="heading">{t('myGold.add')}</Text>

      <Text variant="label">{t('myGold.kind')}</Text>
      <View style={styles.chips}>
        {KINDS.map((k) => (
          <Chip
            key={k}
            label={t(KIND_KEY[k])}
            selected={kind === k}
            onPress={() => setKind(k)}
            testID={`my-gold-form-kind-${k}`}
          />
        ))}
      </View>

      <Field
        label={t('myGold.weight')}
        value={weight}
        onChangeText={setWeight}
        keyboardType="decimal-pad"
        error={show('weight') ? t('myGold.weightInvalid') : null}
        testID="my-gold-form-weight"
      />
      <View style={styles.chips}>
        {(['chi', 'luong'] as Unit[]).map((u) => (
          <Chip
            key={u}
            label={t(u === 'luong' ? 'unit.luong' : 'unit.chi')}
            selected={unit === u}
            onPress={() => setUnit(u)}
            testID={`my-gold-form-unit-${u}`}
          />
        ))}
      </View>

      <Field
        label={t('myGold.pricePaid')}
        hint={t('myGold.pricePaidHint')}
        value={paid}
        onChangeText={setPaid}
        keyboardType="number-pad"
        error={show('paid') ? t('myGold.paidInvalid') : null}
        testID="my-gold-form-paid"
      />
      {candidate.paid ? (
        <Text variant="ledger" tone="inkMuted" testID="my-gold-form-paid-preview">
          {t('confirm.editPreview', { value: formatVnd(candidate.paid, lang) })}
        </Text>
      ) : null}

      <Field
        label={t('myGold.date')}
        hint={t('myGold.dateHint', { example: today })}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={show('date') ? t('myGold.dateInvalid') : null}
        testID="my-gold-form-date"
      />

      {saveError ? (
        <Text variant="small" tone="danger" testID="my-gold-form-save-error">
          {t('myGold.saveFailed')}
        </Text>
      ) : null}
      <Button label={t('myGold.save')} onPress={() => void save()} loading={saving} testID="my-gold-form-save" />
      <Button label={t('common.cancel')} variant="text" onPress={onDone} testID="my-gold-form-cancel" />
    </Card>
  )
}

function Field({
  label,
  hint,
  error,
  testID,
  ...input
}: { label: string; hint?: string; error: string | null; testID: string } & TextInputProps) {
  const colors = useColors()
  return (
    <View style={styles.field}>
      <Text variant="label" nativeID={`${testID}-label`}>
        {label}
      </Text>
      {hint ? (
        <Text variant="small" tone="inkMuted">
          {hint}
        </Text>
      ) : null}
      <TextInput
        {...input}
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.inkMuted}
        selectionColor={colors.focus}
        style={[
          styles.input,
          typography.ledgerLarge,
          {
            color: colors.ink,
            backgroundColor: colors.surfaceSunken,
            borderColor: error ? colors.danger : colors.lineStrong,
          },
        ]}
      />
      {error ? (
        <Text variant="small" tone="danger" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { gap: spacing.xxs },
  input: { minHeight: 48, borderRadius: radii.control, borderWidth: 1, paddingHorizontal: spacing.md },
})
