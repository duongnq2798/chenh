/**
 * Today (DESIGN §9.1): what Chênh does in one sentence, world gold today per lượng and per chỉ (CoinGecko XAU
 * basis) with its 24 h change, the 30-day line, the latest signed boards, and the one main action, Scan a board.
 * Scanning works without a wallet and without a world price; the account sits in the tab header.
 * "Try a sample board" shows only when real sample photos exist (assets/boards/manifest.json ships empty); it opens
 * Scan, where the samples are listed.
 */
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Button, Screen, Text } from '@/components/ui'
import { useT } from '@/lib/i18n'
import { LatestBoards } from '@/features/today/latest-boards'
import { hasSampleBoards } from '@/features/today/sample-boards'
import { goldKeys, useNow } from '@/features/today/use-world'
import { WorldPriceCard } from '@/features/today/world-price-card'

export default function TodayScreen() {
  const { t } = useT()
  const router = useRouter()
  const queryClient = useQueryClient()
  const now = useNow()
  const [refreshing, setRefreshing] = useState(false)

  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.allSettled([
        queryClient.refetchQueries({ queryKey: goldKeys.ref }),
        queryClient.refetchQueries({ queryKey: goldKeys.history(30) }),
        queryClient.refetchQueries({ queryKey: ['feed'] }),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <Screen title={t('today.title')} testID="screen-today" refreshing={refreshing} onRefresh={refresh}>
      <Text variant="body" tone="inkMuted" testID="today-lead">
        {t('today.lead')}
      </Text>

      <WorldPriceCard now={now} />

      {/* Under the price (the 10-second answer) and above the feed, so it stays in the first viewport. */}
      <Button label={t('today.scanCta')} onPress={() => router.push('/scan')} testID="today-scan" />
      {hasSampleBoards() ? (
        <Button label={t('scan.sample')} variant="text" onPress={() => router.push('/scan')} testID="today-sample" />
      ) : null}

      <LatestBoards now={now} />
    </Screen>
  )
}
