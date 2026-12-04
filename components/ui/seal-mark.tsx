/**
 * The seal (DESIGN §2.1, §8), built from border circles:
 * - dashed: not recorded yet (lineStrong, dashed, empty)
 * - outline: the wallet is open (solid seal outline, empty)
 * - ring: sent, waiting for the network (outline plus an inner ring)
 * - stamped: recorded on Solana devnet (filled seal disc, "CHÊNH", the observed time, "devnet")
 * - glyph: 16 dp filled mark beside recorded prices in Boards
 * The words that go with each state are always written next to it by the screen; the mark itself is hidden
 * from screen readers unless a label is passed.
 */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { layout } from '@/constants/theme'
import { Text } from './text'
import { useColors } from './theme'

export type SealVariant = 'dashed' | 'outline' | 'ring' | 'stamped' | 'glyph'

export interface SealMarkProps {
  variant: SealVariant
  size?: number
  /** Stamped only: the observed time line, e.g. "09:41 UTC". */
  time?: string
  /** Stamped only: the network line ("devnet"). */
  network?: string
  /** Read by screen readers instead of hiding the mark. */
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** The seal's own mark, not a label: the one all-caps word in the app (DESIGN §6). */
export const SEAL_WORD = 'CHÊNH'

export function SealMark({ variant, size: sizeProp, time, network, accessibilityLabel, style, testID }: SealMarkProps) {
  const colors = useColors()
  const size = sizeProp ?? (variant === 'glyph' ? 16 : variant === 'stamped' ? layout.sealSize : 24)
  const a11y = accessibilityLabel
    ? { accessible: true, accessibilityLabel, accessibilityRole: 'image' as const }
    : { importantForAccessibility: 'no-hide-descendants' as const, accessibilityElementsHidden: true }
  const circle = { width: size, height: size, borderRadius: size / 2 }
  const stroke = Math.max(1.5, Math.round(size / 16))

  if (variant === 'glyph' || variant === 'stamped') {
    return (
      <View {...a11y} testID={testID} style={[styles.center, circle, { backgroundColor: colors.seal }, style]}>
        {variant === 'stamped' ? (
          <View style={[styles.center, styles.inner, { borderColor: colors.onSeal, borderRadius: size }]}>
            <Text
              variant="title"
              tone="onSeal"
              maxFontSizeMultiplier={1}
              style={{ fontSize: size * 0.2, lineHeight: size * 0.26 }}
            >
              {SEAL_WORD}
            </Text>
            {time ? (
              <Text
                variant="ledgerSmall"
                tone="onSeal"
                maxFontSizeMultiplier={1}
                style={{ fontSize: size * 0.1, lineHeight: size * 0.14 }}
              >
                {time}
              </Text>
            ) : null}
            {network ? (
              <Text
                variant="ledgerSmall"
                tone="onSeal"
                maxFontSizeMultiplier={1}
                style={{ fontSize: size * 0.1, lineHeight: size * 0.14 }}
              >
                {network}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    )
  }

  const outline: ViewStyle =
    variant === 'dashed'
      ? { borderColor: colors.lineStrong, borderStyle: 'dashed', borderWidth: stroke }
      : { borderColor: colors.seal, borderWidth: stroke }

  return (
    <View {...a11y} testID={testID} style={[styles.center, circle, outline, style]}>
      {variant === 'ring' ? (
        <View
          style={{
            width: size * 0.62,
            height: size * 0.62,
            borderRadius: size,
            borderWidth: stroke,
            borderColor: colors.seal,
          }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  inner: { position: 'absolute', top: '7%', left: '7%', right: '7%', bottom: '7%', borderWidth: 1 },
})
