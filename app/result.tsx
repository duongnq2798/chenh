/**
 * Result (DESIGN §9.4): the board the person confirmed (handed over with setDraft() from features/result) against
 * world gold from GET /api/gold/ref, computed with shared/gold.ts gap(). The one number (premium in VND and %),
 * the sell-back loss, break-even, "Show the maths", the PAXG token line (CoinGecko's price for the token, from the
 * same /api/gold/ref answer's cross[]; absent when cross[] has no PAXG), Gold on Solana, then the sticky
 * "Sign this board". Every world-gold number is labelled as Chênh's calculation from CoinGecko's XAU rate.
 * Look: direction A's paper slip for the board (seal seat, dotted leaders), then direction C's layout in A's
 * materials: the big number in Spectral, comparison bars on one honest scale, two tiles, the maths row.
 * The board prices show at once; only the comparison waits for the world price. With no fresh world price
 * (failed, or 24 h old) nothing CoinGecko-derived is shown, and the board can still be signed: the report holds only
 * the board. "Recorded" is said only after a confirmed devnet signature (the Sign flow polls for it).
 */
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  Attribution,
  Button,
  Card,
  Chip,
  ComparisonBars,
  Money,
  Screen,
  StatTile,
  StateCard,
  Text,
} from '@/components/ui'
import { spacing } from '@/constants/theme'
import { gap, type Kind, type Row } from '@/shared/gold'
import { formatPct } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { KIND_KEY, PER_UNIT_KEY } from '@/features/sign/labels'
import { SignBoardBar } from '@/features/sign/sign-board-bar'
import { freshness } from '@/features/today/freshness'
import { isOfflineError, useGoldRef, useNow } from '@/features/today/use-world'
import { whenWords } from '@/features/today/when'
import { BoardSlip } from '@/features/result/board-slip'
import { markDraftSealed, useDraft, type ResultDraft } from '@/features/result/draft-store'
import { GoldOnSolana } from '@/features/result/gold-on-solana'
import { MathsPanel, MathsToggle } from '@/features/result/maths-panel'
import { PaxgRow } from '@/features/result/paxg-row'
import { paxgRow, resultFigures } from '@/features/result/result-figures'
import { headline, pickRow } from '@/features/result/result-maths'

export default function ResultScreen() {
  const { t } = useT()
  const router = useRouter()
  const draft = useDraft()

  if (!draft || draft.report.rows.length === 0) {
    return (
      <Screen title={t('result.title')} edges={['left', 'right', 'bottom']} testID="screen-result">
        <StateCard
          kind="empty"
          title={t('result.noDraftTitle')}
          body={t('result.noDraftBody')}
          actionLabel={t('today.scanCta')}
          onAction={() => router.replace('/scan')}
          testID="result-empty"
        />
      </Screen>
    )
  }
  return <ResultView draft={draft} />
}

