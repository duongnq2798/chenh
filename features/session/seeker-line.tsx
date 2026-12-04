/**
 * The honest Seeker state (DESIGN §5.2, §8, §9.5): "Verified Seeker" only when the server found a Seeker Genesis
 * Token (sgt != null); otherwise "No Seeker Genesis Token in this wallet"; or, when mainnet did not answer at
 * sign-in, that it could not be checked. Never inferred on the phone.
 */
import { StyleSheet, View } from 'react-native'
import { Badge, CheckGlyph, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { useT, type I18nKey } from '@/lib/i18n'
import type { SeekerState } from './session'

export function seekerLineKey(state: SeekerState, context: 'account' | 'sign' = 'account'): I18nKey {
  if (state === 'verified') return context === 'sign' ? 'sign.seekerVerified' : 'boards.verifiedSeeker'
  if (state === 'unchecked') return 'session.seekerUnchecked'
  return 'settings.noSgt'
}

/** The "Verified Seeker" badge; renders nothing unless verified. */
export function SeekerBadge({ verified, testID }: { verified: boolean; testID?: string }) {
  const { t } = useT()
  if (!verified) return null
  return <Badge label={t('boards.verifiedSeeker')} glyph={<CheckGlyph size={14} />} testID={testID ?? 'seeker-badge'} />
}

/** One line for an account block or the sign sheet. */
export function SeekerLine({
  state,
  context = 'account',
  testID,
}: {
  state: SeekerState
  context?: 'account' | 'sign'
  testID?: string
}) {
  const { t } = useT()
  const text = t(seekerLineKey(state, context))
  if (state === 'verified') {
    return (
      <View style={styles.row} testID={testID ?? 'seeker-line'} accessible accessibilityLabel={text}>
        <Badge label={t('boards.verifiedSeeker')} glyph={<CheckGlyph size={14} />} />
        {context === 'sign' ? (
          <Text variant="small" tone="inkMuted" style={styles.grow}>
            {t('sign.oneDeviceOneVote')}
          </Text>
        ) : null}
      </View>
    )
  }
  return (
    <Text variant="small" tone="inkMuted" testID={testID ?? 'seeker-line'}>
      {text}
    </Text>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  grow: { flexShrink: 1 },
})
