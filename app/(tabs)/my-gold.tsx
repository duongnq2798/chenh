/**
 * My gold / Tủ vàng (DESIGN §9.8): purchases the person typed, stored only on this phone, each valued at today's
 * world price (CoinGecko XAU via /api/gold/ref, computed with shared/gold.ts). Values are hidden when the world price
 * is unavailable or older than 24 hours. Money is ink: the sign and the words carry the meaning.
 * Direction A: the total sits on a raised card in the product voice (Spectral) with its basis in words; each purchase
 * is a paper slip with receipt lines and dotted leaders (interface + ledger voices only).
 */
import { useEffect, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import {
  Attribution,
  Button,
  Card,
  Leader,
  Money,
  moneyA11yLabel,
  PaperSlip,
  Perforation,
  Screen,
  StateCard,
  Text,
} from '@/components/ui'
import { spacing } from '@/constants/theme'
import { formatPct, formatVnd, groupDigits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import type { GoldRef } from '@/lib/api'
import { KIND_KEY } from '@/features/sign/labels'
import { freshness, isOfflineError, useGoldRef, useNow } from '@/features/today'
import { PurchaseForm } from '@/features/my-gold/purchase-form'
import {
  loadPurchases,
  removePurchase,
  totals,
  usePurchases,
  valuePurchase,
  type Purchase,
} from '@/features/my-gold/purchases'
import { errorCopy } from '@/utils/error-copy'
import { dualTime } from '@/utils/time'

export default function MyGoldScreen() {
  const { t } = useT()
  const { status, list } = usePurchases()
  const ref = useGoldRef()
  const now = useNow()
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    void loadPurchases()
  }, [])

  const world = ref.data && freshness(ref.data.source.fetchedAt, now) !== 'expired' ? ref.data : null
  const sum = world ? totals(list, world.vndPerOz) : null

  return (
    <Screen
      title={t('myGold.title')}
      subtitle={t('myGold.proof')}
      testID="screen-my-gold"
      refreshing={ref.isRefetching}
      onRefresh={() => {
        void ref.refetch()
        void loadPurchases()
      }}
    >
      {status === 'error' ? (
        <StateCard
          kind="error"
          title={t('myGold.storageError')}
          onAction={() => void loadPurchases()}
          testID="my-gold-storage-error"
        />
      ) : null}

      {status === 'loading' ? <StateCard kind="loading" lines={3} testID="my-gold-loading" /> : null}

      {status === 'ready' && list.length > 0 ? (
        <WorldBlock
          world={world}
          loading={ref.isPending}
          error={ref.error}
          expired={Boolean(ref.data) && !world}
          onRetry={() => void ref.refetch()}
          total={sum}
        />
      ) : null}

      {adding ? <PurchaseForm onDone={() => setAdding(false)} /> : null}

      {status === 'ready' && list.length === 0 && !adding ? (
        <StateCard
          kind="empty"
          title={t('myGold.emptyTitle')}
          body={t('myGold.empty')}
          actionLabel={t('myGold.add')}
          onAction={() => setAdding(true)}
          testID="my-gold-empty"
        />
      ) : null}

      {status === 'ready' && list.length > 0 && !adding ? (
        <Button label={t('myGold.add')} variant="secondary" onPress={() => setAdding(true)} testID="my-gold-add" />
      ) : null}

      {status === 'ready' ? list.map((p) => <PurchaseRow key={p.id} purchase={p} world={world} />) : null}
    </Screen>
  )
}

