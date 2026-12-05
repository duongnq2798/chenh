/**
 * The double-ring seal glyph on the face of the sign controls (direction A, DESIGN §3.1): an outer ring and an
 * inner ring in `onSeal`. On the hold control the inner ring is drawn as an arc that closes while the person holds
 * (`progress`, 0..1, an Animated.Value driven by the hold timer), so the seal visibly "sets" before it is pressed.
 * Without `progress` (the sticky "Sign this board" button) both rings are whole. Decorative: hidden from screen
 * readers, the control's label says what happens.
 */
import { Animated, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { hiddenFromA11y, useColors } from '@/components/ui'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

export interface SealFaceProps {
  size?: number
  /** 0..1 while holding; omit for a whole glyph. */
  progress?: Animated.Value
  /** Draw the inner ring whole regardless of `progress` (not holding, busy phases). */
  closed?: boolean
}

export function SealFace({ size = 26, progress, closed = false }: SealFaceProps) {
  const colors = useColors()
  const c = size / 2
  const outerW = Math.max(1.75, size / 13)
  const innerW = Math.max(1.5, size / 16)
  const rOuter = c - outerW / 2
  const rInner = c * 0.52
  const circ = 2 * Math.PI * rInner

  return (
    <View {...hiddenFromA11y} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={rOuter} fill="none" stroke={colors.onSeal} strokeWidth={outerW} />
        {progress && !closed ? (
          <>
            {/* The faint track the arc closes over. */}
            <Circle
              cx={c}
              cy={c}
              r={rInner}
              fill="none"
              stroke={colors.onSeal}
              strokeOpacity={0.35}
              strokeWidth={innerW}
            />
            <AnimatedCircle
              cx={c}
              cy={c}
              r={rInner}
              fill="none"
              stroke={colors.onSeal}
              strokeWidth={innerW}
              strokeLinecap="round"
              strokeDasharray={`${circ} ${circ}`}
              strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [circ, 0] })}
              transform={`rotate(-90 ${c} ${c})`}
            />
          </>
        ) : (
          <Circle cx={c} cy={c} r={rInner} fill="none" stroke={colors.onSeal} strokeWidth={innerW} />
        )}
      </Svg>
    </View>
  )
}
