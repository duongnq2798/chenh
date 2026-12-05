/**
 * The lacquer price board world gold hangs on (Today): a dark `lacquer` panel (radius 6, elevation 3) with a gilt
 * inner frame (1 dp `lineOnLacquer`, inset 5 dp, radius 3). It is an object, not a surface: the same board in both
 * themes. In dark the panel nearly matches the ground (1.05:1), so the gilt frame (>= 3:1) draws its edge.
 * Text on it uses the tones `onLacquer`, `onLacquerMuted` and `goldOnLacquer` (the gilded price); `BoardRule` for
 * the dashed rules between rows. The attribution link hangs just under the board, on the paper, in the one link look
 * every screen uses (see attribution.tsx).
 */
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { elevation, radii, spacing } from '@/constants/theme'
import { Rule } from './rules'
import { useColors } from './theme'

export interface LacquerBoardProps {
  style?: StyleProp<ViewStyle>
  /** Style of the framed inner column (padding, gap). Default 14/15 dp padding, 8 dp gap. */
  contentStyle?: StyleProp<ViewStyle>
  testID?: string
  accessibilityLabel?: string
  children?: ReactNode
}

export function LacquerBoard({ style, contentStyle, testID, accessibilityLabel, children }: LacquerBoardProps) {
  const colors = useColors()
  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[styles.board, { backgroundColor: colors.lacquer, shadowColor: colors.shadow }, style]}
    >
      <View style={[styles.frame, { borderColor: colors.lineOnLacquer }, contentStyle]}>{children}</View>
    </View>
  )
}

/** A dashed gilt rule across the board. */
export function BoardRule({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useColors()
  return <Rule kind="dashed" thickness={1} color={colors.lineOnLacquer} style={[styles.rule, style]} />
}

const styles = StyleSheet.create({
  board: { borderRadius: radii.board, padding: 5, elevation: elevation.board },
  frame: {
    borderWidth: 1,
    borderRadius: radii.boardInner,
    paddingHorizontal: 15,
    paddingTop: 14,
    paddingBottom: 13,
    gap: spacing.sm,
  },
  rule: { marginVertical: spacing.xs },
})
