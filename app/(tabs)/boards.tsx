/**
 * Boards (DESIGN §9.7): signed boards from Solana devnet (GET /api/feed), newest first, filtered by gold kind.
 * Premiums are recomputed by the server from CoinGecko for each report's observed time, so the CoinGecko line sits
 * once under the list header. Consensus lines only when the server sends them. Own reports open their receipt.
 * Boards this phone sealed that the feed does not list yet sit at the top, marked pending (receipts from
 * features/sign 'chenh.sealed'; the memo is untouched); next to a feed that may predate the seal (fetched before it,
 * or the last refresh failed) the row says it is not in the feed this phone last loaded, with that time. Other
 * people's rows offer "Report a problem" (a prefilled GitHub issue with the signature) and "Hide this reporter"
 * (utils/prefs, this phone only; never on the signed-in address's rows). Hidden reporters' rows are left out, with one
 * line to show them again; while any are hidden the page asks for 100 boards and shows the newest 30 left, so a
 * reporter who floods the feed cannot push every other board off it. Consensus lines are the server's and still count
 * every reporter, and the hidden note says so.
 * Area filters are left out: area sharing is not offered yet.
 */
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Attribution, Button, Card, Chip, InfoIcon, Screen, StateCard, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { KINDS, type Kind } from '@/shared/gold'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { showHiddenReporters, usePrefs } from '@/utils/prefs'
import { KIND_KEY } from '@/features/sign/labels'
import { useStoredSession } from '@/features/session/session-store'
import { useSealedReceipts } from '@/features/sign/sealed-store'
import { BoardRow } from '@/features/boards/board-row'
import { ConsensusLine } from '@/features/boards/consensus-line'
import {
  consensusLines,
  newestFirst,
  pendingReceipts,
  premiumComputedAt,
  receiptAsFeedItem,
  withoutHidden,
  type FeedItemX,
} from '@/features/boards/feed-model'
import { ageMs, FEED_STALE_AFTER_MS, isShowable } from '@/features/today/freshness'
import { isOfflineError, useFeed, useNow } from '@/features/today/use-world'
import { whenWords } from '@/features/today/when'

/** Rows shown. */
const SHOWN = 30
/** While reporters are hidden: the longest page the server gives (/api/feed limit 1..100), filtered on the phone. */
const LIMIT_WITH_HIDDEN = 100

export default function BoardsScreen() {
  const { t } = useT()
  const router = useRouter()
  const colors = useColors()
  const now = useNow()
  const [kind, setKind] = useState<Kind | null>(null)
  const { hiddenReporters } = usePrefs()
  const limit = hiddenReporters.length > 0 ? LIMIT_WITH_HIDDEN : SHOWN
  const feed = useFeed(kind, limit)
  const receipts = useSealedReceipts()
  const ownAddress = useStoredSession()?.address ?? null
  const mine = useMemo(() => new Set(receipts.map((r) => r.signature)), [receipts])

  const data = feed.data
  const all = useMemo(() => (data ? newestFirst(data.items as FeedItemX[]) : []), [data])
  const items = useMemo(() => withoutHidden(all, hiddenReporters).slice(0, SHOWN), [all, hiddenReporters])
  // Every row on this page is from a hidden reporter: one card says so (instead of "No signed boards yet").
  const allHidden = items.length === 0 && all.length > 0
  // Only next to a loaded page: "not in the feed yet" needs the feed to compare with. When that page was fetched
  // before the board was confirmed, or the last refresh failed, the phone has not checked a newer feed: say so.
  const pending = useMemo(() => {
    if (!data) return []
    const loadedAt = Date.parse(data.fetchedAt)
    return pendingReceipts(receipts, data.items, { kind, limit, now }).map((r) => ({
      item: receiptAsFeedItem(r),
      feedAt: feed.isError || !(loadedAt >= r.confirmedAt) ? data.fetchedAt : null,
    }))
  }, [data, receipts, kind, limit, now, feed.isError])
  const lines = useMemo(() => (data ? consensusLines(data) : []), [data])
  // Hiding filters rows only; the server's summary lines above still include hidden reporters.
  const consensusNote = lines.length > 0 ? t('boards.hiddenConsensus') : null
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

          {pending.map(({ item, feedAt }) => (
            <BoardRow
              key={item.signature}
              item={item}
              filter={kind}
              now={now}
              premiumsShowable={false}
              mine
              pending
              pendingFeedAt={feedAt}
              testID="boards-pending-row"
            />
          ))}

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

          {hiddenReporters.length > 0 && !allHidden ? (
            <View style={styles.hidden} testID="boards-hidden-note">
              <Text variant="small" tone="inkMuted" style={styles.grow}>
                {hiddenReporters.length === 1
                  ? t('boards.hiddenOne')
                  : t('boards.hiddenMany', { n: hiddenReporters.length })}
                {consensusNote ? ` ${consensusNote}` : null}
              </Text>
              <Button
                label={t('boards.unhide')}
                variant="text"
                onPress={() => void showHiddenReporters()}
                testID="boards-unhide"
              />
            </View>
          ) : null}

          {allHidden ? (
            <StateCard
              kind="empty"
              // Your own pending board sits just above: it was not hidden, so "every other board".
              title={pending.length > 0 ? t('boards.allHiddenOthers') : t('boards.allHidden')}
              body={consensusNote ?? undefined}
              actionLabel={t('boards.unhide')}
              onAction={() => void showHiddenReporters()}
              testID="boards-all-hidden"
            />
          ) : items.length === 0 ? (
            // A pending board of yours is already at the top: no "No signed boards yet" under it.
            pending.length > 0 ? null : kind ? (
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
                moderation
                ownAddress={ownAddress}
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
  hidden: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
})
