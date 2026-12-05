/**
 * The account in the header (DESIGN §9.1), as one compact 36 dp outline Chip (48 dp to touch) beside the wordmark.
 * - Signed out: wallet icon + "Connect", spoken "Connect with Seeker" (scanning works without a wallet). While the
 *   sign-in runs it says where it is ("Approve in your wallet", "Checking your sign-in") with a spinner.
 * - Signed in: the .skr name the server resolved, else the short address "Gsbw…ZoP1" (PLAN-TOP1 M2; the one place an
 *   address is shortened: the spoken label carries it in full and Settings → Wallet shows it grouped in full).
 *   The Verified glyph (circled tick) only when the server found a Seeker Genesis Token, else the wallet icon; the
 *   spoken label also says the honest Seeker line in words. Tap opens Settings.
 */
import { useRouter } from 'expo-router'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { CheckGlyph, Chip, useColors, WalletIcon } from '@/components/ui'
import { useT } from '@/lib/i18n'
import { shortAddress } from '@/utils/group'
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
          : t('session.connectShort')
    return (
      <Chip
        label={label}
        accessibilityLabel={busy ? label : t('sign.connect')}
        icon={
          busy ? (
            <ActivityIndicator size="small" color={colors.ink} />
          ) : (
            <WalletIcon size={18} color={colors.ink} strokeWidth={1.75} />
          )
        }
        onPress={busy ? undefined : () => void signIn()}
        testID="account-connect"
        style={styles.chip}
      />
    )
  }

  const seekerText = t(seekerLineKey(seeker))
  return (
    <Chip
      label={session.skr ?? shortAddress(session.address)}
      voice="ledger"
      accessibilityLabel={t('session.chipLabel', { name: session.skr ?? session.address, seeker: seekerText })}
      accessibilityHint={t('session.chipHint')}
      icon={
        seeker === 'verified' ? (
          <View testID="account-chip-verified">
            <CheckGlyph size={18} color={colors.ink} />
          </View>
        ) : (
          <WalletIcon size={18} color={colors.ink} strokeWidth={1.75} />
        )
      }
      onPress={() => router.push('/settings')}
      testID="account-chip"
      style={styles.chip}
    />
  )
}

const styles = StyleSheet.create({
  chip: { maxWidth: 220 },
})
