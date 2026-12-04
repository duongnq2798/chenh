/**
 * "3 verified Seeker devices saw SJC bar sell at 135.300.000 ₫ per lượng today" (DESIGN §9.7). The count comes
 * from the server (once per Seeker Genesis Token mint when verified). Unverified counts say so in words.
 */
import { StyleSheet, View } from 'react-native'
import { CheckGlyph, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { formatVnd } from '@/lib/format'
import { useT, type I18nKey } from '@/lib/i18n'
import { KIND_KEY, PER_UNIT_KEY } from '@/features/sign/labels'
import type { ConsensusLine as Line } from './feed-model'

export function ConsensusLine({ line, testID }: { line: Line; testID: string }) {
  const { t, lang } = useT()
  const key: I18nKey =
    line.basis === 'verified'
      ? line.devices === 1
        ? 'boards.consensusVerifiedOne'
        : 'boards.consensusVerifiedMany'
      : line.devices === 1
        ? 'boards.consensusUnverifiedOne'
        : 'boards.consensusUnverifiedMany'
  const sentence = t(key, {
    n: line.devices,
    kind: t(KIND_KEY[line.kind]),
    price: formatVnd(line.s, lang),
    // The template writes "{price}{unit}": the unit brings its own leading space, so none is left over without it.
    unit: line.unit ? ` ${t(PER_UNIT_KEY[line.unit])}` : '',
  })
  return (
    <View style={styles.row} testID={testID} accessible>
      {line.basis === 'verified' ? <CheckGlyph size={16} /> : null}
      <View style={styles.grow}>
        <Text variant="body">{sentence}</Text>
        {line.area ? (
          <Text variant="ledgerSmall" tone="inkMuted">
            {t('boards.consensusArea', { area: line.area })}
          </Text>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  grow: { flex: 1, gap: spacing.xxs },
})
