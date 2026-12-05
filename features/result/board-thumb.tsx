/**
 * The top corner of the Result slip: the photo of the board (if any) and the seal's place.
 * - Not signed yet: the empty 92 dp seat, two dashed rings with the words "Not recorded yet" inside, where the
 *   red stamp will land (direction A). The words are part of the seat and are read with it.
 * - Sealed from this Result: the filled seal glyph and "Recorded on Solana devnet".
 * The words always say which, never the outline alone (DESIGN §2.1).
 */
import { Image } from 'expo-image'
import { StyleSheet, View } from 'react-native'
import { SealMark, Text, useColors } from '@/components/ui'
import { layout, radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'

const THUMB = 64

export function BoardPhoto({ photoUri, testID }: { photoUri: string; testID?: string }) {
  const colors = useColors()
  return (
    <View testID={testID} style={[styles.thumb, { backgroundColor: colors.photoBg, borderColor: colors.line }]}>
      <Image
        source={{ uri: photoUri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    </View>
  )
}

export function BoardThumb({ sealed, testID }: { sealed: boolean; testID?: string }) {
  const { t } = useT()
  if (sealed) {
    return (
      <View style={styles.recorded} testID={testID} accessible accessibilityLabel={t('result.recorded')}>
        <SealMark variant="glyph" size={28} />
        <Text variant="label" tone="seal" align="center" style={styles.recordedWords}>
          {t('result.recorded')}
        </Text>
      </View>
    )
  }
  return (
    <View testID={testID}>
      <SealMark
        variant="dashed"
        size={layout.sealSeat}
        seatLabel={t('result.notRecorded')}
        testID={testID ? `${testID}-state` : undefined}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radii.paper,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  recorded: { width: layout.sealSeat, alignItems: 'center', gap: spacing.xs },
  recordedWords: { maxWidth: layout.sealSeat },
})
