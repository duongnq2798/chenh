/**
 * Today's "Latest signed boards": the newest 3 from GET /api/feed, compact rows, with an honest empty state (the
 * dashed row with the empty seal seat, DESIGN §8 EmptyCard). Reporters hidden in Boards stay hidden here too: while
 * any are hidden it asks for a longer page, so the 3 rows still fill from further down, and when every board it got
 * is from a hidden reporter it says that (with "Show them again"), never "No signed boards yet".
 */
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Attribution, Button, StateCard, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { showHiddenReporters, usePrefs } from '@/utils/prefs'
import { useSealedReceipts } from '@/features/sign/sealed-store'
import { BoardRow } from '@/features/boards/board-row'
import { newestFirst, premiumComputedAt, withoutHidden, type FeedItemX } from '@/features/boards/feed-model'
import { isShowable } from './freshness'
import { isOfflineError, useFeed } from './use-world'

const SHOWN = 3
/** While reporters are hidden, a longer page (the server allows up to 100) so hidden rows do not empty the list. */
const LIMIT_WITH_HIDDEN = 30

export function LatestBoards({ now }: { now: number }) {
  const { t } = useT()
  const router = useRouter()
  const { hiddenReporters } = usePrefs()
  const feed = useFeed(null, hiddenReporters.length > 0 ? LIMIT_WITH_HIDDEN : SHOWN)
  const receipts = useSealedReceipts()
  const mine = useMemo(() => new Set(receipts.map((r) => r.signature)), [receipts])
  const items = useMemo(
    () =>
      feed.data ? withoutHidden(newestFirst(feed.data.items as FeedItemX[]), hiddenReporters).slice(0, SHOWN) : [],
    [feed.data, hiddenReporters],
  )
  const allHidden = items.length === 0 && (feed.data?.items.length ?? 0) > 0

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
  } else if (allHidden) {
    // Signed boards exist; this phone hides their reporters. Saying "none yet" would be false.
    body = (
      <StateCard
        kind="empty"
        body={t('today.boardsAllHidden')}
        actionLabel={t('boards.unhide')}
        onAction={() => void showHiddenReporters()}
        testID="today-boards-all-hidden"
      />
    )
  } else if (items.length === 0) {
    // One sentence and nothing else to do (Scan sits just above): the compact dashed row with the empty seal seat.
    body = <StateCard kind="empty" body={t('today.boardsEmpty')} testID="today-boards-empty" />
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
