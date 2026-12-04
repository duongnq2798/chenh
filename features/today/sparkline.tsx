/**
 * The 30-day line on Today (DESIGN §9.1), drawn with Views (no react-native-svg in the bundle): one close per UTC
 * day, a 2 dp ink line, a dot on the last day. One series, so no legend; the low, the high and the first and last
 * day are written under it in words, and TalkBack reads one sentence with all four.
 */
import { useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { formatVndCompact, NBSP } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { dailyCloses, layoutPoints, segments, summarize, type HistoryPoint } from './spark'

const HEIGHT = 56
const STROKE = 2
const DOT = 8

export function Sparkline({ points, testID }: { points: readonly HistoryPoint[]; testID?: string }) {
  const { t, lang } = useT()
  const colors = useColors()
  const [width, setWidth] = useState(0)
  const closes = dailyCloses(points)
  const summary = summarize(closes)
  if (!summary) return null

  const money = (v: number) => `${formatVndCompact(v, lang)}${NBSP}₫`
  const xy = layoutPoints(
    closes.map((c) => c.value),
    width,
    HEIGHT,
    DOT / 2,
  )
  const last = xy[xy.length - 1]
  const label = t('today.chartA11y', {
    days: closes.length,
    from: money(summary.first.value),
    to: money(summary.last.value),
    low: money(summary.low.value),
    high: money(summary.high.value),
  })

  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label} style={styles.wrap}>
      <Text variant="caption" tone="inkMuted" importantForAccessibility="no">
        {t('today.chartTitle', { days: closes.length })}
      </Text>
      <View
        style={styles.plot}
        onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))}
        importantForAccessibility="no-hide-descendants"
      >
        {segments(xy).map((s, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: s.cx - s.length / 2,
              top: s.cy - STROKE / 2,
              width: s.length + 1,
              height: STROKE,
              borderRadius: STROKE / 2,
              backgroundColor: colors.ink,
              transform: [{ rotate: `${s.angle}rad` }],
            }}
          />
        ))}
        {last ? (
          <View
            style={{
              position: 'absolute',
              left: last.x - DOT / 2,
              top: last.y - DOT / 2,
              width: DOT,
              height: DOT,
              borderRadius: DOT / 2,
              backgroundColor: colors.ink,
              borderWidth: 2,
              borderColor: colors.surface,
            }}
          />
        ) : null}
      </View>
      <View style={styles.legend} importantForAccessibility="no-hide-descendants">
        <Text variant="ledgerSmall" tone="inkMuted">
          {t('today.chartLow', { value: money(summary.low.value) })}
        </Text>
        <Text variant="ledgerSmall" tone="inkMuted">
          {t('today.chartHigh', { value: money(summary.high.value) })}
        </Text>
      </View>
      <View style={styles.legend} importantForAccessibility="no-hide-descendants">
        <Text variant="ledgerSmall" tone="inkMuted">
          {summary.first.day}
        </Text>
        <Text variant="ledgerSmall" tone="inkMuted">
          {summary.last.day}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  plot: { height: HEIGHT, width: '100%', overflow: 'hidden' },
  legend: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: spacing.sm },
})
