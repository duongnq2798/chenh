/**
 * Sealed: the receipt of a board this phone signed (DESIGN §9.6). Reached from the Sign sheet after a confirmed
 * devnet signature, and again from Boards (own reports) with `/sealed?sig=<signature>`.
 * Shows only what was recorded: the canonical report the wallet signed, the devnet signature in full, the path
 * (signed transaction or signed message anchored by Chênh) and the explorer link. No "Board #N" and no chain
 * "recorded at" time: the contract returns neither a stable number nor the chain's blockTime. The only clock under
 * "Recorded" is when this phone saw the confirmation (`confirmedAt`), and the slip says so in words.
 *
 * Direction A: the paper slip with a `sealTint` band, the red seal (CHÊNH, the UTC date and time this phone saw the
 * confirmation, DEVNET) pressed onto its top-right corner, receipt lines with dotted leaders, a perforation, then the
 * signature block in groups of 4. The stamp never carries the observed ("Seen") time: a seal's clock reads as the
 * moment of sealing, and the observed time has its own "Seen" line.
 */
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { AccessibilityInfo, Animated, findNodeHandle, StyleSheet, Text as RNText, View } from 'react-native'
import {
  AddressText,
  Badge,
  Button,
  CheckGlyph,
  ExternalLink,
  InfoIcon,
  Leader,
  moneyA11yLabel,
  PaperSlip,
  Perforation,
  Screen,
  SealStamp,
  SLIP_PADDING,
  StateCard,
  Text,
  useColors,
} from '@/components/ui'
import { layout, motion, radii, spacing } from '@/constants/theme'
import { formatVnd } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { useReducedMotion } from '@/utils/a11y'
import { clockAt, dualTime, localOffsetMinutes, parseReportTime, utcDate } from '@/utils/time'
import { KIND_KEY, PER_UNIT_KEY } from '@/features/sign/labels'
import { isSealedLoaded, useSealed } from '@/features/sign/sealed-store'
import type { SealedResult } from '@/features/sign/sign-machine'

/** How far the stamp rises above the slip's top edge, dp (it overlaps the band, as a pressed seal would). */
const STAMP_RISE = 22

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

/** "2026-12-05" -> "05.12.2026", the date line inside the stamp. */
function stampDate(day: string): string {
  const [y, m, d] = day.split('-')
  return `${d}.${m}.${y}`
}

/** When this phone saw the confirmation, both clocks with their dates (local day may differ from the UTC day). */
function confirmedTimes(ms: number) {
  if (!Number.isFinite(ms) || ms <= 0) return null
  const at = new Date(ms)
  const offset = localOffsetMinutes(at)
  const dt = dualTime(at, offset, { seconds: true })
  const localDay = new Date(ms + offset * 60_000).toISOString().slice(0, 10)
  return {
    utc: `${utcDate(at)} ${dt.utc} UTC`,
    local: `${localDay} ${dt.local}`,
    offset: dt.offset,
    stampTime: clockAt(at),
    stampDate: stampDate(utcDate(at)),
  }
}

