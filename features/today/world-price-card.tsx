/**
 * Today's world price, hung on the lacquer price board (DESIGN §2.2, §9.1): "World gold today" and the time CoinGecko
 * gave the rate, VND per lượng in gilded `boardPrice` digits, per chỉ and the 24 h change, the 31-day line (from
 * /api/gold/history) and the basis line; "Data provided by CoinGecko" hangs just under the board, on the paper, in the
 * same link look as every other screen. Two voices on the board: Spectral for the title and every number, Be Vietnam
 * Pro for the labels (no ledger mono here).
 * States: loading = the empty board (title, blank plates); error with code and Retry; offline with the last price
 * (under 24 h) and its age; stale (10 min to 24 h) with the age and a refresh hint; older than 24 h: no CoinGecko number.
 * `chart="separate"` leaves the line off this board, so Today can hang it on its own board below "Scan a board" on a
 * short screen (see `WorldHistoryBoard`); the line keeps its basis line and attribution there.
 * Under the price, the same CoinGecko rate in US dollars per troy oz (`usdPerOz`, from the same /exchange_rates call):
 * the international quote, for readers outside Vietnam. It travels with the line, so a short screen keeps
 * "Scan a board" in view.
 */
import { StyleSheet, View } from 'react-native'
import { Attribution, BoardRule, LacquerBoard, Money, StateCard, Text, useColors } from '@/components/ui'
import { radii, spacing } from '@/constants/theme'
import { formatPct, formatUsd, groupDigits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { freshness } from './freshness'
import type { ChartPlacement } from './placement'
import { Sparkline } from './sparkline'
import { isOfflineError, useGoldHistory, useGoldRef } from './use-world'
import { whenWords } from './when'

export function WorldPriceCard({ now, chart = 'inline' }: { now: number; chart?: ChartPlacement }) {
  const { t, lang } = useT()
  const ref = useGoldRef()
  // Mounted here, before the early return, so /api/gold/history is fetched alongside /api/gold/ref (as before the
  // redesign). HistorySection and WorldHistoryBoard read the same query key from the cache.
  useGoldHistory(30)

  if (ref.isPending) return <BoardSkeleton />

  const data = ref.data
  const fetchedAt = data?.source.fetchedAt ?? data?.at
  const state = data ? freshness(fetchedAt, now) : 'expired'
  const offline = isOfflineError(ref.error)
  const retry = () => void ref.refetch()

  if (!data || state === 'expired') {
    if (offline)
      return (
        <StateCard
          kind="offline"
          body={t('today.offlineNoPrice')}
          actionLabel={t('common.retry')}
          onAction={retry}
          testID="today-price-offline"
        />
      )
    if (data)
      return (
        <StateCard
          kind="stale"
          body={t('world.needsFresh')}
          actionLabel={t('common.retry')}
          onAction={retry}
          testID="today-price-expired"
        />
      )
    const copy = errorCopy(ref.error)
    return (
      <StateCard
        kind="error"
        title={t('today.errorTitle')}
        body={`${t(copy.key)} ${t('today.errorScanStillWorks')}`}
        code={copy.code}
        onAction={retry}
        testID="today-price-error"
      />
    )
  }

  const when = whenWords(fetchedAt, now, t)
  const hasChange = typeof data.change24hPct === 'number'

  return (
    <View style={styles.stack}>
      {offline && when ? (
        <StateCard
          kind="offline"
          body={t('today.offlineWithPrice', { utc: when.utc, age: when.age })}
          actionLabel={t('common.retry')}
          onAction={retry}
          testID="today-price-offline"
        />
      ) : state === 'stale' && when ? (
        <StateCard
          kind="stale"
          body={t('world.staleAge', { age: when.age })}
          actionLabel={t('common.retry')}
          onAction={retry}
          testID="today-price-stale"
        />
      ) : null}

      <LacquerBoard testID="today-price">
        <View style={styles.titleRow}>
          <Text variant="title" tone="onLacquer" accessibilityRole="header" style={styles.shrink}>
            {t('today.title')}
          </Text>
          {when ? (
            <Text
              variant="small"
              tone="onLacquerMuted"
              testID="today-fetched"
              accessibilityLabel={t('world.rateFrom', { utc: when.utc, local: when.local, offset: when.offset })}
              style={styles.time}
            >
              {t('today.fetchedShort', { utc: when.utc })}
            </Text>
          ) : null}
        </View>
        <Text variant="small" tone="onLacquerMuted" style={styles.tight}>
          {t('today.worldLabel')}
        </Text>

        <Money
          amount={data.vndPerLuong}
          variant="boardPrice"
          unit="luong"
          tone="goldOnLacquer"
          tailTone="onLacquer"
          testID="today-per-luong"
        />
        {chart === 'inline' ? <UsdLine usdPerOz={data.usdPerOz} /> : null}

        <View style={styles.facts}>
          <View style={styles.fact}>
            <Text variant="small" tone="onLacquerMuted">
              {t('today.perChiLabel')}
            </Text>
            <Money amount={data.vndPerChi} variant="figure" tone="onLacquer" testID="today-per-chi" />
          </View>
          {hasChange ? (
            <>
              <FactDivider />
              <View
                style={styles.fact}
                accessible
                accessibilityLabel={`${t('today.changeLabel')}: ${formatPct(data.change24hPct as number, lang)}`}
                testID="today-change"
              >
                <Text variant="small" tone="onLacquerMuted">
                  {t('today.changeLabel')}
                </Text>
                <Text variant="figure" tone="onLacquer">
                  {formatPct(data.change24hPct as number, lang)}
                </Text>
              </View>
            </>
          ) : null}
        </View>

        {chart === 'inline' ? <HistorySection now={now} /> : null}

        <BoardRule />
        <Text variant="small" tone="onLacquerMuted" testID="today-basis">
          {t('basis.line')}
        </Text>
      </LacquerBoard>
      <Attribution source="coingecko" />
    </View>
  )
}

/**
 * The 31-day line on its own board, for short screens (under "Scan a board"). Same data, same basis line and
 * attribution as the price board; renders nothing while the price board itself has nothing to show.
 */
export function WorldHistoryBoard({ now }: { now: number }) {
  const { t } = useT()
  const ref = useGoldRef()
  const history = useGoldHistory(30)
  const fetchedAt = ref.data?.source.fetchedAt ?? ref.data?.at
  if (!ref.data || freshness(fetchedAt, now) === 'expired') return null
  if (!history.data && !history.isError) return null
  return (
    <View style={styles.stack}>
      <LacquerBoard testID="today-history">
        <HistorySection now={now} first />
        <UsdLine usdPerOz={ref.data.usdPerOz} />
        <BoardRule />
        <Text variant="small" tone="onLacquerMuted">
          {t('basis.line')}
        </Text>
      </LacquerBoard>
      <Attribution source="coingecko" testID="today-history-attribution-coingecko" />
    </View>
  )
}

/** The line (or why it is missing), with a rule above it unless it opens its board. */
function HistorySection({ now, first = false }: { now: number; first?: boolean }) {
  const { t } = useT()
  const colors = useColors()
  const history = useGoldHistory(30)
  const fresh = history.data ? freshness(history.data.source.fetchedAt, now) !== 'expired' : false

  let body
  if (history.data && fresh) body = <Sparkline points={history.data.points} testID="today-sparkline" />
  else if (history.isError)
    body = (
      <Text variant="small" tone="onLacquerMuted" testID="today-sparkline-error">
        {t('today.chartUnavailable', { code: errorCopy(history.error).code })}
      </Text>
    )
  else if (history.isPending)
    // Holds the line's place so "Scan a board" does not jump when it arrives.
    body = (
      <View style={styles.chartHold} importantForAccessibility="no-hide-descendants" accessible={false}>
        <View style={[styles.blank, styles.blankShort, { backgroundColor: colors.lineOnLacquer }]} />
        <View style={[styles.blank, styles.blankPlot, { backgroundColor: colors.lineOnLacquer }]} />
      </View>
    )
  else return null

  return (
    <>
      {first ? null : <BoardRule />}
      {body}
    </>
  )
}

/** The same rate in whole US dollars per troy oz; nothing when the server gave no positive number. */
function UsdLine({ usdPerOz }: { usdPerOz: number | undefined }) {
  const { t, lang } = useT()
  if (typeof usdPerOz !== 'number' || !Number.isFinite(usdPerOz) || usdPerOz <= 0) return null
  return (
    <Text
      variant="small"
      tone="onLacquerMuted"
      testID="today-usd"
      accessibilityLabel={t('today.usdA11y', { amount: groupDigits(usdPerOz, lang) })}
    >
      {t('today.usdLine', { value: formatUsd(usdPerOz, lang) })}
    </Text>
  )
}

function FactDivider() {
  const colors = useColors()
  return <View style={[styles.divider, { backgroundColor: colors.lineOnLacquer }]} importantForAccessibility="no" />
}

/** Loading: the board already hangs there, its title painted, the price plates still blank. */
function BoardSkeleton() {
  const { t } = useT()
  const colors = useColors()
  const blank = { backgroundColor: colors.lineOnLacquer }
  return (
    <LacquerBoard testID="today-price-loading">
      <View accessible accessibilityLabel={t('common.loading')} accessibilityState={{ busy: true }} style={styles.skel}>
        <Text variant="title" tone="onLacquer" importantForAccessibility="no">
          {t('today.title')}
        </Text>
        <View style={[styles.blank, styles.blankLabel, blank]} />
        <View style={[styles.blank, styles.blankPrice, blank]} />
        <View style={styles.facts}>
          <View style={[styles.blank, styles.blankFact, blank]} />
          <View style={[styles.blank, styles.blankFact, blank]} />
        </View>
      </View>
    </LacquerBoard>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: spacing.sm,
  },
  shrink: { flexShrink: 1 },
  time: { marginLeft: 'auto' },
  tight: { marginTop: -spacing.sm + 2 },
  facts: { flexDirection: 'row', alignItems: 'stretch', columnGap: spacing.lg },
  fact: { flex: 1, gap: spacing.xxs },
  divider: { width: 1 },
  chartHold: { gap: spacing.sm, paddingVertical: spacing.xs },
  skel: { gap: spacing.md },
  blank: { borderRadius: radii.paper, opacity: 0.35 },
  blankShort: { height: 12, width: '46%' },
  blankPlot: { height: 64, width: '100%', opacity: 0.18 },
  blankLabel: { height: 12, width: '52%' },
  blankPrice: { height: 52, width: '62%' },
  blankFact: { height: 36, flex: 1 },
})
