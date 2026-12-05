/**
 * The Result comparison block (direction C's layout in A's materials): one labelled horizontal bar per real value,
 * all on one honest scale from zero (bar-scale.ts), so world gold, Mua vào and Bán ra can be compared by length.
 * - reference rows (world gold): `lineStrong` fill
 * - board rows (the shop's prices): gold leaf with a 1 dp `gold` edge (the edge keeps 3:1 against the track)
 * - a row with `gapFrom` also shows the gap between that reference and its value as a segment, with a tick at the
 *   reference, so the gap is marked by shape as well as colour. Above the reference both lie on the gold-leaf fill:
 *   `gapOnLeaf` segment, `onGoldLeaf` tick. Below it both lie on the empty track: `gold` segment, `ink` tick. Every
 *   pair is >= 3:1 in light and dark (constants/theme.test.ts).
 * The values are printed as text beside every bar (formatted by the caller with lib/format; this component never
 * formats or computes money), and `gapNote` ("+32.9M above world gold") is written under the bars.
 * Each row is read as one element: "{label} {sublabel}: {valueText}".
 */
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import { fontFamily, spacing } from '@/constants/theme'
import { barFraction, gapSegment, sharedScaleMax, type GapSegment } from './bar-scale'
import { Text } from './text'
import { useColors } from './theme'

export interface ComparisonRow {
  /** Stable key, also used in the row testID (`{testID}-{key}`). */
  key: string
  /** "World gold", "Mua vào". */
  label: string
  /** Muted words after the label: "(CoinGecko)", "shop buys". */
  sublabel?: string
  /** The real value on the shared scale (same unit for every row, e.g. đồng per lượng). */
  value: number
  /** The value as printed, already formatted ("119.1M ₫", "150,000,000 ₫"). */
  valueText: string
  /** 'reference' = world gold; 'board' = a shop price. */
  kind: 'reference' | 'board'
  /** Draw the gap from this reference value to `value` on this row. */
  gapFrom?: number
  /** Overrides the spoken row label. */
  accessibilityLabel?: string
}

export interface ComparisonBarsProps {
  rows: ComparisonRow[]
  /** Written under the bars, right-aligned, in `gold`: "+32.9M above world gold". */
  gapNote?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

const pct = (f: number): DimensionValue => `${Math.round(f * 10000) / 100}%`

/** True when the gap segment and tick lie on the row's gold-leaf fill (a board value above its reference). */
const onFill = (direction: GapSegment['direction'], board: boolean) => board && direction === 'above'

export function ComparisonBars({ rows, gapNote, style, testID }: ComparisonBarsProps) {
  const colors = useColors()
  const max = sharedScaleMax(rows.map((r) => r.value))

  return (
    <View testID={testID} style={[styles.block, style]}>
      {rows.map((row) => {
        const f = barFraction(row.value, max)
        const gap = row.gapFrom !== undefined ? gapSegment(row.gapFrom, row.value, max) : null
        const spoken =
          row.accessibilityLabel ?? `${row.label}${row.sublabel ? ` ${row.sublabel}` : ''}: ${row.valueText}`
        const board = row.kind === 'board'
        return (
          <View
            key={row.key}
            testID={testID ? `${testID}-${row.key}` : undefined}
            accessible
            accessibilityLabel={spoken}
            style={styles.row}
          >
            <View style={styles.labels}>
              <Text variant="label" style={styles.grow}>
                {row.label}
                {row.sublabel ? (
                  <Text variant="label" tone="inkMuted" style={styles.regular}>
                    {` ${row.sublabel}`}
                  </Text>
                ) : null}
              </Text>
              <Text variant="ledger" style={styles.value}>
                {row.valueText}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surfaceSunken }]}>
              {f > 0 ? (
                <View
                  style={[
                    styles.fill,
                    { width: pct(f) },
                    board
                      ? { backgroundColor: colors.goldLeaf, borderColor: colors.gold, borderWidth: 1 }
                      : { backgroundColor: colors.lineStrong },
                  ]}
                />
              ) : null}
              {gap && gap.width > 0 ? (
                <>
                  <View
                    style={[
                      styles.gap,
                      {
                        left: pct(gap.start),
                        width: pct(gap.width),
                        backgroundColor: onFill(gap.direction, board) ? colors.gapOnLeaf : colors.gold,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.tick,
                      {
                        left: pct(barFraction(row.gapFrom ?? 0, max)),
                        backgroundColor: onFill(gap.direction, board) ? colors.onGoldLeaf : colors.ink,
                      },
                    ]}
                  />
                </>
              ) : null}
            </View>
          </View>
        )
      })}
      {gapNote ? (
        <Text variant="caption" tone="gold" align="right" testID={testID ? `${testID}-gap-note` : undefined}>
          {gapNote}
        </Text>
      ) : null}
    </View>
  )
}

const TRACK = 10

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  row: { gap: 6 },
  labels: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  grow: { flexGrow: 1, flexShrink: 1 },
  regular: { fontFamily: fontFamily.ui },
  value: { fontFamily: fontFamily.ledgerMedium, marginLeft: 'auto' },
  track: { height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: TRACK / 2 },
  gap: { position: 'absolute', top: 0, bottom: 0 },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1 },
})
