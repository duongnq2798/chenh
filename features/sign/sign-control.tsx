/**
 * The hold control and its status card (DESIGN §3, direction A "Tiệm vàng").
 * - Full width, 64 dp, lacquer `seal` fill with the shared 1 dp inner frame, `onSeal` label, the double-ring seal
 *   glyph on the left (seal-face.tsx).
 * - Holding: `sealDeep` grows over the face from the left (scaleX, linear: it is a timer, 600 ms) and the glyph's
 *   inner ring closes as an arc; the label reads "Keep holding". Under reduced motion nothing slides: the deep fill
 *   fades in over the same time, and the glyph's inner arc still closes in place, because it is the hold timer's only
 *   clear progress cue (`sealDeep` over `seal` is below 3:1, so the fade alone cannot say when to let go). Early
 *   release unwinds over 200 ms and shows the hint.
 * - Busy phases (preparing, wallet, sending, confirming): the face stays deep, the glyph whole, the phase words
 *   on the label and a small spinner at the right; the control is disabled.
 * - TalkBack / Switch Access: a plain activation signs at once; so does Settings → Sign with a single tap.
 * - When the wallet is asked a second time in one attempt, a line under the control says why (sign-machine
 *   retryNoteKey), only while preparing or in the wallet.
 * - "Sealed" is never shown here: the receipt screen does.
 */
