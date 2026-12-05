/**
 * The board you confirmed, printed on a paper slip (direction A, DESIGN §9.4): torn edges, the seal's seat in the
 * top corner ("Not recorded yet" until a devnet signature confirms), when it was seen, the sample label when the
 * board came from a sample, and Mua vào / Bán ra on dotted leaders in the ledger voice.
 * Two voices only: the interface (Be Vietnam Pro) for words, the ledger (IBM Plex Mono) for prices and times.
 */
import { StyleSheet, View } from 'react-native'
import { Badge, FlaskIcon, Leader, moneyA11yLabel, PaperSlip, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import type { Row } from '@/shared/gold'
import { formatVnd } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { dualTime, parseReportTime } from '@/utils/time'
import { BoardPhoto, BoardThumb } from './board-thumb'
import type { ResultDraft } from './draft-store'

export function BoardSlip({ draft, row, testID = 'result-board' }: { draft: ResultDraft; row: Row; testID?: string }) {
  const { t, lang } = useT()
  const colors = useColors()
  const seen = parseReportTime(draft.report.t)
  const times = seen ? dualTime(seen) : null

  return (
    <PaperSlip testID={testID} contentStyle={styles.content}>
      <View style={styles.head}>
        <View style={styles.headText}>
          {draft.sample ? (
            <View style={styles.sample} testID="result-sample">
              <Badge label={t('result.sample')} glyph={<FlaskIcon size={14} color={colors.ink} strokeWidth={1.75} />} />
              <Text variant="small" tone="inkMuted">
                {t('result.sampleFrom', {
                  shop: draft.sample.shop,
                  date: draft.sample.date,
                  who: draft.sample.takenBy,
                })}
              </Text>
            </View>
          ) : null}
          {times ? (
            <Text variant="ledgerSmall" tone="inkMuted" testID="result-seen">
              {t('sealed.seen', { utc: times.utc, local: times.local, offset: times.offset })}
            </Text>
          ) : null}
          {draft.photoUri ? <BoardPhoto photoUri={draft.photoUri} testID="result-photo" /> : null}
        </View>
        <BoardThumb sealed={Boolean(draft.sealedSignature)} testID="result-thumb" />
      </View>

      <View style={styles.prices} testID="result-board-prices">
        {row.b !== undefined ? (
          <Leader
            label={t('side.b')}
            value={formatVnd(row.b, lang)}
            accessibilityLabel={`${t('side.b')}: ${moneyA11yLabel(row.b, lang, t)}`}
            testID="result-board-b"
          />
        ) : null}
        {row.s !== undefined ? (
          <Leader
            label={t('side.s')}
            value={formatVnd(row.s, lang)}
            accessibilityLabel={`${t('side.s')}: ${moneyA11yLabel(row.s, lang, t)}`}
            testID="result-board-s"
          />
        ) : null}
      </View>
    </PaperSlip>
  )
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headText: { flex: 1, gap: spacing.sm, alignItems: 'flex-start' },
  sample: { gap: spacing.xs, alignItems: 'flex-start' },
  prices: { gap: spacing.sm },
})
