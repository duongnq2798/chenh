/**
 * The red round seal pressed onto the slip when the board is recorded (DESIGN §2.1, §3.6): a lacquer-red disc with
 * "CHÊNH" on the top arc, "DEVNET" on the bottom arc, the sealing time in the centre (Sealed passes when this phone
 * saw the confirmation, never the observed "Seen" time), and seeded ink grain so it looks pressed, not printed (the same seed always draws the same stamp).
 *
 * Static by default. `animate` presses it in once on mount: scale 1.25 -> 1, opacity 0 -> 1, tilt 0 -> -6° over
 * 520 ms; under reduced motion a 120 ms crossfade at the final tilt. Hidden from screen readers unless an
 * `accessibilityLabel` is passed: the screen writes "Board recorded on Solana devnet" next to it.
 */
import { useEffect, useMemo, useState } from 'react'
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg'
import { fontFamily, layout, motion } from '@/constants/theme'
import { useReducedMotion } from '@/utils/a11y'
import { hiddenFromA11y } from './icons'
import { arcAngles, hashSeed, seededGrain } from './shapes'
import { useColors } from './theme'

/** The seal's own mark, not a label: one of the few all-caps words in the app (DESIGN §4). */
export const SEAL_WORD = 'CHÊNH'
export const SEAL_NETWORK = 'DEVNET'

export interface SealStampProps {
  /** Diameter in dp; default `layout.sealSize` (136). */
  size?: number
  /** The sealing time, centre line, e.g. "01:05" (Sealed: when this phone saw the confirmation, UTC). */
  time?: string
  /** Small line above the time, e.g. "05.12.2026". */
  date?: string
  /** Under the time; default "UTC" when a time is given. */
  zone?: string
  /** Bottom arc; default "DEVNET". Shown upper-case. */
  network?: string
  /** Resting tilt in degrees; default `motion.sealTiltDeg` (−6). */
  tilt?: number
  /** Press the stamp in once on mount (reduced motion: crossfade). Default false (static). */
  animate?: boolean
  /** Seeds the ink grain; default the time and date. */
  grainSeed?: string
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

const BOX = 136
const C = BOX / 2

export function SealStamp({
  size = layout.sealSize,
  time,
  date,
  zone,
  network = SEAL_NETWORK,
  tilt = motion.sealTiltDeg,
  animate = false,
  grainSeed,
  accessibilityLabel,
  style,
  testID,
}: SealStampProps) {
  const colors = useColors()
  const reduced = useReducedMotion()
  const [progress] = useState(() => new Animated.Value(animate ? 0 : 1))

  useEffect(() => {
    if (!animate) return
    const [x1, y1, x2, y2] = motion.easing.stamp
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: reduced ? motion.duration.reduced : motion.duration.stamp,
      easing: reduced ? Easing.linear : Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [animate, progress, reduced])

  const seed = grainSeed ?? `${date ?? ''}|${time ?? ''}|${network}`
  const grain = useMemo(() => seededGrain(hashSeed(seed), 80, 64), [seed])
  const worn = useMemo(() => wornArcs(hashSeed(`${seed}#arcs`)), [seed])

  const deg = `${tilt}deg`
  const motionStyle =
    !animate || reduced
      ? { opacity: progress, transform: [{ rotate: deg }] }
      : {
          opacity: progress,
          transform: [
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) },
            { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', deg] }) },
          ],
        }

  const a11y = accessibilityLabel
    ? { accessible: true, accessibilityLabel, accessibilityRole: 'image' as const }
    : hiddenFromA11y
  const ink = colors.onSeal
  const top = SEAL_WORD.split('')
  const bottom = network.toLocaleUpperCase('en-US').split('')
  const shownZone = zone ?? (time ? 'UTC' : undefined)

  return (
    <View {...a11y} testID={testID} style={[{ width: size, height: size }, style]}>
      <Animated.View style={[{ width: size, height: size }, motionStyle]}>
        <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
          <Circle cx={C} cy={C} r={66} fill={colors.seal} opacity={0.95} />
          <Circle cx={C} cy={C} r={62} fill="none" stroke={ink} strokeWidth={1.2} />
          <Circle cx={C} cy={C} r={37} fill="none" stroke={ink} strokeWidth={1.4} />
          {arcAngles(top.length, 84).map((a, i) => (
            <G key={`t${i}`} transform={`rotate(${a} ${C} ${C})`}>
              <SvgText
                x={C}
                y={C - 50 + 5}
                fill={ink}
                fontFamily={fontFamily.product}
                fontSize={15}
                textAnchor="middle"
              >
                {top[i]}
              </SvgText>
            </G>
          ))}
          {arcAngles(bottom.length, 72).map((a, i) => (
            <G key={`b${i}`} transform={`rotate(${-a} ${C} ${C})`}>
              <SvgText
                x={C}
                y={C + 50 + 3.5}
                fill={ink}
                fontFamily={fontFamily.ledgerMedium}
                fontSize={10}
                textAnchor="middle"
              >
                {bottom[i]}
              </SvgText>
            </G>
          ))}
          {/* Lozenges at 3 and 9 o'clock separate the two arcs. */}
          <Path
            d={`M${C - 52} ${C}l2.5 -2.5 2.5 2.5 -2.5 2.5z M${C + 47} ${C}l2.5 -2.5 2.5 2.5 -2.5 2.5z`}
            fill={ink}
          />
          {date ? (
            <SvgText
              x={C}
              y={C - 13}
              fill={ink}
              fontFamily={fontFamily.ledgerMedium}
              fontSize={8.5}
              textAnchor="middle"
            >
              {date}
            </SvgText>
          ) : null}
          {time ? (
            <SvgText x={C} y={C + 7} fill={ink} fontFamily={fontFamily.product} fontSize={21} textAnchor="middle">
              {time}
            </SvgText>
          ) : null}
          {shownZone ? (
            <SvgText x={C} y={C + 20} fill={ink} fontFamily={fontFamily.ledgerMedium} fontSize={8} textAnchor="middle">
              {shownZone}
            </SvgText>
          ) : null}
          {grain.map((d, i) => (
            <Circle key={`g${i}`} cx={C + d.x} cy={C + d.y} r={d.r} fill={colors.surface} opacity={d.opacity * 0.8} />
          ))}
          {worn.map((d, i) => (
            <Path key={`w${i}`} d={d} fill="none" stroke={colors.surface} strokeWidth={1.4} opacity={0.5} />
          ))}
        </Svg>
      </Animated.View>
    </View>
  )
}

/** A few short arcs near the rim where the ink did not take. */
function wornArcs(seed: number): string[] {
  const out: string[] = []
  let s = seed
  for (let i = 0; i < 4; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    const start = (s / 4294967296) * Math.PI * 2
    const len = 0.12 + ((s >>> 8) % 100) / 1000
    const r = 56 + ((s >>> 16) % 9)
    const p = (a: number) => `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`
    out.push(`M${p(start)} A${r} ${r} 0 0 1 ${p(start + len)}`)
  }
  return out
}
