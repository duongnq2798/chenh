/**
 * The hold control and its status card (DESIGN §3).
 * - Full width, 64 dp, `seal` fill, `onSeal` label, a double-ring seal glyph on the left.
 * - Holding: the face fills left to right in a darker seal tone over 600 ms (scaleX, linear: it is a timer);
 *   under reduced motion the fill fades in instead. Early release unwinds over 200 ms and shows the hint.
 * - TalkBack / Switch Access: a plain activation signs at once; so does Settings → Sign with a single tap.
 * - Busy phases show their words and disable the control. "Sealed" is never shown here: the receipt screen does.
 */
import { useEffect, useState } from 'react'
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native'
import { AlertGlyph, Button, ExternalLink, Text, useColors } from '@/components/ui'
import { layout, motion, radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { useReducedMotion, useScreenReader } from '@/utils/a11y'
import { usePrefs } from '@/utils/prefs'
import { phaseLabelKey } from './sign-machine'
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
        useNativeDriver: true,
      }).start()
    } else if (board.busy) {
      fill.stopAnimation()
      fill.setValue(1)
    } else {
      Animated.timing(fill, {
        toValue: 0,
        duration: reduced ? motion.duration.reduced : motion.holdReleaseMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start()
    }
  }, [holding, board.busy, fill, reduced])

  const label = t(phaseLabelKey(board.phase, { singleTap: tapMode }))
  const fillStyle = reduced ? { opacity: fill } : { transform: [{ scaleX: fill }], transformOrigin: 'left' as const }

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
        style={[styles.control, { backgroundColor: colors.seal, opacity: disabled || board.blocker ? 0.45 : 1 }]}
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.fillBase, { backgroundColor: 'rgba(0,0,0,0.22)' }, fillStyle]}
        />
        <SealFaceGlyph />
        <Text variant="button" tone="onSeal" style={styles.label}>
          {label}
        </Text>
      </Pressable>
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

/** The 24 dp double ring on the control's face. */
function SealFaceGlyph() {
  const colors = useColors()
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.ring, { borderColor: colors.onSeal }]}
    >
      <View style={[styles.innerRing, { borderColor: colors.onSeal }]} />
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

  return (
    <View
      testID={error.kind === 'declined' ? 'sign-declined' : error.kind === 'pending' ? 'sign-pending' : 'sign-failed'}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: error.kind === 'pending' ? colors.warn : colors.danger },
      ]}
    >
      <View style={styles.row} accessible accessibilityRole="alert">
        <AlertGlyph size={20} color={error.kind === 'pending' ? colors.warn : colors.danger} />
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
      {error.kind !== 'pending' ? (
        <Button label={t('common.close')} variant="text" onPress={board.reset} testID="sign-error-dismiss" />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, alignSelf: 'stretch' },
  control: {
    minHeight: layout.signHeight,
    borderRadius: radii.control,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  fillBase: { borderRadius: radii.control },
  label: { flex: 1 },
  ring: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  innerRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  card: { borderWidth: 1, borderRadius: radii.paper, padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  grow: { flex: 1, gap: spacing.xxs },
})
