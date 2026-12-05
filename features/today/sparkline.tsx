/**
 * The 31-day line on the lacquer board (DESIGN §9.1), drawn with react-native-svg at real dp (never stretched):
 * one close per UTC day, a 2 dp gilt line, hollow dots on the high and the low, a filled dot on the latest day, and a
 * dashed gilt guide from the high point to the "High" label at the top right. The "Low" label sits under the low
 * point, the window's first and last days at the ends of the axis. One series, so no legend.
 * TalkBack reads one sentence with the days, first and last value, low and high; the drawing is hidden.
 * Board voices only (Be Vietnam Pro for every label): the board already speaks Spectral for its numbers.
 */
import { useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { hiddenFromA11y, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { formatVndCompact, NBSP } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { dailyCloses, layoutPoints, linePath, placeBetween, shortDay, summarize, type HistoryPoint } from './spark'

const HEIGHT = 56
const PAD = 5
const DOT = 3
const LAST_DOT = 3.6

type Widths = { row: number; start: number; end: number; low: number }

export function Sparkline({ points, testID }: { points: readonly HistoryPoint[]; testID?: string }) {
  const { t, lang } = useT()
  const colors = useColors()
  const [width, setWidth] = useState(0)
  const [w, setW] = useState<Widths>({ row: 0, start: 0, end: 0, low: 0 })
  const closes = dailyCloses(points)
  const summary = summarize(closes)
  if (!summary) return null

  const money = (v: number) => `${formatVndCompact(v, lang)}${NBSP}₫`
  const xy = layoutPoints(
    closes.map((c) => c.value),
    width,
    HEIGHT,
    PAD,
  )
  const iHigh = closes.indexOf(summary.high)
  const iLow = closes.indexOf(summary.low)
  const high = xy[iHigh]
  const low = xy[iLow]
  const last = xy[xy.length - 1]
  const label = t('today.chartA11y', {
    days: closes.length,
    from: money(summary.first.value),
    to: money(summary.last.value),
    low: money(summary.low.value),
    high: money(summary.high.value),
  })
  const lowText = t('today.chartLow', { value: money(summary.low.value) })
  const lowLeft = low ? placeBetween(low.x, w.low, w.row, w.start, w.end) : null
  const measure = (key: keyof Widths) => (e: LayoutChangeEvent) => {
    const v = Math.ceil(e.nativeEvent.layout.width)
    setW((prev) => (prev[key] === v ? prev : { ...prev, [key]: v }))
  }

  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label} style={styles.wrap}>
      <View style={styles.head} importantForAccessibility="no-hide-descendants">
        <Text variant="small" tone="onLacquerMuted" style={styles.shrink}>
          {t('today.chartTitle', { days: closes.length })}
        </Text>
        <Text variant="small" tone="onLacquerMuted">
          {t('today.chartHigh', { value: money(summary.high.value) })}
        </Text>
      </View>

      <View
        style={styles.plot}
        onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))}
        importantForAccessibility="no-hide-descendants"
      >
        {width > 0 && xy.length > 1 ? (
          <Svg {...hiddenFromA11y} width={width} height={HEIGHT}>
            {high && high.x + DOT + 2 < width - 4 ? (
              <Line
                x1={high.x + DOT + 2}
                y1={high.y}
                x2={width}
                y2={high.y}
                stroke={colors.lineOnLacquer}
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            ) : null}
            <Path
              d={linePath(xy)}
              fill="none"
              stroke={colors.goldOnLacquer}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {high && iHigh !== xy.length - 1 ? (
              <Circle
                cx={high.x}
                cy={high.y}
                r={DOT}
                fill={colors.lacquer}
                stroke={colors.goldOnLacquer}
                strokeWidth={1.6}
              />
            ) : null}
            {low && iLow !== xy.length - 1 ? (
              <Circle
                cx={low.x}
                cy={low.y}
                r={DOT}
                fill={colors.lacquer}
                stroke={colors.goldOnLacquer}
                strokeWidth={1.6}
              />
            ) : null}
            {last ? <Circle cx={last.x} cy={last.y} r={LAST_DOT} fill={colors.goldOnLacquer} /> : null}
          </Svg>
        ) : null}
      </View>

      <View style={styles.axis} onLayout={measure('row')} importantForAccessibility="no-hide-descendants">
        <Text variant="small" tone="onLacquerMuted" onLayout={measure('start')}>
          {shortDay(summary.first.day, lang)}
        </Text>
        <Text variant="small" tone="onLacquerMuted" onLayout={measure('end')}>
          {shortDay(summary.last.day, lang)}
        </Text>
        {/* Measured off-screen first; placed under the low point when it fits between the dates. */}
        <Text
          variant="small"
          tone="onLacquerMuted"
          numberOfLines={1}
          onLayout={measure('low')}
          style={[styles.lowFloat, lowLeft === null ? styles.offstage : { left: lowLeft }]}
        >
          {lowText}
        </Text>
      </View>
      {lowLeft === null && w.low > 0 ? (
        <Text variant="small" tone="onLacquerMuted" importantForAccessibility="no">
          {lowText}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', columnGap: spacing.sm },
  shrink: { flexShrink: 1 },
  plot: { height: HEIGHT, width: '100%' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 19 },
  lowFloat: { position: 'absolute', top: 0 },
  offstage: { left: 0, opacity: 0 },
})
