/**
 * One signed board in the feed (DESIGN §9.7), drawn as a small paper slip torn at the bottom (direction A).
 * The filled seal glyph says these prices are on chain; each price is a receipt line with a dotted leader. The
 * premium line is computed now from CoinGecko for the report's observed time and says so. Under the perforation:
 * reporter as .skr or the full grouped address (never shortened), the Verified Seeker badge only when the server
 * says so, the shop name as untrusted text, the observed time in UTC and local time with its age, and the devnet
 * explorer link. Two voices only: interface (Be Vietnam Pro) and ledger (IBM Plex Mono).
 * `compact` is the Today version: lead row only, no shop, no path line.
 */
import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import {
  AddressText,
  Badge,
  Button,
  CheckGlyph,
  ExternalLink,
  Leader,
  moneyA11yLabel,
  PaperSlip,
  Perforation,
  SealMark,
  Text,
} from '@/components/ui'
import { layout, spacing } from '@/constants/theme'
import type { Kind, Row } from '@/shared/gold'
import { formatPct, formatVnd } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { KIND_KEY, PER_UNIT_KEY } from '@/features/sign/labels'
import { whenWords } from '@/features/today/when'
import { explorerUrl, leadKind, premiumFor, type FeedItemX } from './feed-model'
import { UntrustedText } from './untrusted-text'

export interface BoardRowProps {
  item: FeedItemX
  filter: Kind | null
  now: number
  /** False once the feed's CoinGecko-derived premiums are 24 h old or more: they are not shown. */
  premiumsShowable: boolean
  /** This phone sealed it: offer the receipt. */
  mine?: boolean
  compact?: boolean
  testID: string
}

export function BoardRow({ item, filter, now, premiumsShowable, mine, compact, testID }: BoardRowProps) {
  const { t, lang } = useT()
  const router = useRouter()
  const { report } = item
  const lead = leadKind(item, filter)
  const rows: Row[] = compact
    ? report.rows.filter((r) => r.k === lead)
    : [...report.rows.filter((r) => r.k === lead), ...report.rows.filter((r) => r.k !== lead)]
  const unitLabel = t(PER_UNIT_KEY[report.u])
  const seen = whenWords(report.t, now, t)
  const explorer = explorerUrl(item)

  return (
    <PaperSlip edges="bottom" testID={testID} contentStyle={styles.slip}>
      <View style={styles.top}>
        <SealMark variant="glyph" style={styles.glyph} />
        <View style={styles.grow}>
          {rows.map((row, i) => (
            <PriceRow key={row.k} row={row} unitLabel={unitLabel} lead={i === 0} testID={`${testID}-${row.k}`} />
          ))}

          {lead ? (
            <PremiumLine
              item={item}
              kind={lead}
              showable={premiumsShowable}
              format={(f) => formatPct(Math.abs(f), lang, { signed: false })}
              testID={`${testID}-premium`}
            />
          ) : null}
        </View>
      </View>

      <Perforation style={styles.perforation} />

      <View style={styles.meta}>
        <View style={styles.who}>
          {item.skr ? (
            <Text variant="ledger" testID={`${testID}-skr`}>
              {item.skr}
            </Text>
          ) : (
            <AddressText
              value={report.r}
              variant="ledgerSmall"
              label={t('boards.reporter')}
              testID={`${testID}-reporter`}
            />
          )}
          {item.verifiedSeeker ? (
            <Badge
              label={t('boards.verifiedSeeker')}
              tone="ok"
              glyph={<CheckGlyph size={14} />}
              testID={`${testID}-seeker`}
            />
          ) : null}
        </View>
        {!compact && report.shop ? <UntrustedText value={report.shop} testID={`${testID}-shop`} /> : null}
        {seen ? (
          <Text variant="ledgerSmall" tone="inkMuted" testID={`${testID}-seen`}>
            {t('boards.seen', { utc: seen.utc, local: seen.local, offset: seen.offset, age: seen.age })}
          </Text>
        ) : null}
        {!compact ? (
          <Text variant="small" tone="inkMuted" testID={`${testID}-path`}>
            {item.path === 'A' ? t('sealed.pathA') : t('sealed.pathB')}
          </Text>
        ) : null}
        {explorer ? (
          <ExternalLink
            label={t('sealed.explorerDevnet')}
            url={explorer}
            variant="small"
            testID={`${testID}-explorer`}
          />
        ) : null}
        {mine ? (
          <Button
            label={t('boards.openReceipt')}
            variant="text"
            onPress={() => router.push({ pathname: '/sealed', params: { sig: item.signature } })}
            testID={`${testID}-receipt`}
          />
        ) : null}
      </View>
    </PaperSlip>
  )
}

/** "SJC bar, per lượng" then one receipt line per side. The lead kind's amounts are larger than the others'. */
function PriceRow({ row, unitLabel, lead, testID }: { row: Row; unitLabel: string; lead: boolean; testID: string }) {
  const { t, lang } = useT()
  const line = (amount: number, label: string) => (
    <Leader
      label={label}
      value={formatVnd(amount, lang)}
      labelVariant="small"
      labelTone="inkMuted"
      valueVariant={lead ? 'ledgerLarge' : 'ledger'}
      accessibilityLabel={`${label}: ${moneyA11yLabel(amount, lang, t)}`}
    />
  )
  return (
    <View style={styles.rowBlock} testID={testID}>
      <Text variant="bodyStrong">{t('boards.kindUnit', { kind: t(KIND_KEY[row.k]), unit: unitLabel })}</Text>
      {row.b !== undefined ? line(row.b, t('side.b')) : null}
      {row.s !== undefined ? line(row.s, t('side.s')) : null}
    </View>
  )
}

function PremiumLine({
  item,
  kind,
  showable,
  format,
  testID,
}: {
  item: FeedItemX
  kind: Kind
  showable: boolean
  format: (fraction: number) => string
  testID: string
}) {
  const { t } = useT()
  if (!showable)
    return (
      <Text variant="small" tone="inkMuted" testID={testID}>
        {t('world.needsFresh')}
      </Text>
    )
  const p = premiumFor(item, kind)
  if (!p)
    return (
      <Text variant="small" tone="inkMuted" testID={testID}>
        {t('boards.noWorldThen')}
      </Text>
    )
  if (p.premiumSellPct === null) return null
  const key = p.premiumSellPct < 0 ? 'boards.belowThen' : 'boards.aboveThen'
  return (
    <View testID={testID} style={styles.premium}>
      <Text variant="bodyStrong">{t(key, { pct: format(p.premiumSellPct) })}</Text>
      <Text variant="small" tone="inkMuted">
        {t('boards.computedFromCoinGecko')}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  slip: { minHeight: layout.feedRowMin, gap: 0 },
  top: { flexDirection: 'row', gap: spacing.sm },
  glyph: { marginTop: 4 },
  grow: { flex: 1, gap: spacing.sm },
  rowBlock: { gap: 0 },
  premium: { gap: 0 },
  perforation: { marginVertical: spacing.sm },
  meta: { gap: spacing.xs },
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
})
