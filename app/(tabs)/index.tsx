/**
 * Today (DESIGN §9.1), direction A: world gold hangs on the lacquer price board (per lượng in gilded digits, per chỉ,
 * the 24 h change, the 31-day line, the CoinGecko basis and attribution), then the one main action, "Scan a board",
 * as a raised gold-leaf plate whose second line says what it gives, then the latest signed boards.
 * "Scan a board" stays in the first viewport: on a short window (under ~860 dp of height at the current font scale)
 * the 31-day line moves off the price board onto its own board below the plate, keeping its basis and attribution.
 * Under the plate, the one sentence that says what Chênh does, and a small glossary of the board's words (lượng,
 * Mua vào, Bán ra) that opens in place; both sit below the action so "Scan a board" keeps its place in the first
 * viewport at 360 × 640 dp.
 * Scanning works without a wallet and without a world price; the account sits in the header.
 * "Try a sample board" shows only when real sample photos exist (assets/boards/manifest.json ships empty); it opens
 * Scan, where the samples are listed.
 */
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useWindowDimensions } from 'react-native'
import { Button, Screen, Text } from '@/components/ui'
import { useT } from '@/lib/i18n'
import { LatestBoards } from '@/features/today/latest-boards'
import { Glossary } from '@/features/today/glossary'
import { chartPlacement } from '@/features/today/placement'
import { hasSampleBoards } from '@/features/today/sample-boards'
import { ScanPlate } from '@/features/today/scan-plate'
import { goldKeys, useNow } from '@/features/today/use-world'
import { WorldHistoryBoard, WorldPriceCard } from '@/features/today/world-price-card'

export default function TodayScreen() {
  const { t } = useT()
  const router = useRouter()
  const queryClient = useQueryClient()
  const now = useNow()
  const { height, fontScale } = useWindowDimensions()
  const chart = chartPlacement(height, fontScale)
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
    <Screen testID="screen-today" refreshing={refreshing} onRefresh={refresh}>
      <WorldPriceCard now={now} chart={chart} />

      <ScanPlate
        label={t('today.scanCta')}
        lead={t('today.scanLead')}
        onPress={() => router.push('/scan')}
        testID="today-scan"
      />
      {hasSampleBoards() ? (
        <Button label={t('scan.sample')} variant="text" onPress={() => router.push('/scan')} testID="today-sample" />
      ) : null}

      <Text variant="body" tone="inkMuted" testID="today-lead">
        {t('today.lead')}
      </Text>
      <Glossary />

      {chart === 'separate' ? <WorldHistoryBoard now={now} /> : null}

      <LatestBoards now={now} />
    </Screen>
  )
}
