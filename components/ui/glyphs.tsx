/**
 * Small glyphs drawn with Views (no icon font or SVG in the bundle; DESIGN §12 item 3).
 * Every glyph is decorative: the word next to it carries the meaning, so they are hidden from screen readers.
 */
import { StyleSheet, View, type ColorValue } from 'react-native'
import { useColors } from './theme'

interface GlyphProps {
  size?: number
  color?: ColorValue
}

const hidden = { importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const

/** A tick inside a circle: "Verified Seeker", "Confirmed". */
export function CheckGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.ink
  const stroke = Math.max(1.5, size / 9)
  return (
    <View
      {...hidden}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, borderColor: c, borderWidth: stroke },
      ]}
    >
      <View
        style={{
          width: size * 0.26,
          height: size * 0.48,
          borderRightWidth: stroke,
          borderBottomWidth: stroke,
          borderColor: c,
          transform: [{ rotate: '45deg' }],
          marginTop: -size * 0.1,
        }}
      />
    </View>
  )
}

/** "!" inside a circle: errors (in `danger`) and checks needed (in `warn`). */
export function AlertGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.danger
  const stroke = Math.max(1.5, size / 9)
  return (
    <View
      {...hidden}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, borderColor: c, borderWidth: stroke },
      ]}
    >
      <View style={{ width: stroke, height: size * 0.32, backgroundColor: c, borderRadius: stroke }} />
      <View
        style={{ width: stroke, height: stroke, backgroundColor: c, marginTop: size * 0.08, borderRadius: stroke }}
      />
    </View>
  )
}

/** A clock face: stale data. */
export function ClockGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.warn
  const stroke = Math.max(1.5, size / 9)
  return (
    <View
      {...hidden}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, borderColor: c, borderWidth: stroke },
      ]}
    >
      <View
        style={{
          position: 'absolute',
          width: stroke,
          height: size * 0.3,
          backgroundColor: c,
          bottom: size / 2 - stroke,
          left: size / 2 - stroke * 1.5,
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: size * 0.24,
          height: stroke,
          backgroundColor: c,
          top: size / 2 - stroke * 1.5,
          left: size / 2 - stroke * 1.5,
        }}
      />
    </View>
  )
}

/** A slashed circle: no network. */
export function OfflineGlyph({ size = 16, color }: GlyphProps) {
  const colors = useColors()
  const c = color ?? colors.warn
  const stroke = Math.max(1.5, size / 9)
  return (
    <View
      {...hidden}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, borderColor: c, borderWidth: stroke },
      ]}
    >
      <View style={{ width: size * 0.9, height: stroke, backgroundColor: c, transform: [{ rotate: '-45deg' }] }} />
    </View>
  )
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
})