function ResultView({ draft }: { draft: ResultDraft }) {
  const { t, lang } = useT()
  const router = useRouter()
  const now = useNow()
  const ref = useGoldRef()
  const [kind, setKind] = useState<Kind | null>(null)
  const [showMaths, setShowMaths] = useState(false)

  const { report } = draft
  const row = pickRow(report.rows, kind) as Row
  const unitLabel = t(PER_UNIT_KEY[report.u])

  const data = ref.data
  const fetchedAt = data?.source.fetchedAt ?? data?.at
  const state = data ? freshness(fetchedAt, now) : 'expired'
  const offline = isOfflineError(ref.error)
  const world = data && state !== 'expired' ? data : null
  const g = world ? gap(row, report.u, world.vndPerOz) : null
  const h = g ? headline(g) : null
  const figures = g ? resultFigures(row, g, h, lang) : null
  const token = world ? paxgRow(world.cross, report.u, lang, { now }) : null
  const fetched = whenWords(fetchedAt, now, t)
  const retry = () => void ref.refetch()

  const disabledReason = draft.sample ? t('result.sampleNoSign') : offline ? t('result.signNeedsInternet') : undefined

  const footer = draft.sealedSignature ? (
    <Button
      label={t('result.openReceipt')}
      variant="secondary"
      onPress={() => router.push({ pathname: '/sealed', params: { sig: draft.sealedSignature as string } })}
      testID="result-open-receipt"
    />
  ) : (
    <SignBoardBar
      draft={report}
      disabledReason={disabledReason}
      onSealed={(result) => {
        markDraftSealed(draft.id, result.signature)
        router.push({ pathname: '/sealed', params: { sig: result.signature } })
      }}
    />
  )

  return (
    <Screen
      title={t('boards.kindUnit', { kind: t(KIND_KEY[row.k]), unit: unitLabel })}
      edges={['left', 'right']}
      footer={footer}
      testID="screen-result"
      refreshing={ref.isRefetching}
      onRefresh={retry}
    >
      {report.rows.length > 1 ? (
        <View style={styles.chips} accessibilityLabel={t('result.chooseRow')}>
          {report.rows.map((r) => (
            <Chip
              key={r.k}
              label={t(KIND_KEY[r.k])}
              selected={r.k === row.k}
              onPress={() => setKind(r.k)}
              testID={`result-kind-${r.k}`}
            />
          ))}
        </View>
      ) : null}

      <BoardSlip draft={draft} row={row} />

      {ref.isPending ? (
        <StateCard kind="loading" hero lines={3} testID="result-world-loading" />
      ) : !world ? (
        offline ? (
          <StateCard
            kind="offline"
            body={t('result.offlineNoWorld')}
            actionLabel={t('common.retry')}
            onAction={retry}
            testID="result-world-offline"
          />
        ) : (
          <StateCard
            kind="error"
            title={t('result.noWorld')}
            body={t('result.noWorldBody')}
            code={data ? undefined : errorCopy(ref.error).code}
            onAction={retry}
            testID="result-world-error"
          />
        )
      ) : (
        <View style={styles.stack}>
          {offline && fetched ? (
            <StateCard
              kind="offline"
              body={t('today.offlineWithPrice', { utc: fetched.utc, age: fetched.age })}
              testID="result-world-offline"
            />
          ) : state === 'stale' && fetched ? (
            <StateCard
              kind="stale"
              body={t('world.staleAge', { age: fetched.age })}
              actionLabel={t('common.retry')}
              onAction={retry}
              testID="result-world-stale"
            />
          ) : null}

          {h && g && figures ? (
            <>
              {/* The one number, Spectral on the paper: what this board asks above world gold. */}
              <View style={styles.hero} testID="result-gap">
                <Money
                  amount={h.amount}
                  format="compact"
                  signed
                  unit={report.u}
                  variant="monument"
                  testID="result-premium"
                />
                <Text variant="lead" testID="result-premium-words">
                  {h.mode === 'buy'
                    ? t('result.buyOnly', { pct: formatPct(h.pct, lang) })
                    : t(h.amount < 0 ? 'result.belowWorld' : 'result.aboveWorld', { pct: formatPct(h.pct, lang) })}
                </Text>
              </View>

              <Card variant="raised" testID="result-bars">
                <ComparisonBars rows={figures.bars} gapNote={figures.gapNote ?? undefined} testID="result-compare" />
                <Text variant="small" tone="inkMuted" style={styles.barsBasis} testID="result-bars-basis">
                  {figures.barsBasis}
                </Text>
              </Card>

              {figures.sellBack ? (
                <View style={styles.tiles}>
                  <StatTile
                    label={t('result.tileSellBack')}
                    value={figures.sellBack.value}
                    caption={figures.sellBack.caption}
                    accessibilityLabel={figures.sellBack.spoken}
                    testID="result-sell-back"
                  />
                  {figures.breakEven ? (
                    <StatTile
                      label={t('result.tileBreakEven')}
                      value={figures.breakEven.value}
                      caption={figures.breakEven.caption}
                      accessibilityLabel={figures.breakEven.spoken}
                      testID="result-break-even"
                    />
                  ) : null}
                </View>
              ) : (
                <Text variant="body" tone="inkMuted" testID="result-needs-both">
                  {t('result.needsBoth')}
                </Text>
              )}
            </>
          ) : null}

          <View style={styles.basis}>
            <Text variant="small" tone="inkMuted" testID="result-basis">
              {t('result.computedNow')}
            </Text>
            <MathsToggle open={showMaths} onPress={() => setShowMaths((v) => !v)} testID="result-maths-toggle" />
            {showMaths && g && world ? (
              <MathsPanel
                row={row}
                gap={g}
                vndPerOz={world.vndPerOz}
                endpoint={world.source.endpoint}
                fetched={fetched}
                testID="result-maths"
              />
            ) : null}
            <Attribution source="coingecko" testID="result-attribution-coingecko" />
          </View>

          {token ? <PaxgRow row={token} /> : null}
        </View>
      )}

      <GoldOnSolana now={now} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stack: { gap: spacing.md },
  hero: { gap: spacing.xxs, paddingTop: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.md, alignItems: 'stretch' },
  basis: { gap: spacing.sm },
  barsBasis: { marginTop: spacing.sm },
})
