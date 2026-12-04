/**
 * The board as the person confirmed it, before it is signed: the photo thumbnail (if any) with the dashed seal
 * and the words "Not recorded yet", or, once this board was sealed from Result, the filled seal glyph and
 * "Recorded on Solana devnet". The words always say which, never the outline alone (DESIGN §2.1).
 */
import { Image } from 'expo-image'
import { StyleSheet, View } from 'react-native'
import { SealMark, Text, useColors } from '@/components/ui'
import { radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'

const THUMB = 72

export function BoardThumb({
  photoUri,
  sealed,
  testID,
}: {
  photoUri: string | null
  sealed: boolean
  testID?: string
}) {
  const { t } = useT()
  const colors = useColors()
  return (
    <View style={styles.row} testID={testID}>
      {photoUri ? (
        <View style={[styles.thumb, { backgroundColor: colors.photoBg }]}>
          <Image
            source={{ uri: photoUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            accessibilityIgnoresInvertColors
            accessible={false}
          />
          <View style={[styles.sealOnPhoto, { backgroundColor: colors.surface }]}>
            <SealMark variant={sealed ? 'glyph' : 'dashed'} size={sealed ? 16 : 24} />
          </View>
        </View>
      ) : (
        <SealMark variant={sealed ? 'glyph' : 'dashed'} size={sealed ? 16 : 24} />
      )}
      <Text variant="bodyStrong" style={styles.grow} testID={testID ? `${testID}-state` : undefined}>
        {sealed ? t('result.recorded') : t('result.notRecorded')}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.paper, overflow: 'hidden' },
  sealOnPhoto: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    borderRadius: 999,
    padding: 2,
  },
  grow: { flex: 1 },
})
