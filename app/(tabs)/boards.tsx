/**
 * Boards (DESIGN §9.7): signed boards from Solana devnet (GET /api/feed), newest first, filtered by gold kind.
 * Premiums are recomputed by the server from CoinGecko for each report's observed time, so the CoinGecko line sits
 * once under the list header. Consensus lines only when the server sends them. Own reports open their receipt.
 * Area filters are left out: area sharing is not offered yet.
 */
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Attribution, Card, Chip, InfoIcon, Screen, StateCard, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { KINDS, type Kind } from '@/shared/gold'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { KIND_KEY } from '@/features/sign/labels'
import { useSealedReceipts } from '@/features/sign/sealed-store'
import { BoardRow } from '@/features/boards/board-row'
import { ConsensusLine } from '@/features/boards/consensus-line'
import { consensusLines, newestFirst, premiumComputedAt, type FeedItemX } from '@/features/boards/feed-model'
import { ageMs, FEED_STALE_AFTER_MS, isShowable } from '@/features/today/freshness'
import { isOfflineError, useFeed, useNow } from '@/features/today/use-world'
import { whenWords } from '@/features/today/when'

const LIMIT = 30

export default function BoardsScreen() {
  const { t } = useT()
  const router = useRouter()
  const colors = useColors()
  const now = useNow()
  const [kind, setKind] = useState<Kind | null>(null)
  const feed = useFeed(kind, LIMIT)
  const receipts = useSealedReceipts()
  const mine = useMemo(() => new Set(receipts.map((r) => r.signature)), [receipts])

  const data = feed.data
  const items = useMemo(() => (data ? newestFirst(data.items as FeedItemX[]) : []), [data])
  const lines = useMemo(() => (data ? consensusLines(data) : []), [data])
  const offline = isOfflineError(feed.error)
  const fetched = data ? whenWords(data.fetchedAt, now, t) : null
  const fetchedAge = data ? ageMs(data.fetchedAt, now) : null
  const premiumsShowable = data ? isShowable(premiumComputedAt(data), now) : false
  const retry = () => void feed.refetch()

  return (
    <Screen
      title={t('boards.title')}
      subtitle={t('boards.subtitle')}
      testID="screen-boards"
      refreshing={feed.isRefetching}
      onRefresh={retry}
    >
      <View style={styles.proof}>
        <InfoIcon size={18} color={colors.inkMuted} />
        <Text variant="small" tone="inkMuted" style={styles.grow} testID="boards-proof">
          {t('boards.proof')}
        </Text>
      </View>

      <View style={styles.chips} accessibilityLabel={t('boards.filterLabel')} accessibilityRole="radiogroup">
        <Chip
          label={t('boards.all')}
          selected={kind === null}
          onPress={() => setKind(null)}
          testID="boards-filter-all"
        />
        {KINDS.map((k) => (
          <Chip
            key={k}
            label={t(KIND_KEY[k])}
            selected={kind === k}
            onPress={() => setKind(k)}
            testID={`boards-filter-${k}`}
          />
        ))}
      </View>

      <Attribution source="coingecko" testID="boards-attribution-coingecko" />

      {feed.isPending ? (
        <View style={styles.list} testID="boards-loading">
          {[0, 1, 2, 3].map((i) => (
            <StateCard key={i} kind="loading" lines={3} testID={`boards-loading-${i}`} />
          ))}
        </View>
      ) : !data ? (
        offline ? (
          <StateCard
            kind="offline"
            body={t('boards.offlineNoList')}
            actionLabel={t('common.retry')}
            onAction={retry}
            testID="boards-offline"
          />
        ) : (
          <StateCard
            kind="error"
            title={t('boards.error')}
            body={t(errorCopy(feed.error).key)}
            code={errorCopy(feed.error).code}
            onAction={retry}
            testID="boards-error"
          />
        )
      ) : (
        <View style={styles.list}>
          {offline && fetched ? (
            <StateCard
              kind="offline"
              body={t('boards.offline', { utc: fetched.utc, age: fetched.age })}
              actionLabel={t('common.retry')}
              onAction={retry}
              testID="boards-offline"
            />
          ) : feed.isError ? (
            <StateCard
              kind="error"
              title={t('boards.error')}
              body={t(errorCopy(feed.error).key)}
              code={errorCopy(feed.error).code}
              onAction={retry}
              testID="boards-error"
            />
          ) : fetched && fetchedAge !== null && fetchedAge >= FEED_STALE_AFTER_MS ? (
            <StateCard
              kind="stale"
              body={t('boards.fetchedPull', { utc: fetched.utc, age: fetched.age })}
              testID="boards-stale"
            />
          ) : null}

          {lines.length > 0 ? (
            <Card variant="sunken" testID="boards-consensus">
              {lines.map((line, i) => (
                <ConsensusLine
                  key={`${line.kind}-${line.area}-${line.unit}`}
                  line={line}
                  testID={`boards-consensus-${i}`}
                />
              ))}
            </Card>
          ) : null}

          {items.length === 0 ? (
            kind ? (
              <StateCard
                kind="empty"
                title={t('boards.emptyFilter', { kind: t(KIND_KEY[kind]) })}
                actionLabel={t('boards.clearFilter')}
                onAction={() => setKind(null)}
                testID="boards-empty-filter"
              />
            ) : (
              <StateCard
                kind="empty"
                title={t('boards.emptyTitle')}
                body={t('boards.emptyBody')}
                actionLabel={t('today.scanCta')}
                onAction={() => router.push('/scan')}
                testID="boards-empty"
              />
            )
          ) : (
            items.map((item, i) => (
              <BoardRow
                key={item.signature}
                item={item}
                filter={kind}
                now={now}
                premiumsShowable={premiumsShowable}
                mine={mine.has(item.signature)}
                testID={`boards-row-${i}`}
              />
            ))
          )}
        </View>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  proof: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { gap: spacing.md },
})
