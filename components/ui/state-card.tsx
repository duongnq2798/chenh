/**
 * Every non-happy state in one component (DESIGN §8, §9):
 * - loading: skeleton blocks shaped like content, `surfaceSunken`, static (no shimmer), announced once as "Loading"
 * - empty: dashed outline on the paper with the dashed seal seat, a title, one sentence, one action
 *   (one sentence alone renders as a compact row)
 * - error: what happened, the code, and Retry
 * - offline / stale: a `warn` banner with a glyph, one sentence, one optional action; never dismissible
 * Callers pass the words (title/body) for their screen; defaults exist for the generic cases.
 */
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import { radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { Button } from './button'
import { Card } from './card'
import { AlertGlyph, ClockGlyph, OfflineGlyph } from './glyphs'
import { SealMark } from './seal-mark'
import { Text } from './text'
import { useColors } from './theme'

export type StateKind = 'loading' | 'empty' | 'error' | 'offline' | 'stale'

export interface StateCardProps {
  kind: StateKind
  title?: string
  body?: string
  /** Error code shown as "Code: …" (errors only). */
  code?: string
  actionLabel?: string
  onAction?: () => void
  /** Loading only: how many skeleton lines (default 3). */
  lines?: number
  /** Loading only: a taller first block (a big number). */
  hero?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

const WIDTHS: DimensionValue[] = ['92%', '64%', '78%', '48%', '70%']

export function StateCard(props: StateCardProps) {
  const { kind, style, testID } = props
  if (kind === 'loading') return <Skeleton lines={props.lines ?? 3} hero={props.hero} style={style} testID={testID} />
  if (kind === 'offline' || kind === 'stale') return <Banner {...props} />
  if (kind === 'empty') return <EmptyCard {...props} />
  return <ErrorCard {...props} />
}

function Skeleton({
  lines,
  hero,
  style,
  testID,
}: {
  lines: number
  hero?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}) {
  const { t } = useT()
  const colors = useColors()
  return (
    <View
      testID={testID ?? 'state-loading'}
      accessible
      accessibilityLabel={t('common.loading')}
      accessibilityState={{ busy: true }}
      style={[styles.skeleton, { borderColor: colors.line, backgroundColor: colors.surface }, style]}
    >
      {hero ? <View style={[styles.block, styles.hero, { backgroundColor: colors.surfaceSunken }]} /> : null}
      {Array.from({ length: lines }, (_, i) => (
        <View
          key={i}
          style={[styles.block, { width: WIDTHS[i % WIDTHS.length], backgroundColor: colors.surfaceSunken }]}
        />
      ))}
    </View>
  )
}

function EmptyCard({ title, body, actionLabel, onAction, style, testID }: StateCardProps) {
  // One sentence and nothing to do: a compact row (the dashed seat, then the words), as on Today.
  if (!title && !(actionLabel && onAction)) {
    return (
      <Card variant="dashed" style={[styles.emptyRow, style]} testID={testID ?? 'state-empty'}>
        <SealMark variant="dashed" size={40} />
        {body ? (
          <Text variant="body" tone="inkMuted" style={styles.grow}>
            {body}
          </Text>
        ) : null}
      </Card>
    )
  }
  return (
    <Card variant="dashed" style={[styles.center, style]} testID={testID ?? 'state-empty'}>
      <SealMark variant="dashed" size={40} />
      {title ? (
        <Text variant="heading" align="center">
          {title}
        </Text>
      ) : null}
      {body ? (
        <Text variant="body" tone="inkMuted" align="center">
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="secondary"
          testID={testID ? `${testID}-action` : 'state-empty-action'}
        />
      ) : null}
    </Card>
  )
}

function ErrorCard({ title, body, code, actionLabel, onAction, style, testID }: StateCardProps) {
  const { t } = useT()
  const colors = useColors()
  return (
    <View
      testID={testID ?? 'state-error'}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.danger }, style]}
    >
      <View style={styles.row} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
        <AlertGlyph size={20} color={colors.danger} />
        <View style={styles.grow}>
          <Text variant="bodyStrong">{title ?? t('error.unknown')}</Text>
          {body ? (
            <Text variant="body" tone="inkMuted">
              {body}
            </Text>
          ) : null}
          {code ? (
            <Text variant="ledgerSmall" tone="inkMuted">
              {t('ui.errorCode', { code })}
            </Text>
          ) : null}
        </View>
      </View>
      {onAction ? (
        <Button
          label={actionLabel ?? t('common.retry')}
          onPress={onAction}
          variant="secondary"
          testID={testID ? `${testID}-retry` : 'state-error-retry'}
        />
      ) : null}
    </View>
  )
}

function Banner({ kind, title, body, actionLabel, onAction, style, testID }: StateCardProps) {
  const { t } = useT()
  const colors = useColors()
  const sentence = body ?? title ?? (kind === 'offline' ? t('ui.offline') : t('ui.stale'))
  return (
    <View testID={testID ?? `state-${kind}`} style={[styles.banner, { backgroundColor: colors.warnTint }, style]}>
      <View style={styles.row} accessible accessibilityLiveRegion="polite">
        {kind === 'offline' ? (
          <OfflineGlyph size={18} color={colors.warn} />
        ) : (
          <ClockGlyph size={18} color={colors.warn} />
        )}
        <Text variant="body" tone="warn" style={styles.grow}>
          {sentence}
        </Text>
      </View>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="text"
          testID={testID ? `${testID}-action` : `state-${kind}-action`}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  skeleton: { borderWidth: 1, borderRadius: radii.card, padding: spacing.lg, gap: spacing.sm },
  block: { height: 14, borderRadius: radii.paper },
  hero: { height: 44, width: '58%', marginBottom: spacing.xs },
  center: { alignItems: 'center' },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  card: { borderWidth: 1, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  grow: { flex: 1, gap: spacing.xxs },
  banner: { borderRadius: radii.control, padding: spacing.md, gap: spacing.xs },
})
