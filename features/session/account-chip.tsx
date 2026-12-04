/**
 * The account in the header (DESIGN §9.1): signed in -> the .skr name or the full address (grouped, two lines),
 * with the Verified Seeker mark only when the server found an SGT; tap opens Settings.
 * Signed out -> "Connect with Seeker" (secondary: scanning works without a wallet).
 */
import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { Button, CheckGlyph, Text, useColors } from '@/components/ui'
import { radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { groupedLines } from '@/utils/group'
import { seekerLineKey } from './seeker-line'
import { useSession } from './use-session'

export function AccountChip() {
  const { t } = useT()
  const colors = useColors()
  const router = useRouter()
  const { session, seeker, status, busy, signIn } = useSession()

  if (!session) {
    const label =
      status === 'wallet'
        ? t('sign.approve')
        : status === 'verify' || status === 'nonce'
          ? t('session.verifying')
          : t('sign.connect')
    return (
      <Button
        label={label}
        variant="secondary"
        block={false}
        loading={busy}
        onPress={() => void signIn()}
        testID="account-connect"
        style={styles.connect}
      />
    )
  }

  const name = session.skr ?? groupedLines(session.address, 6).join('\n')
  const seekerText = t(seekerLineKey(seeker))
  return (
    <Pressable
      testID="account-chip"
      onPress={() => router.push('/settings')}
      accessibilityRole="button"
      accessibilityLabel={t('session.chipLabel', { name: session.skr ?? session.address, seeker: seekerText })}
      accessibilityHint={t('session.chipHint')}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: colors.lineStrong, backgroundColor: colors.surface, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      {seeker === 'verified' ? <CheckGlyph size={14} /> : null}
      <View>
        <Text variant={session.skr ? 'caption' : 'ledgerSmall'} maxFontSizeMultiplier={1.2}>
          {name}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  connect: { marginRight: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 48,
    maxWidth: 264,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    marginRight: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.control,
  },
})
