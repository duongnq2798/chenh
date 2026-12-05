/**
 * The paper slip your board prints onto (Result, Sealed): `surface` paper with square corners, a torn zigzag edge
 * drawn in SVG at the top and/or bottom (10 dp teeth, 4 dp deep, outlined in `line`), hairline sides, and
 * `Perforation`, a dashed line across the full width between "what the board says" and "what it means".
 * No elevation: Android shadows follow the rectangle, not the torn edge, so the outline does the separating.
 */
import { useState, type ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { layout, spacing } from '@/constants/theme'
import { hiddenFromA11y } from './icons'
import { Rule } from './rules'
import { zigzagPath } from './shapes'
import { useColors } from './theme'

/** Inner side padding of the slip; Perforation bleeds out by this much to reach both edges. */
export const SLIP_PADDING = 18

export type SlipEdges = 'both' | 'top' | 'bottom' | 'none'

export interface PaperSlipProps {
  /** Which edges are torn; default 'both'. A straight edge is a plain hairline. */
  edges?: SlipEdges
  style?: StyleProp<ViewStyle>
  /** Style of the inner column (padding, gap). Default: 18 dp sides, 12 dp top/bottom, 8 dp gap. */
  contentStyle?: StyleProp<ViewStyle>
  testID?: string
  accessibilityLabel?: string
  children?: ReactNode
}

export function PaperSlip({
  edges = 'both',
  style,
  contentStyle,
  testID,
  accessibilityLabel,
  children,
}: PaperSlipProps) {
  const colors = useColors()
  const [width, setWidth] = useState(0)
  const top = edges === 'both' || edges === 'top'
  const bottom = edges === 'both' || edges === 'bottom'
  const depth = layout.slipToothDepth
  const tooth = layout.slipToothWidth

  const edge = (side: 'top' | 'bottom') =>
    width > 0 ? (
      <Svg {...hiddenFromA11y} width={width} height={depth + 1}>
        <Path
          d={zigzagPath(width, tooth, depth, side)}
          fill={colors.surface}
          transform={side === 'top' ? 'translate(0 1)' : undefined}
        />
        <Path
          d={zigzagPath(width, tooth, depth, side, false)}
          fill="none"
          stroke={colors.line}
          strokeWidth={1}
          strokeLinejoin="miter"
          transform="translate(0 0.5)"
        />
      </Svg>
    ) : (
      <View style={{ height: depth + 1 }} />
    )

  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={style}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
    >
      {top ? edge('top') : null}
      <View
        style={[
          styles.paper,
          {
            backgroundColor: colors.surface,
            borderColor: colors.line,
            borderTopWidth: top ? 0 : StyleSheet.hairlineWidth,
            borderBottomWidth: bottom ? 0 : StyleSheet.hairlineWidth,
          },
          contentStyle,
        ]}
      >
        {children}
      </View>
      {bottom ? edge('bottom') : null}
    </View>
  )
}

/** The dashed perforation across the full slip width (bleeds through the slip's side padding). */
export function Perforation({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.perforation, style]}>
      <Rule kind="dashed" />
    </View>
  )
}

const styles = StyleSheet.create({
  paper: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SLIP_PADDING,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  perforation: { marginHorizontal: -SLIP_PADDING, alignSelf: 'stretch', marginVertical: spacing.md },
})
