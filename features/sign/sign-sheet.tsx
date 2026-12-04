/**
 * The Sign sheet (DESIGN §9.5): what will be recorded, in full, then the hold control.
 * Opened from Result's sticky "Sign this board". The report is exactly the confirmed board plus the optional
 * shop name; the server adds the reporter address and (when verified) the Seeker Genesis Token.
 * On a confirmed devnet signature it closes and opens the Sealed receipt (`/sealed?sig=…`) unless `onSealed`
 * is given.
 */
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AddressText, Button, Divider, Money, Text, typeStyle, useColors } from '@/components/ui'
import { layout, radii, spacing } from '@/constants/theme'
import type { ReportDraft } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { useReducedMotion } from '@/utils/a11y'
import { dualTime, parseReportTime } from '@/utils/time'
import { SeekerLine } from '@/features/session/seeker-line'
import { SessionCard } from '@/features/session/session-card'
import { seekerState } from '@/features/session/session'
import { useStoredSession } from '@/features/session/session-store'
import { KIND_KEY, PER_UNIT_KEY } from './labels'
import { SHOP_MAX_CHARS, withShop } from './shop'
import { HoldToSign, SignStatusCard } from './sign-control'
import type { SealedResult } from './sign-machine'
import { useSignBoard } from './use-sign-board'

/** Kept for the next board in this run ("keeps the last value", DESIGN §9.5). */
let lastShop = ''

export interface SignSheetProps {
  visible: boolean
  /** The confirmed board (from lib/report buildReportDraft). */
  draft: ReportDraft
  onClose: () => void
  onSealed?: (result: SealedResult) => void
  /** Off for reasons outside the flow, with the reason ("Signing needs the internet"). */
  disabledReason?: string
}

export function SignSheet({ visible, draft, onClose, onSealed, disabledReason }: SignSheetProps) {
  const { t } = useT()
  const colors = useColors()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const session = useStoredSession()
  const [shop, setShop] = useState(draft.shop ?? lastShop)
  const [showImg, setShowImg] = useState(false)

  const signed = useMemo(() => withShop(draft, shop), [draft, shop])
  const board = useSignBoard(signed, {
    onSealed: (result) => {
      onClose()
      if (onSealed) onSealed(result)
      else router.push({ pathname: '/sealed', params: { sig: result.signature } })
    },
  })

  const close = () => {
    if (board.busy) return // one sign at a time; the wallet sheet is already open
    board.reset()
    onClose()
  }

  const seen = parseReportTime(draft.t)
  const seenTimes = seen ? dualTime(seen) : null
  const unitLabel = t(PER_UNIT_KEY[draft.u])

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'fade' : 'slide'}
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable
          testID="sign-sheet-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('sign.notNow')}
          importantForAccessibility="no"
        />
        <KeyboardAvoidingView behavior="height" style={styles.sheetWrap}>
          <View
            testID="sign-sheet"
            style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: spacing.lg + insets.bottom }]}
            accessibilityViewIsModal
          >
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text variant="display">{t('sign.title')}</Text>
              <Text variant="body" tone="inkMuted">
                {t('sign.sentence')}
              </Text>

              <View style={styles.field}>
                <Text variant="bodyStrong" nativeID="sign-shop-label">
                  {t('sign.shop')}
                </Text>
                <TextInput
                  testID="sign-shop"
                  value={shop}
                  onChangeText={(v) => {
                    setShop(v)
                    lastShop = v
                  }}
                  maxLength={SHOP_MAX_CHARS}
                  editable={!board.busy}
                  accessibilityLabelledBy="sign-shop-label"
                  accessibilityLabel={t('sign.shop')}
                  autoCapitalize="words"
                  autoCorrect={false}
                  style={[
                    typeStyle('human'),
                    styles.input,
                    { color: colors.ink, backgroundColor: colors.surfaceSunken, borderColor: colors.lineStrong },
                  ]}
                  placeholderTextColor={colors.inkMuted}
                />
              </View>

              <Divider />
              <Text variant="heading">{t('sign.whatRecorded')}</Text>
              <View style={styles.block} testID="sign-recorded">
                {signed.rows.map((row) => (
                  <View key={row.k} style={styles.rowBlock}>
                    <Text variant="bodyStrong">
                      {t('boards.kindUnit', { kind: t(KIND_KEY[row.k]), unit: unitLabel })}
                    </Text>
                    {row.b !== undefined ? (
                      <View style={styles.line}>
                        <Text variant="small" tone="inkMuted" style={styles.side}>
                          {t('side.b')}
                        </Text>
                        <Money amount={row.b} variant="ledger" />
                      </View>
                    ) : null}
                    {row.s !== undefined ? (
                      <View style={styles.line}>
                        <Text variant="small" tone="inkMuted" style={styles.side}>
                          {t('side.s')}
                        </Text>
                        <Money amount={row.s} variant="ledger" />
                      </View>
                    ) : null}
                  </View>
                ))}
                {seenTimes ? (
                  <Text variant="ledger">
                    {t('sealed.seen', { utc: seenTimes.utc, local: seenTimes.local, offset: seenTimes.offset })}
                  </Text>
                ) : null}
                {signed.shop ? <Text variant="human">{signed.shop}</Text> : null}
                {session ? (
                  <View style={styles.rowBlock}>
                    <Text variant="caption" tone="inkMuted">
                      {t('session.address')}
                    </Text>
                    <AddressText value={session.address} label={t('session.address')} testID="sign-reporter" />
                  </View>
                ) : null}
                {draft.img ? (
                  <View style={styles.rowBlock}>
                    <Button
                      label={showImg ? t('sign.hideFingerprint') : t('sign.showFingerprint')}
                      variant="text"
                      onPress={() => setShowImg((v) => !v)}
                      testID="sign-fingerprint-toggle"
                    />
                    {showImg ? (
                      <AddressText value={draft.img} label={t('sign.fingerprint')} testID="sign-fingerprint" />
                    ) : null}
                  </View>
                ) : null}
                <Text variant="small" tone="inkMuted">
                  {t('sign.photoStays')}
                </Text>
              </View>

              {session ? <SeekerLine state={seekerState(session)} context="sign" testID="sign-seeker" /> : null}
            </ScrollView>

            <View style={styles.actions}>
              <SignStatusCard board={board} />
              {session ? (
                <HoldToSign board={board} disabled={Boolean(disabledReason)} disabledReason={disabledReason} />
              ) : (
                <SessionCard reason={t('sign.signInFirst')} />
              )}
              <Button
                label={t('sign.notNow')}
                variant="text"
                onPress={close}
                disabled={board.busy}
                testID="sign-not-now"
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheetWrap: { width: '100%', maxHeight: '92%' },
  sheet: {
    borderTopLeftRadius: radii.paper,
    borderTopRightRadius: radii.paper,
    elevation: 8,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexShrink: 1,
  },
  content: { padding: spacing.gutter, gap: spacing.md },
  field: { gap: spacing.xs },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radii.control, paddingHorizontal: spacing.md },
  block: { gap: spacing.sm },
  rowBlock: { gap: spacing.xxs },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  side: { minWidth: 96 },
  actions: { paddingHorizontal: spacing.gutter, gap: spacing.sm },
})
