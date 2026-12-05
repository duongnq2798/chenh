/**
 * The Chênh mark from tools/brand/mark.svg, small, for the header: a red seal with a knocked-out inner ring holding
 * two gold bars at different heights (the gap between a shop board and world gold). Same geometry as the app icon.
 * Decorative (hidden); `Wordmark` pairs it with "Chênh" in the product voice and reads as the app name.
 */
import { StyleSheet, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle, G, Path } from 'react-native-svg'
import { spacing } from '@/constants/theme'
import { hiddenFromA11y } from './icons'
import { Text } from './text'
import { useTheme } from './theme'

export interface MarkProps {
  /** dp; default 28. */
  size?: number
  /** What shows through the knocked-out ring; default the screen ground `bg`. */
  ringColor?: ColorValue
  style?: StyleProp<ViewStyle>
}

export function Mark({ size = 28, ringColor, style }: MarkProps) {
  const { name, colors } = useTheme()
  // Light: gold bars on the red seal (as the icon). Dark: the seal is a light red, so the bars go dark to stay visible.
  const bars = name === 'dark' ? colors.onSeal : colors.goldOnLacquer
  return (
    <Svg {...hiddenFromA11y} width={size} height={size} viewBox="-512 -512 1024 1024" style={style}>
      <Circle r={500} fill={colors.seal} />
      <Circle r={416} fill="none" stroke={ringColor ?? colors.bg} strokeWidth={48} />
      <G fill={bars}>
        <Path d="M-300,200 L0,200 L-45,-10 L-255,-10 Z" />
        <Path d="M0,10 L300,10 L255,-200 L45,-200 Z" />
      </G>
    </Svg>
  )
}

/** The brand name. Not translated. */
export const APP_NAME = 'Chênh'

export interface WordmarkProps {
  /** Mark diameter in dp; default 28. */
  markSize?: number
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Mark + "Chênh" in `wordmark` (Spectral SemiBold 26). Read as "Chênh". */
export function Wordmark({ markSize = 28, style, testID }: WordmarkProps) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="header"
      accessibilityLabel={APP_NAME}
      style={[styles.row, style]}
    >
      <Mark size={markSize} />
      <Text variant="wordmark" maxFontSizeMultiplier={1.3}>
        {APP_NAME}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 1 },
})
