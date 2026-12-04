/**
 * Today's world price block (DESIGN §9.1): VND per lượng and per chỉ from GET /api/gold/ref, the 24 h change,
 * the basis line, when CoinGecko gave the rate, the 30-day line from /api/gold/history, and the attribution.
 * States: loading skeleton; error with code and Retry; offline with the last price (under 24 h) and its age;
 * stale (10 min to 24 h) with the age and a refresh hint; older than 24 h: no CoinGecko number at all.
 */
import { StyleSheet, View } from 'react-native'
import { Attribution, Card, Money, StateCard, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { formatPct } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { freshness } from './freshness'
import { Sparkline } from './sparkline'
import { isOfflineError, useGoldHistory, useGoldRef } from './use-world'
import { whenWords } from './when'

export function WorldPriceCard({ now }: { now: number }) {
  const { t, lang } = useT()
  const ref = useGoldRef()
  const history = useGoldHistory(30)

  if (ref.isPending) return <StateCard kind="loading" hero lines={4} testID="today-price-loading" />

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
  const historyFresh = history.data ? freshness(history.data.source.fetchedAt, now) !== 'expired' : false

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

      <Card testID="today-price">
        <Text variant="caption" tone="inkMuted">
          {t('today.worldLabel')}
        </Text>
        <Money amount={data.vndPerLuong} format="compact" unit="luong" variant="title" testID="today-per-luong" />
        <Money amount={data.vndPerChi} format="compact" unit="chi" variant="ledgerLarge" testID="today-per-chi" />
        {typeof data.change24hPct === 'number' ? (
          <Text variant="body" testID="today-change">
            {t('today.change', { pct: formatPct(data.change24hPct, lang) })}
          </Text>
        ) : null}
        <Text variant="small" tone="inkMuted" testID="today-basis">
          {t('basis.line')}
        </Text>
        {when ? (
          <Text variant="ledgerSmall" tone="inkMuted" testID="today-fetched">
            {t('world.rateFrom', { utc: when.utc, local: when.local, offset: when.offset })}
          </Text>
        ) : null}

        {history.data && historyFresh ? (
          <Sparkline points={history.data.points} testID="today-sparkline" />
        ) : history.isError ? (
          <Text variant="small" tone="inkMuted" testID="today-sparkline-error">
            {t('today.chartUnavailable', { code: errorCopy(history.error).code })}
          </Text>
        ) : null}

        <Attribution source="coingecko" />
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
})
