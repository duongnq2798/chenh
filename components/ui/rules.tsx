/**
 * Dashed and dotted rules drawn with react-native-svg. (Android draws a dashed border only on all four sides of a
 * View, so single-side dashed borders render solid; these lines do not have that problem.) Decorative and hidden.
 * - dashed: the perforation across the slip, the board's rules
 * - dotted: the leader between a label and its amount on the slip
 */
import type { ColorValue, StyleProp, ViewStyle } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import { hiddenFromA11y } from './icons'
import { useColors } from './theme'

export interface RuleProps {
  kind?: 'dashed' | 'dotted'
  /** Default `lineStrong`. */
  color?: ColorValue
  /** dp; default 1.5. */
  thickness?: number
  style?: StyleProp<ViewStyle>
}

export function Rule({ kind = 'dashed', color, thickness = 1.5, style }: RuleProps) {
  const colors = useColors()
  const y = thickness / 2
  const dash = kind === 'dotted' ? `0.01 ${thickness * 2.4}` : `${thickness * 3} ${thickness * 2.4}`
  return (
    <Svg {...hiddenFromA11y} width="100%" height={thickness} style={style}>
      <Line
        x1={y}
        y1={y}
        x2="100%"
        y2={y}
        stroke={color ?? colors.lineStrong}
        strokeWidth={thickness}
        strokeDasharray={dash}
        strokeLinecap={kind === 'dotted' ? 'round' : 'butt'}
      />
    </Svg>
  )
}