function WorldBlock({
  world,
  loading,
  error,
  expired,
  onRetry,
  total,
}: {
  world: GoldRef | null
  loading: boolean
  error: unknown
  expired: boolean
  onRetry: () => void
  total: ReturnType<typeof totals>
}) {
  const { t, lang } = useT()
  if (!world) {
    if (loading) return <StateCard kind="loading" lines={2} hero testID="my-gold-world-loading" />
    if (expired)
      return (
        <StateCard
          kind="stale"
          body={t('myGold.needsFresh')}
          actionLabel={t('common.retry')}
          onAction={onRetry}
          testID="my-gold-world-expired"
        />
      )
    if (error && isOfflineError(error))
      return (
        <StateCard
          kind="offline"
          body={t('myGold.offline')}
          actionLabel={t('common.retry')}
          onAction={onRetry}
          testID="my-gold-world-offline"
        />
      )
    const copy = errorCopy(error)
    return (
      <StateCard
        kind="error"
        title={t('myGold.worldUnavailable')}
        body={t(copy.key)}
        code={copy.code}
        onAction={onRetry}
        testID="my-gold-world-error"
      />
    )
  }
  const at = dualTime(new Date(world.source.fetchedAt))
  return (
    <Card variant="raised" testID="my-gold-total" style={styles.total}>
      <Text variant="label" tone="inkMuted">
        {t('myGold.totalWorld')}
      </Text>
      {total ? <Money amount={Math.round(total.value)} variant="title" testID="my-gold-total-value" /> : null}
      {total ? (
        <Text variant="lead" testID="my-gold-total-diff">
          {diffWords(t, lang, total.diff, total.diffPct)}
        </Text>
      ) : null}
      <View style={styles.basis}>
        <Text variant="small" tone="inkMuted">
          {t('myGold.computed')}
        </Text>
        <Text variant="small" tone="inkMuted" testID="my-gold-world-time">
          {t('myGold.worldAt', {
            value: groupDigits(world.vndPerLuong, lang),
            utc: at.utc,
            local: at.local,
            offset: at.offset,
          })}
        </Text>
      </View>
      <Attribution source="coingecko" />
    </Card>
  )
}

function diffWords(
  t: ReturnType<typeof useT>['t'],
  lang: ReturnType<typeof useT>['lang'],
  diff: number,
  pct: number,
): string {
  const amount = groupDigits(Math.abs(diff), lang)
  const p = formatPct(Math.abs(pct), lang, { signed: false })
  if (Math.round(diff) === 0) return t('myGold.diffEven')
  return t(diff > 0 ? 'myGold.diffAbove' : 'myGold.diffBelow', { amount, pct: p })
}

function PurchaseRow({ purchase: p, world }: { purchase: Purchase; world: GoldRef | null }) {
  const { t, lang } = useT()
  const v = world ? valuePurchase(p, world.vndPerOz) : null
  const weight = `${String(p.weight).replace('.', lang === 'vi' ? ',' : '.')} ${t(p.unit === 'luong' ? 'unit.luong' : 'unit.chi')}`

  const remove = () => {
    Alert.alert(t('myGold.removeTitle'), t('myGold.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('myGold.remove'), style: 'destructive', onPress: () => void removePurchase(p.id).catch(() => {}) },
    ])
  }

  const line = (label: string, amount: number, testID?: string) => (
    <Leader
      label={label}
      value={formatVnd(amount, lang)}
      labelVariant="small"
      labelTone="inkMuted"
      accessibilityLabel={`${label}: ${moneyA11yLabel(amount, lang, t)}`}
      testID={testID}
    />
  )

  return (
    <PaperSlip edges="bottom" testID={`my-gold-row-${p.id}`} contentStyle={styles.slip}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.grow}>{`${t(KIND_KEY[p.kind])}, ${weight}`}</Text>
        <Text variant="ledgerSmall" tone="inkMuted">
          {p.date}
        </Text>
      </View>
      {line(t('myGold.pricePaid'), p.paid)}
      <Perforation style={styles.perforation} />
      {v ? (
        <>
          {line(t('myGold.worldValue'), Math.round(v.value), `my-gold-row-value-${p.id}`)}
          <Text variant="body">{diffWords(t, lang, v.diff, v.diffPct)}</Text>
        </>
      ) : (
        <Text variant="small" tone="inkMuted">
          {t('myGold.valueHidden')}
        </Text>
      )}
      <Button
        label={t('myGold.remove')}
        variant="text"
        onPress={remove}
        style={styles.remove}
        testID={`my-gold-remove-${p.id}`}
      />
    </PaperSlip>
  )
}

const styles = StyleSheet.create({
  total: { gap: spacing.xs },
  basis: { gap: spacing.xxs, marginTop: spacing.xs },
  slip: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  grow: { flexGrow: 1, flexShrink: 1 },
  perforation: { marginVertical: spacing.xs },
  remove: { alignSelf: 'flex-start' },
})
