/**
 * Settings → "Check any address for a Seeker Genesis Token": input with inline validation, then the honest answer.
 * Direction A: the address is typed into a sunken well in the ledger voice; the answer is written into a sunken
 * block under the button (check glyph in `ok` when the token is there, plain words when it is not), with where it was
 * read from. Two voices: interface words, ledger for the address, mint and .skr name.
 */
import { useRef, useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { AddressText, AlertGlyph, Button, Card, CheckGlyph, StateCard, Text, useColors } from '@/components/ui'
import { radii, spacing, typography } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { isApiError } from '@/lib/api'
import { cleanAddress, lookupSeeker, type LookupResult } from './seeker-lookup'

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; address: string; result: LookupResult }
  | { kind: 'failed'; code: string }
  /** The server could not read it as a Solana address, although it passed the phone's own check. */
  | { kind: 'bad-address' }

export function SeekerCheckCard() {
  const { t } = useT()
  const colors = useColors()
  const [input, setInput] = useState('')
  const [tried, setTried] = useState(false)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const req = useRef(0)

  const address = cleanAddress(input)
  const showInvalid =
    state.kind === 'bad-address' || ((tried || input.trim().length >= 32) && input.trim().length > 0 && !address)

  const check = async () => {
    setTried(true)
    if (!address) return
    const id = ++req.current
    setState({ kind: 'loading' })
    try {
      const result = await lookupSeeker(address)
      if (id === req.current) setState({ kind: 'done', address, result })
    } catch (e) {
      if (id !== req.current) return
      // The server's own check: a key it cannot read is "Not a Solana address", not an outage.
      if (isApiError(e) && e.code === 'bad-address') {
        setState({ kind: 'bad-address' })
        return
      }
      setState({ kind: 'failed', code: errorCopy(e).code })
    }
  }

  return (
    <Card testID="seeker-check">
      <Text variant="heading" accessibilityRole="header">
        {t('settings.checkAddress')}
      </Text>
      <TextInput
        testID="seeker-check-input"
        value={input}
        onChangeText={(v) => {
          setInput(v)
          if (state.kind !== 'loading') setState({ kind: 'idle' })
        }}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        accessibilityLabel={t('settings.checkAddressInput')}
        accessibilityHint={showInvalid ? t('settings.notAnAddress') : undefined}
        placeholder={t('settings.checkAddressInput')}
        placeholderTextColor={colors.inkMuted}
        selectionColor={colors.focus}
        onSubmitEditing={() => void check()}
        style={[
          styles.input,
          typography.ledger,
          {
            color: colors.ink,
            backgroundColor: colors.surfaceSunken,
            borderColor: showInvalid ? colors.danger : colors.lineStrong,
          },
        ]}
      />
      {showInvalid ? (
        <View style={styles.line}>
          <AlertGlyph size={16} color={colors.danger} />
          <Text variant="small" tone="danger" testID="seeker-check-invalid" accessibilityLiveRegion="polite">
            {t('settings.notAnAddress')}
          </Text>
        </View>
      ) : null}
      <Button
        label={t('settings.check')}
        variant="secondary"
        onPress={() => void check()}
        loading={state.kind === 'loading'}
        disabled={input.trim().length === 0}
        testID="seeker-check-submit"
      />
      {state.kind === 'failed' ? (
        <StateCard
          kind="error"
          title={t('settings.checkFailed', { code: state.code })}
          onAction={() => void check()}
          testID="seeker-check-error"
        />
      ) : null}
      {state.kind === 'done' ? (
        <View
          style={[styles.result, { backgroundColor: colors.surfaceSunken }]}
          testID="seeker-check-result"
          accessibilityLiveRegion="polite"
        >
          {state.result.kind === 'holds' ? (
            <>
              <View style={styles.line}>
                <CheckGlyph size={18} color={colors.ok} />
                <Text variant="bodyStrong" testID="seeker-check-holds">
                  {t('settings.holdsSgt')}
                </Text>
              </View>
              <Text variant="caption" tone="inkMuted">
                {t('settings.sgtMint')}
              </Text>
              <AddressText value={state.result.mint} label={t('settings.sgtMint')} testID="seeker-check-mint" />
            </>
          ) : (
            <Text variant="bodyStrong" testID="seeker-check-none">
              {t('settings.noSgtAny')}
            </Text>
          )}
          {state.result.skr ? (
            <Text variant="ledger" testID="seeker-check-skr">
              {state.result.skr}
            </Text>
          ) : null}
          <Text variant="small" tone="inkMuted">
            {t('settings.checkMainnet')}
          </Text>
        </View>
      ) : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: radii.control, borderWidth: 1, paddingHorizontal: spacing.md },
  result: { gap: spacing.xs, borderRadius: radii.control, padding: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
})
