/**
 * The board photo with its number chips laid on the digits OCR found (DESIGN §9.3). When the chips have no boxes or
 * the photo's size is unknown, the chips sit in a tray under the photo instead. Direction A: the photo sits in one
 * framed well (`photoBg`, `control` radius, `lineStrong` edge) shared with the tray, like a print clipped above the
 * slip. The photo never leaves the phone.
 */
import { Image } from 'expo-image'
import { useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Text, useColors } from '@/components/ui'
import { layout, radii, spacing } from '@/constants/theme'
import type { Chip, OcrBox } from '@/features/scan/parse-board'
import { NumberChip, type ChipLook } from './number-chip'

export interface PhotoChip {
  chip: Chip
  look: ChipLook
  outOfRange: boolean
  code?: string
  label: string
}

export interface PhotoBoardProps {
  uri: string
  /** Pixel size from the camera or picker; 0 when unknown. */
  width: number
  height: number
  chips: PhotoChip[]
  chipHint: string
  photoLabel: string
  /** Shown over the photo while OCR runs (or null). */
  overlay?: string | null
  onChip: (id: number) => void
  onError: () => void
}

const MAX_HEIGHT = 380

/** Photo size that matches the OCR boxes: ML Kit reports boxes on the upright image, which may be the picker's size
 * rotated by EXIF; if the boxes only fit the swapped size, use it. */
export function fitSize(width: number, height: number, boxes: OcrBox[]): { width: number; height: number } | null {
  if (!(width > 0 && height > 0)) return null
  const maxX = Math.max(0, ...boxes.map((b) => b.x + b.w))
  const maxY = Math.max(0, ...boxes.map((b) => b.y + b.h))
  const fits = (w: number, h: number) => maxX <= w * 1.02 && maxY <= h * 1.02
  if (fits(width, height)) return { width, height }
  if (fits(height, width)) return { width: height, height: width }
  return { width, height }
}

export function PhotoBoard({
  uri,
  width,
  height,
  chips,
  chipHint,
  photoLabel,
  overlay,
  onChip,
  onError,
}: PhotoBoardProps) {
  const colors = useColors()
  const [boxW, setBoxW] = useState(0)
  const [loaded, setLoaded] = useState<{ width: number; height: number } | null>(null)

  const boxes = chips.map((c) => c.chip.box).filter((b): b is OcrBox => Boolean(b))
  const size = fitSize(width || loaded?.width || 0, height || loaded?.height || 0, boxes)
  const allBoxed = chips.length > 0 && boxes.length === chips.length
  const aspect = size ? size.height / size.width : 0.75
  const frameH = boxW > 0 ? Math.min(boxW * aspect, MAX_HEIGHT) : 0
  const scale = size && boxW > 0 ? Math.min(boxW / size.width, frameH / size.height) : 0
  const ox = size ? (boxW - size.width * scale) / 2 : 0
  const oy = size ? (frameH - size.height * scale) / 2 : 0
  const overlayChips = allBoxed && scale > 0

  const onLayout = (e: LayoutChangeEvent) => setBoxW(e.nativeEvent.layout.width)

  const renderChip = (c: PhotoChip, style?: object) => (
    <NumberChip
      key={c.chip.id}
      digits={c.chip.digits}
      look={c.look}
      outOfRange={c.outOfRange}
      code={c.code}
      accessibilityLabel={c.label}
      accessibilityHint={chipHint}
      onPress={() => onChip(c.chip.id)}
      style={style}
      testID={`chip-${c.chip.id}`}
    />
  )

  return (
    <View style={[styles.wrap, { backgroundColor: colors.photoBg, borderColor: colors.lineStrong }]}>
      <View
        onLayout={onLayout}
        style={[styles.frame, { height: frameH || 240, backgroundColor: colors.photoBg }]}
        testID="confirm-photo"
      >
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          accessible
          accessibilityLabel={photoLabel}
          onLoad={(e) => setLoaded({ width: e.source.width, height: e.source.height })}
          onError={onError}
        />
        {overlayChips
          ? chips.map((c) => {
              const b = c.chip.box!
              const left = Math.max(0, Math.min(boxW - layout.chipMinWidth, ox + b.x * scale))
              const top = Math.max(
                0,
                Math.min(frameH - layout.chipHeight, oy + (b.y + b.h / 2) * scale - layout.chipHeight / 2),
              )
              return renderChip(c, { position: 'absolute', left, top })
            })
          : null}
        {overlay ? (
          <View style={[styles.overlay, { backgroundColor: colors.chipScrim }]} accessibilityLiveRegion="polite">
            <Text variant="body" tone="onChip">
              {overlay}
            </Text>
          </View>
        ) : null}
      </View>
      {!overlayChips && chips.length > 0 ? (
        <View style={[styles.strip, { borderTopColor: colors.lineStrong }]}>{chips.map((c) => renderChip(c))}</View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radii.control, borderWidth: 1, overflow: 'hidden' },
  frame: { width: '100%', overflow: 'hidden' },
  overlay: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.control,
  },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
