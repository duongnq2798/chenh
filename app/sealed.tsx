/**
 * Sealed: the receipt of a board this phone signed (DESIGN §9.6). Reached from the Sign sheet after a confirmed
 * devnet signature, and again from Boards (own reports) with `/sealed?sig=<signature>`.
 * Shows only what was recorded: the canonical report the wallet signed, the devnet signature in full, the path
 * (signed transaction or signed message anchored by Chênh) and the explorer link. No "Board #N" and no "recorded at"
 * time: the contract returns neither a stable number nor the chain's blockTime, so only "Seen" and
 * "Confirmed on Solana devnet" are said.
 */
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { AccessibilityInfo, Animated, Easing, findNodeHandle, StyleSheet, Text as RNText, View } from 'react-native'
import {
  AddressText,
  Badge,
  Button,
  Card,
  CheckGlyph,
  Divider,
  ExternalLink,
  Money,
  Screen,
  SealMark,
  StateCard,
  Text,
} from '@/components/ui'
import { motion, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { useReducedMotion } from '@/utils/a11y'
import { dualTime, parseReportTime } from '@/utils/time'
import { KIND_KEY, PER_UNIT_KEY } from '@/features/sign/labels'
import { isSealedLoaded, useSealed } from '@/features/sign/sealed-store'
import type { SealedResult } from '@/features/sign/sign-machine'

export default function SealedScreen() {
  const { t } = useT()
  const router = useRouter()
  const { sig } = useLocalSearchParams<{ sig?: string }>()
  const receipt = useSealed(typeof sig === 'string' && sig ? sig : undefined)

  if (!receipt) {
    return (
      <Screen title={t('sealed.screenTitle')} edges={['left', 'right', 'bottom']} testID="screen-sealed">
        {isSealedLoaded() ? (
          <StateCard
            kind="empty"
            title={t('sealed.emptyTitle')}
            body={t('sealed.emptyBody')}
            actionLabel={t('sealed.goToday')}
            onAction={() => router.dismissTo('/')}
            testID="sealed-empty"
          />
        ) : (
          <StateCard kind="loading" lines={4} hero />
        )}
      </Screen>
    )
  }

  return <Receipt receipt={receipt} />
}

function Receipt({ receipt }: { receipt: SealedResult }) {
  const { t } = useT()
  const router = useRouter()
  const reduced = useReducedMotion()
  const { report } = receipt
  const seen = parseReportTime(report.t)
  const seenTimes = seen ? dualTime(seen) : null
  const unitLabel = t(PER_UNIT_KEY[report.u])

  // The stamp lands: scale 1.25 -> 1, opacity 0 -> 1, tilt 0 -> -6° (520 ms); reduced motion: a 120 ms
  // crossfade at the final tilt. Then the receipt fades in.
  const [stamp] = useState(() => new Animated.Value(0))
  const [body] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const [x1, y1, x2, y2] = motion.easing.stamp
    Animated.sequence([
      Animated.timing(stamp, {
        toValue: 1,
        duration: reduced ? motion.duration.reduced : motion.duration.stamp,
        easing: reduced ? Easing.linear : Easing.bezier(x1, y1, x2, y2),
        useNativeDriver: true,
      }),
      Animated.timing(body, {
        toValue: 1,
        duration: reduced ? motion.duration.reduced : motion.duration.base,
        useNativeDriver: true,
      }),
    ]).start()
  }, [stamp, body, reduced])

  // Focus moves to the heading on arrival.
  const heading = useRef<ComponentRef<typeof RNText>>(null)
  useEffect(() => {
    const id = setTimeout(() => {
      const node = heading.current ? findNodeHandle(heading.current) : null
      if (node) AccessibilityInfo.setAccessibilityFocus(node)
    }, 300)
    return () => clearTimeout(id)
  }, [])

  const tilt = `${motion.sealTiltDeg}deg`
  const stampStyle = reduced
    ? { opacity: stamp, transform: [{ rotate: tilt }] }
    : {
        opacity: stamp,
        transform: [
          { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) },
          { rotate: stamp.interpolate({ inputRange: [0, 1], outputRange: ['0deg', tilt] }) },
        ],
      }

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-sealed">
      <View style={styles.stampArea}>
        <Animated.View style={stampStyle}>
          <SealMark
            variant="stamped"
            time={seenTimes ? `${seenTimes.utc} UTC` : undefined}
            network={t('sealed.stampNetwork')}
            testID="sealed-stamp"
          />
        </Animated.View>
      </View>

      <Card variant="seal">
        <Text variant="heading" ref={heading} testID="sealed-heading">
          {t('sealed.heading')}
        </Text>
        <View style={styles.inline}>
          <CheckGlyph size={16} />
          <Text variant="small">{t('sealed.confirmed')}</Text>
        </View>
      </Card>

      <Animated.View style={[styles.stack, { opacity: body }]}>
        <Card testID="sealed-receipt">
          <Text variant="caption" tone="inkMuted">
            {t('sealed.youSigned')}
          </Text>
          {report.rows.map((row) => (
            <View key={row.k} style={styles.rowBlock}>
              <Text variant="bodyStrong">{t('boards.kindUnit', { kind: t(KIND_KEY[row.k]), unit: unitLabel })}</Text>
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
            <Text variant="ledger" testID="sealed-seen">
              {t('sealed.seen', { utc: seenTimes.utc, local: seenTimes.local, offset: seenTimes.offset })}
            </Text>
          ) : null}
          {report.shop ? (
            <Text variant="human" testID="sealed-shop">
              {report.shop}
            </Text>
          ) : null}
          {report.sgt ? (
            <Badge label={t('boards.verifiedSeeker')} glyph={<CheckGlyph size={14} />} testID="sealed-seeker" />
          ) : null}

          <Divider />
          <Text variant="caption" tone="inkMuted">
            {t('sealed.signature')}
          </Text>
          <AddressText value={receipt.signature} label={t('sealed.signature')} testID="sealed-signature" />
          <Text variant="bodyStrong" testID="sealed-path">
            {receipt.path === 'A' ? t('sealed.pathA') : t('sealed.pathB')}
          </Text>
          <Text variant="caption" tone="inkMuted">
            {t('session.address')}
          </Text>
          <AddressText value={report.r} label={t('session.address')} testID="sealed-reporter" />
          <ExternalLink label={t('sealed.explorerDevnet')} url={receipt.explorer} testID="sealed-explorer" />
        </Card>

        <Button
          label={t('sealed.viewBoards')}
          onPress={() => router.dismissTo('/boards')}
          testID="sealed-view-boards"
        />
        <Button
          label={t('sealed.scanAnother')}
          variant="secondary"
          onPress={() => router.dismissTo('/scan')}
          testID="sealed-scan-another"
        />
      </Animated.View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  stampArea: { alignItems: 'center', paddingVertical: spacing.lg },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stack: { gap: spacing.md },
  rowBlock: { gap: spacing.xxs },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  side: { minWidth: 96 },
})
