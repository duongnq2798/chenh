/** Today's "Latest signed boards": the newest 3 from GET /api/feed, compact rows, with an honest empty state. */
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Attribution, Button, StateCard, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { useSealedReceipts } from '@/features/sign/sealed-store'
import { BoardRow } from '@/features/boards/board-row'
import { newestFirst, premiumComputedAt, type FeedItemX } from '@/features/boards/feed-model'
import { isShowable } from './freshness'
import { isOfflineError, useFeed } from './use-world'

export function LatestBoards({ now }: { now: number }) {
  const { t } = useT()
  const router = useRouter()
  const feed = useFeed(null, 3)
  const receipts = useSealedReceipts()
  const mine = useMemo(() => new Set(receipts.map((r) => r.signature)), [receipts])
  const items = useMemo(() => (feed.data ? newestFirst(feed.data.items as FeedItemX[]).slice(0, 3) : []), [feed.data])

  let body
  if (feed.isPending) body = <StateCard kind="loading" lines={3} testID="today-boards-loading" />
  else if (!feed.data) {
    const copy = errorCopy(feed.error)
    body = isOfflineError(feed.error) ? (
      <StateCard kind="offline" testID="today-boards-offline" />
    ) : (
      <StateCard
        kind="error"
        title={t('boards.error')}
        body={t(copy.key)}
        code={copy.code}
        onAction={() => void feed.refetch()}
        testID="today-boards-error"
      />
    )
  } else if (items.length === 0) {
    body = (
      <Text variant="body" tone="inkMuted" testID="today-boards-empty">
        {t('today.boardsEmpty')}
      </Text>
    )
  } else {
    const showable = isShowable(premiumComputedAt(feed.data), now)
    body = (
      <>
        {items.map((item, i) => (
          <BoardRow
            key={item.signature}
            item={item}
            filter={null}
            now={now}
            premiumsShowable={showable}
            mine={mine.has(item.signature)}
            compact
            testID={`today-board-${i}`}
          />
        ))}
        <Attribution source="coingecko" testID="today-boards-attribution-coingecko" />
        <Button
          label={t('today.seeAllBoards')}
          variant="text"
          onPress={() => router.push('/boards')}
          testID="today-see-boards"
        />
      </>
    )
  }

  return (
    <View style={styles.stack} testID="today-boards">
      <Text variant="heading">{t('today.latestBoards')}</Text>
      {body}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
})