function Receipt({ receipt }: { receipt: SealedResult }) {
  const { t, lang } = useT()
  const router = useRouter()
  const colors = useColors()
  const reduced = useReducedMotion()
  const { report } = receipt
  const seen = parseReportTime(report.t)
  const seenTimes = seen ? dualTime(seen) : null
  const confirmed = confirmedTimes(receipt.confirmedAt)
  const unitLabel = t(PER_UNIT_KEY[report.u])

  // The stamp presses itself in (SealStamp `animate`: scale 1.25 -> 1, tilt 0 -> -6°, 520 ms; reduced motion: a
  // 120 ms crossfade). The signature block and the actions fade in once it has landed.
  const [body] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const run = Animated.timing(body, {
      toValue: 1,
      delay: reduced ? motion.duration.reduced : motion.duration.stamp,
      duration: reduced ? motion.duration.reduced : motion.duration.base,
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [body, reduced])

  // Focus moves to the heading on arrival.
  const heading = useRef<ComponentRef<typeof RNText>>(null)
  useEffect(() => {
    const id = setTimeout(() => {
      const node = heading.current ? findNodeHandle(heading.current) : null
      if (node) AccessibilityInfo.setAccessibilityFocus(node)
    }, 300)
    return () => clearTimeout(id)
  }, [])

  const side = (amount: number, label: string, testID: string) => (
    <Leader
      label={label}
      value={formatVnd(amount, lang)}
      accessibilityLabel={`${label}: ${moneyA11yLabel(amount, lang, t)}`}
      testID={testID}
    />
  )

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-sealed">
      <View style={styles.slipWrap}>
        <PaperSlip edges="bottom" contentStyle={styles.slipContent} testID="sealed-receipt">
          <View style={[styles.band, { backgroundColor: colors.sealTint }]}>
            <Text variant="title" ref={heading} accessibilityRole="header" testID="sealed-heading">
              {t('sealed.heading')}
            </Text>
          </View>

          <View style={styles.inner}>
            <Text variant="small" tone="inkMuted">
              {t('sealed.youSigned')}
            </Text>
            {report.rows.map((row) => (
              <View key={row.k} style={styles.rowBlock} testID={`sealed-row-${row.k}`}>
                <Text variant="bodyStrong">{t('boards.kindUnit', { kind: t(KIND_KEY[row.k]), unit: unitLabel })}</Text>
                {row.b !== undefined ? side(row.b, t('side.b'), `sealed-row-${row.k}-b`) : null}
                {row.s !== undefined ? side(row.s, t('side.s'), `sealed-row-${row.k}-s`) : null}
              </View>
            ))}
            {seenTimes ? (
              <Text variant="ledger" tone="inkMuted" testID="sealed-seen">
                {t('sealed.seen', { utc: seenTimes.utc, local: seenTimes.local, offset: seenTimes.offset })}
              </Text>
            ) : null}
            {report.shop ? (
              <Text variant="human" testID="sealed-shop">
                {report.shop}
              </Text>
            ) : null}
            {report.sgt ? (
              <Badge
                label={t('boards.verifiedSeeker')}
                tone="ok"
                glyph={<CheckGlyph size={14} />}
                style={styles.badge}
                testID="sealed-seeker"
              />
            ) : null}

            <Perforation />

            <Animated.View style={[styles.section, { opacity: body }]}>
              <View style={styles.kv}>
                <Text variant="bodyStrong">{t('sealed.signature')}</Text>
                <Text variant="small" tone="inkMuted" style={styles.kvRight} testID="sealed-path">
                  {receipt.path === 'A' ? t('sealed.pathA') : t('sealed.pathB')}
                </Text>
              </View>
              <View style={[styles.sunken, { backgroundColor: colors.surfaceSunken }]}>
                <AddressText value={receipt.signature} label={t('sealed.signature')} testID="sealed-signature" />
              </View>

              <View style={[styles.kv, styles.gapAbove]}>
                <Text variant="bodyStrong">{t('sealed.recorded')}</Text>
                <View style={[styles.inline, styles.kvRight]}>
                  <CheckGlyph size={16} />
                  <Text variant="small" tone="inkMuted" testID="sealed-confirmed">
                    {t('sealed.confirmed')}
                  </Text>
                </View>
              </View>
              {confirmed ? (
                <View style={styles.times} testID="sealed-confirmed-at">
                  <Leader
                    label={t('sealed.confirmedAtUtc')}
                    value={confirmed.utc}
                    labelVariant="small"
                    valueVariant="ledger"
                    testID="sealed-confirmed-utc"
                  />
                  <Leader
                    label={t('sealed.confirmedAtLocal', { offset: confirmed.offset })}
                    value={confirmed.local}
                    labelVariant="small"
                    valueVariant="ledger"
                    testID="sealed-confirmed-local"
                  />
                  <Text variant="small" tone="inkMuted">
                    {t('sealed.confirmedAtNote')}
                  </Text>
                </View>
              ) : null}

              <View style={[styles.gapAbove, styles.reporter]}>
                <Text variant="small" tone="inkMuted">
                  {t('session.address')}
                </Text>
                <AddressText
                  value={report.r}
                  variant="ledgerSmall"
                  tone="inkMuted"
                  label={t('session.address')}
                  testID="sealed-reporter"
                />
              </View>
              <ExternalLink label={t('sealed.explorerDevnet')} url={receipt.explorer} testID="sealed-explorer" />
            </Animated.View>
          </View>
        </PaperSlip>

        <SealStamp
          time={confirmed?.stampTime}
          date={confirmed?.stampDate}
          network={t('sealed.stampNetwork')}
          grainSeed={receipt.signature}
          animate
          style={styles.stamp}
          testID="sealed-stamp"
        />
      </View>

      <Animated.View style={[styles.after, { opacity: body }]}>
        <View style={styles.inline} testID="sealed-proof">
          <InfoIcon size={18} color={colors.inkMuted} />
          <Text variant="small" tone="inkMuted" style={styles.grow}>
            {t('boards.proof')}
          </Text>
        </View>
        <Button
          label={t('sealed.viewBoards')}
          onPress={() => router.dismissTo('/boards')}
          testID="sealed-view-boards"
        />
        <Button
          label={t('sealed.scanAnother')}
          variant="text"
          onPress={() => router.dismissTo('/scan')}
          testID="sealed-scan-another"
        />
      </Animated.View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  // Room above the slip for the part of the stamp that rises over its edge.
  slipWrap: { marginTop: STAMP_RISE + spacing.xs },
  slipContent: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: spacing.lg, gap: 0 },
  band: {
    paddingLeft: SLIP_PADDING,
    // The heading stops short of the stamp (136 dp, 2 dp from the right edge) so the seal never covers words.
    paddingRight: layout.sealSize - spacing.xs,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    minHeight: layout.sealSize - STAMP_RISE - spacing.lg,
    justifyContent: 'center',
  },
  inner: { paddingHorizontal: SLIP_PADDING, paddingTop: spacing.md, gap: spacing.xs },
  stamp: { position: 'absolute', right: 2, top: -STAMP_RISE },
  rowBlock: { gap: spacing.xxs, marginTop: spacing.xxs },
  badge: { alignSelf: 'flex-start', marginTop: spacing.xs },
  section: { gap: spacing.xs },
  kv: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: spacing.md,
  },
  kvRight: { marginLeft: 'auto' },
  gapAbove: { marginTop: spacing.md },
  sunken: { borderRadius: radii.paper, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  times: { gap: spacing.xxs },
  reporter: { gap: spacing.xxs },
  after: { gap: spacing.md, marginTop: spacing.xs },
  grow: { flex: 1 },
})