import { useEffect, useState } from 'react'
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, View } from 'react-native'
import { AlertGlyph, Button, ExternalLink, Text, useColors } from '@/components/ui'
import { elevation, layout, motion, radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { useReducedMotion, useScreenReader } from '@/utils/a11y'
import { usePrefs } from '@/utils/prefs'
import { SealFace } from './seal-face'
import { phaseLabelKey, retryNoteKey } from './sign-machine'
import type { UseSignBoard } from './use-sign-board'

export interface HoldToSignProps {
  board: UseSignBoard
  /** Off for reasons outside the flow (offline, sample board). Shown under the control. */
  disabled?: boolean
  disabledReason?: string
  testID?: string
}

export function HoldToSign({ board, disabled = false, disabledReason, testID = 'sign-hold' }: HoldToSignProps) {
  const { t } = useT()
  const colors = useColors()
  const reduced = useReducedMotion()
  const screenReader = useScreenReader()
  const { singleTapSign } = usePrefs()
  const [fill] = useState(() => new Animated.Value(0))
  const tapMode = singleTapSign || screenReader

  const inactive = disabled || board.busy || board.blocker !== null
  const holding = board.phase === 'holding'

  useEffect(() => {
    if (holding) {
      fill.setValue(0)
      Animated.timing(fill, {
        toValue: 1,
        duration: motion.holdToSealMs,
        easing: Easing.linear,
        // The same value draws the glyph's arc (an SVG prop), so it runs on the JS driver; 600 ms is cheap.
        useNativeDriver: false,
      }).start()
    } else if (board.busy) {
      fill.stopAnimation()
      fill.setValue(1)
    } else {
      Animated.timing(fill, {
        toValue: 0,
        duration: reduced ? motion.duration.reduced : motion.holdReleaseMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start()
    }
  }, [holding, board.busy, fill, reduced])

  const label = t(phaseLabelKey(board.phase, { singleTap: tapMode }))
  // Announced by useSignBoard when the wallet phase starts, so no live region here (it would be read twice).
  const retryKey = retryNoteKey(board.phase, board.retry)
  const fillStyle = reduced ? { opacity: fill } : { transform: [{ scaleX: fill }], transformOrigin: 'left' as const }
  const off = disabled || board.blocker !== null

  return (
    <View style={styles.wrap}>
      <Pressable
        testID={testID}
        disabled={inactive}
        onPressIn={tapMode || inactive ? undefined : board.pressIn}
        onPressOut={tapMode || inactive ? undefined : board.pressOut}
        onPress={tapMode && !inactive ? board.activate : undefined}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t('sign.a11yHint')}
        accessibilityState={{ disabled: inactive, busy: board.busy }}
        accessibilityActions={[{ name: 'activate', label: t('sign.title') }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate' && !inactive) board.activate()
        }}
        style={[
          styles.control,
          {
            backgroundColor: colors.seal,
            borderColor: colors.sealDeep,
            shadowColor: colors.shadow,
            elevation: off || holding ? elevation.flat : elevation.button,
            opacity: off ? 0.45 : 1,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.sealDeep }, fillStyle]}
        />
        <View
          pointerEvents="none"
          importantForAccessibility="no"
          style={[styles.frame, { borderColor: colors.sealFrame }]}
        />
        {/* The arc closes under reduced motion too: an in-place progress ring, not movement across the screen. */}
        <SealFace size={28} progress={tapMode ? undefined : fill} closed={!holding} />
        <Text variant="button" tone="onSeal" style={styles.label} numberOfLines={2}>
          {label}
        </Text>
        {board.busy ? <ActivityIndicator size="small" color={colors.onSeal} importantForAccessibility="no" /> : null}
      </Pressable>
      {retryKey ? (
        <Text variant="small" tone="inkMuted" align="center" testID="sign-retry">
          {t(retryKey)}
        </Text>
      ) : null}
      {board.hint && !tapMode ? (
        <Text variant="small" tone="inkMuted" align="center" accessibilityLiveRegion="polite" testID="sign-hint">
          {t('sign.keepHolding')}
        </Text>
      ) : null}
      {disabled && disabledReason ? (
        <Text variant="small" tone="inkMuted" align="center" testID="sign-disabled-reason">
          {disabledReason}
        </Text>
      ) : null}
    </View>
  )
}

/** Declined, failed or "may still be recorded", above the control. Nothing when idle or busy. */
export function SignStatusCard({ board }: { board: UseSignBoard }) {
  const { t } = useT()
  const colors = useColors()
  const error = board.error
  if (!error || (board.phase !== 'declined' && board.phase !== 'failed' && board.phase !== 'holding')) return null

  const title =
    error.kind === 'declined'
      ? t('sign.declined')
      : error.kind === 'pending'
        ? t('sign.pending')
        : t('sign.failed', { reason: t(error.key) })

  const pending = error.kind === 'pending'
  return (
    <View
      testID={error.kind === 'declined' ? 'sign-declined' : pending ? 'sign-pending' : 'sign-failed'}
      style={[
        styles.card,
        {
          backgroundColor: pending ? colors.warnTint : colors.dangerTint,
          borderColor: pending ? colors.warn : colors.danger,
        },
      ]}
    >
      <View style={styles.row} accessible accessibilityRole="alert">
        <AlertGlyph size={20} color={pending ? colors.warn : colors.danger} />
        <View style={styles.grow}>
          <Text variant="bodyStrong">{title}</Text>
          {error.kind !== 'declined' ? (
            <Text variant="ledgerSmall" tone="inkMuted">
              {t('ui.errorCode', { code: error.code })}
            </Text>
          ) : null}
        </View>
      </View>
      {error.explorer ? (
        <ExternalLink
          label={t('sealed.explorerDevnet')}
          url={error.explorer}
          variant="small"
          testID="sign-error-explorer"
        />
      ) : null}
      {!pending ? (
        <Button
          label={t('common.close')}
          variant="ghost"
          size="md"
          onPress={board.reset}
          style={styles.dismiss}
          testID="sign-error-dismiss"
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, alignSelf: 'stretch' },
  control: {
    minHeight: layout.signHeight,
    borderRadius: radii.control,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  frame: {
    position: 'absolute',
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderWidth: 1,
    borderRadius: radii.control - 4,
  },
  label: { flex: 1 },
  card: { borderWidth: 1, borderRadius: radii.control, padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  grow: { flex: 1, gap: spacing.xxs },
  dismiss: { alignSelf: 'flex-end' },
})
