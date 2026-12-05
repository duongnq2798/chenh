/**
 * The seal in each signing phase (DESIGN §2.1, §8), drawn with react-native-svg:
 * - dashed: not recorded yet. The empty seat where the stamp will land: two dashed rings in `lineStrong`.
 *   Pass `seatLabel` ("Not recorded yet") to write the words inside the seat.
 * - outline: the wallet is open (solid `seal` outer ring, still empty)
 * - ring: sent, waiting for the network (outer ring plus the inner ring)
 * - stamped: recorded on Solana devnet. Renders SealStamp (see seal-stamp.tsx) with `time` and `network`.
 * - glyph: 16 dp filled mark beside recorded prices in Boards
 * The words that go with each state are always written by the screen too; the mark itself is hidden from screen
 * readers unless `accessibilityLabel` (or `seatLabel`) is passed.
 */
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { fontFamily, layout } from '@/constants/theme'
import { hiddenFromA11y } from './icons'
import { SEAL_WORD, SealStamp } from './seal-stamp'
import { Text } from './text'
import { useColors } from './theme'

export { SEAL_WORD }

export type SealVariant = 'dashed' | 'outline' | 'ring' | 'stamped' | 'glyph'

/** The seat's words scale with the system font up to this cap, and the seat grows with them. */
export const SEAT_LABEL_FONT_CAP = 1.2

/** Ring geometry for a seal of `size` dp: stroke width, outer and inner ring radii (centre of the stroke). */
export function sealRings(size: number) {
  const c = size / 2
  // Stroke in dp: thin at glyph sizes, about 2 dp on the 92 dp seat.
  const sw = Math.max(1.25, Math.min(2, size / 48))
  const outer = c - sw / 2
  const inner = size >= 40 ? outer - Math.max(4, size * 0.09) : outer * 0.62
  return { c, sw, outer, inner }
}

/**
 * The seat's diameter at a given system font scale: the base size times the font scale (1 to the cap), so the words
 * inside keep the same room at every scale.
 */
export function seatSize(base: number, fontScale: number): number {
  const scale = Math.min(SEAT_LABEL_FONT_CAP, Math.max(1, Number.isFinite(fontScale) ? fontScale : 1))
  return base * scale
}

/**
 * Widest line the seat's words may take: the inner ring's diameter less 4 dp each side. Wide enough that the longest
 * word of "Not recorded yet" / "Chưa ghi lên Solana" never breaks mid-word (kit test measures the bundled font).
 */
export function seatLabelMaxWidth(size: number): number {
  return 2 * sealRings(size).inner - 8
}

export interface SealMarkProps {
  variant: SealVariant
  /**
   * dp. Defaults: glyph 16, stamped `layout.sealSize` (136), others 24 (use `layout.sealSeat`, 92, for the seat). A
   * dashed seat with `seatLabel` grows with the system font scale (up to 1.2x) so its words keep their room.
   */
  size?: number
  /** Stamped only: the sealing time, e.g. "09:41" or "09:41 UTC" (a trailing zone moves under the time). */
  time?: string
  /** Stamped only: small date line above the time. */
  date?: string
  /** Stamped only: the network word on the bottom arc ("devnet"; drawn upper-case). */
  network?: string
  /** Stamped only: press it in on mount (reduced motion: crossfade). */
  animate?: boolean
  /**
   * Stamped only: resting tilt in degrees. Default 0 here, because screens that wrap SealMark in their own landing
   * animation apply the −6° themselves; use SealStamp (default −6°, `animate`) to let the stamp do both.
   */
  tilt?: number
  /** Dashed only: words inside the seat, e.g. "Not recorded yet". Read by screen readers. */
  seatLabel?: string
  /** Read by screen readers instead of hiding the mark. */
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function SealMark({
  variant,
  size: sizeProp,
  time,
  date,
  network,
  animate,
  tilt = 0,
  seatLabel,
  accessibilityLabel,
  style,
  testID,
}: SealMarkProps) {
  const colors = useColors()
  const { fontScale } = useWindowDimensions()
  const baseSize = sizeProp ?? (variant === 'glyph' ? 16 : variant === 'stamped' ? layout.sealSize : 24)
  const labelled = variant === 'dashed' && Boolean(seatLabel) && baseSize >= 72
  const size = labelled ? seatSize(baseSize, fontScale) : baseSize

  if (variant === 'stamped') {
    const m = time ? /^(.*?)\s+([A-Z]{2,5}(?:[+−-]\d+)?)$/.exec(time) : null
    return (
      <SealStamp
        size={size}
        time={m ? m[1] : time}
        zone={m ? m[2] : undefined}
        date={date}
        network={network}
        animate={animate}
        tilt={tilt}
        accessibilityLabel={accessibilityLabel}
        style={style}
        testID={testID}
      />
    )
  }

  const label = accessibilityLabel ?? seatLabel
  const a11y = label
    ? { accessible: true, accessibilityLabel: label, accessibilityRole: 'image' as const }
    : hiddenFromA11y
  const { c, sw, outer, inner } = sealRings(size)

  if (variant === 'glyph') {
    return (
      <View {...a11y} testID={testID} style={[{ width: size, height: size }, style]}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={c} fill={colors.seal} />
          <Circle cx={c} cy={c} r={c * 0.62} fill="none" stroke={colors.onSeal} strokeWidth={Math.max(1, size / 14)} />
        </Svg>
      </View>
    )
  }

  const dash = variant === 'dashed' ? `${Math.max(2, size / 22)} ${Math.max(2, size / 26)}` : undefined
  const ringColor = variant === 'dashed' ? colors.lineStrong : colors.seal
  const showInner = variant === 'dashed' ? size >= 40 : variant === 'ring'

  return (
    <View {...a11y} testID={testID} style={[styles.center, { width: size, height: size }, style]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={outer} fill="none" stroke={ringColor} strokeWidth={sw} strokeDasharray={dash} />
        {showInner ? (
          <Circle cx={c} cy={c} r={inner} fill="none" stroke={ringColor} strokeWidth={sw} strokeDasharray={dash} />
        ) : null}
      </Svg>
      {labelled ? (
        <Text
          variant="caption"
          tone="inkMuted"
          align="center"
          maxFontSizeMultiplier={SEAT_LABEL_FONT_CAP}
          style={[styles.seatLabel, { maxWidth: seatLabelMaxWidth(size) }]}
        >
          {seatLabel}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  seatLabel: { fontFamily: fontFamily.uiSemiBold },
})
