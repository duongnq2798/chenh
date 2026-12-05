/**
 * Icons only the Scan screen needs, drawn on the kit's 24 dp grid (components/ui/icons.tsx: 1.5 stroke, round caps
 * and joins). Decorative: the word next to each icon carries the meaning, so every one is hidden from screen readers.
 * Kept here instead of in the kit because no other screen uses them.
 */
import type { ColorValue } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { hiddenFromA11y, useColors } from '@/components/ui'

interface ScanIconProps {
  size?: number
  /** Stroke colour; default `inkMuted`. */
  color?: ColorValue
}

const stroke = (color: ColorValue) =>
  ({ stroke: color, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }) as const

/** "Choose photo": a print with a hill and the sun. */
export function PhotoIcon({ size = 24, color }: ScanIconProps) {
  const colors = useColors()
  const s = stroke(color ?? colors.inkMuted)
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={4.5} width={17} height={15} rx={2} {...s} />
      <Circle cx={9} cy={9.5} r={1.75} {...s} />
      <Path d="M3.75 17.5l5-5 3.5 3.5 2.75-2.75 5.25 5.25" {...s} />
    </Svg>
  )
}

/** "Type prices": a pen over the two price lines of a slip. */
export function TypeIcon({ size = 24, color }: ScanIconProps) {
  const colors = useColors()
  const s = stroke(color ?? colors.inkMuted)
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 8h7M4 12.5h5M4 17h4" {...s} />
      <Path d="M13 19.5l.6-3.1 6-6a1.75 1.75 0 0 1 2.5 2.5l-6 6z" {...s} />
    </Svg>
  )
}

/** The camera on the permission card. */
export function CameraIcon({ size = 24, color }: ScanIconProps) {
  const colors = useColors()
  const s = stroke(color ?? colors.inkMuted)
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M3.5 8.5a2 2 0 0 1 2-2h2.3l1.5-2h5.4l1.5 2h2.3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"
        {...s}
      />
      <Circle cx={12} cy={13} r={3.5} {...s} />
    </Svg>
  )
}

/**
 * The four viewfinder corners over the live camera, one SVG at the frame's real size. White (`onChip`) so they read
 * on any board, 3 dp with round caps; they never move, so reduced motion changes nothing here.
 */
export function ViewfinderCorners({
  width,
  height,
  inset = 20,
  arm = 30,
  radius = 10,
  color,
}: {
  width: number
  height: number
  inset?: number
  arm?: number
  radius?: number
  color?: ColorValue
}) {
  const colors = useColors()
  if (!(width > 0 && height > 0)) return null
  const l = inset
  const t = inset
  const r = width - inset
  const b = height - inset
  const d = [
    `M${l} ${t + arm}V${t + radius}Q${l} ${t} ${l + radius} ${t}H${l + arm}`,
    `M${r - arm} ${t}H${r - radius}Q${r} ${t} ${r} ${t + radius}V${t + arm}`,
    `M${r} ${b - arm}V${b - radius}Q${r} ${b} ${r - radius} ${b}H${r - arm}`,
    `M${l + arm} ${b}H${l + radius}Q${l} ${b} ${l} ${b - radius}V${b - arm}`,
  ].join('')
  return (
    <Svg {...hiddenFromA11y} width={width} height={height} pointerEvents="none" style={{ position: 'absolute' }}>
      <Path d={d} {...stroke(color ?? colors.onChip)} strokeWidth={3} />
    </Svg>
  )
}
