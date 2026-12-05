/**
 * Small status glyphs, drawn with react-native-svg (same grid as icons.tsx, a heavier 2-unit stroke because they
 * sit at 16-20 dp). Every glyph is decorative: the word next to it carries the meaning, so they are hidden from
 * screen readers. Same names and props as before the SVG move.
 */
import type { ColorValue } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { hiddenFromA11y } from './icons'
import { useColors } from './theme'

interface GlyphProps {
  size?: number
  color?: ColorValue
}

const stroke = (c: ColorValue) =>
  ({ stroke: c, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }) as const

/** A tick inside a circle: "Verified Seeker", "Confirmed". */
export function CheckGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.ink
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9.5} {...stroke(c)} />
      <Path d="M7.8 12.4l2.9 2.9 5.5-5.8" {...stroke(c)} />
    </Svg>
  )
}

/** "!" inside a circle: errors (in `danger`) and checks needed (in `warn`). */
export function AlertGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.danger
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9.5} {...stroke(c)} />
      <Path d="M12 7.2v6" {...stroke(c)} />
      <Circle cx={12} cy={16.6} r={1.25} fill={c} />
    </Svg>
  )
}

/** A clock face: stale data. */
export function ClockGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.warn
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9.5} {...stroke(c)} />
      <Path d="M12 7v5.2l3.4 2.1" {...stroke(c)} />
    </Svg>
  )
}

/** A slashed circle: no network. */
export function OfflineGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.warn
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9.5} {...stroke(c)} />
      <Path d="M5.3 5.3l13.4 13.4" {...stroke(c)} />
    </Svg>
  )
}
