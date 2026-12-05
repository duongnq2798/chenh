/**
 * The Sign sheet (DESIGN §9.5): what will be recorded, in full, then the hold control.
 * Look (direction A): a sheet of shop paper; what will be recorded is printed on a slip (dotted leaders, ledger
 * prices) whose corner shows the seal's progress: the empty dashed seat, the outline while the wallet is open, the
 * double ring once it is sent. The red stamp itself only lands on the Sealed receipt, after the chain confirms.
 * Opened from Result's sticky "Sign this board". The report is exactly the confirmed board plus the optional
 * shop name; the server adds the reporter address and (when verified) the Seeker Genesis Token.
 * On a confirmed devnet signature it closes and opens the Sealed receipt (`/sealed?sig=…`) unless `onSealed`
 * is given.
 */
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  AddressText,
  Button,
  Leader,
  moneyA11yLabel,
  PaperSlip,
  Perforation,
  SealMark,
  Text,
  typeStyle,
  useColors,
  type SealVariant,
} from '@/components/ui'
import { elevation, layout, radii, spacing } from '@/constants/theme'
import { formatVnd } from '@/lib/format'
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
import type { SealedResult, SignPhase } from './sign-machine'
import { useSignBoard } from './use-sign-board'

/** The seal in the slip's corner for each phase (DESIGN §2.1). Words are on the control, so it stays decorative. */
function sealForPhase(phase: SignPhase): SealVariant {
  if (phase === 'wallet') return 'outline'
  if (phase === 'sending' || phase === 'confirming' || phase === 'sealed') return 'ring'
  return 'dashed'
}

const PHASE_SEAL = 56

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
  const { t, lang } = useT()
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
        <View
          pointerEvents="none"
          importantForAccessibility="no"
          style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: colors.shadow }]}
        />
        {/* Touch only. A focusable backdrop takes focus when a hardware keyboard, D-pad or Switch Access leaves touch
            mode, and Space or Enter would then close the sheet (seen in CI when adb typed into the shop field).
            focusable={false} drops the key click; accessible={false} keeps it out of key focus on Android, where an
            accessible view stays focusable. "Not now" stays the keyboard and screen reader way out. */}
        <Pressable
          testID="sign-sheet-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={close}
          focusable={false}
          accessible={false}
          accessibilityRole="button"
          accessibilityLabel={t('sign.notNow')}
          importantForAccessibility="no"
        />
        {/* padding, not height: the dialog is edge to edge, so the window does not resize for the keyboard; padding keeps
            the hold control and "Not now" just above it while the slip scrolls. */}
        <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap}>
          <View
            testID="sign-sheet"
            style={[
              styles.sheet,
              { backgroundColor: colors.bg, shadowColor: colors.shadow, paddingBottom: spacing.lg + insets.bottom },
            ]}
            accessibilityViewIsModal
          >
            <View style={[styles.grabber, { backgroundColor: colors.lineStrong }]} importantForAccessibility="no" />
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text variant="display" accessibilityRole="header" testID="sign-title">
                {t('sign.title')}
              </Text>
              <Text variant="body" tone="inkMuted">
                {t('sign.sentence')}
              </Text>

              <View style={styles.field}>
                <Text variant="label" nativeID="sign-shop-label">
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
                    { color: colors.ink, backgroundColor: colors.surface, borderColor: colors.lineStrong },
                  ]}
                  placeholderTextColor={colors.inkMuted}
                />
              </View>

              <Text variant="heading" accessibilityRole="header">
                {t('sign.whatRecorded')}
              </Text>
              <PaperSlip testID="sign-recorded" contentStyle={styles.slip}>
                <View style={styles.slipHead}>
                  <View style={styles.grow}>
                    {seenTimes ? (
                      <Text variant="ledgerSmall" tone="inkMuted">
                        {t('sealed.seen', { utc: seenTimes.utc, local: seenTimes.local, offset: seenTimes.offset })}
                      </Text>
                    ) : null}
                    {signed.shop ? <Text variant="human">{signed.shop}</Text> : null}
                  </View>
                  <SealMark variant={sealForPhase(board.phase)} size={PHASE_SEAL} testID="sign-phase-seal" />
                </View>
                {signed.rows.map((row) => (
                  <View key={row.k} style={styles.rowBlock}>
                    <Text variant="bodyStrong">
                      {t('boards.kindUnit', { kind: t(KIND_KEY[row.k]), unit: unitLabel })}
                    </Text>
                    {row.b !== undefined ? (
                      <Leader
                        label={t('side.b')}
                        value={formatVnd(row.b, lang)}
                        accessibilityLabel={`${t('side.b')}: ${moneyA11yLabel(row.b, lang, t)}`}
                      />
                    ) : null}
                    {row.s !== undefined ? (
                      <Leader
                        label={t('side.s')}
                        value={formatVnd(row.s, lang)}
                        accessibilityLabel={`${t('side.s')}: ${moneyA11yLabel(row.s, lang, t)}`}
                      />
                    ) : null}
                  </View>
                ))}
                {session || draft.img ? <Perforation style={styles.perforation} /> : null}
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
              </PaperSlip>
              <Text variant="small" tone="inkMuted">
                {t('sign.photoStays')}
              </Text>

              {session ? <SeekerLine state={seekerState(session)} context="sign" testID="sign-seeker" /> : null}
            </ScrollView>

            <View style={[styles.actions, { borderTopColor: colors.line }]}>
              <SignStatusCard board={board} />
              {session ? (
                <HoldToSign board={board} disabled={Boolean(disabledReason)} disabledReason={disabledReason} />
              ) : (
                <SessionCard reason={t('sign.signInFirst')} />
              )}
              <Button
                label={t('sign.notNow')}
                variant="ghost"
                block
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
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  /** Same scrim as the slot editor: the warm shadow token at 45 %. */
  scrim: { opacity: 0.45 },
  sheetWrap: { width: '100%', maxHeight: '92%' },
  sheet: {
    borderTopLeftRadius: radii.control,
    borderTopRightRadius: radii.control,
    elevation: elevation.sheet,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexShrink: 1,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginTop: spacing.sm },
  content: { padding: spacing.gutter, gap: spacing.md },
  field: { gap: spacing.xs },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radii.control, paddingHorizontal: spacing.md },
  slip: { gap: spacing.md },
  slipHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  grow: { flex: 1, gap: spacing.xs },
  rowBlock: { gap: spacing.xs },
  perforation: { marginVertical: spacing.xs },
  actions: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
