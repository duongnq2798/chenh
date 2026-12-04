/**
 * The account block for Settings → Wallet (DESIGN §9.9) and anywhere a screen needs sign-in in place:
 * the full address, the .skr name, the honest Seeker line and Disconnect; or Connect with Seeker,
 * with the last sign-in error (what happened, the code, Try again).
 */
import { StyleSheet, View } from 'react-native'
import { AddressText, Button, Card, StateCard, Text } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { SeekerLine } from './seeker-line'
import { useSession } from './use-session'

export function SessionCard({ reason }: { reason?: string }) {
  const { t } = useT()
  const { session, seeker, status, busy, error, signIn, signOut } = useSession()

  const errorCard = error ? (
    <StateCard
      kind="error"
      title={t(error.key)}
      code={error.code}
      onAction={() => void signIn()}
      testID="session-error"
    />
  ) : null

  if (!session) {
    const label =
      status === 'wallet'
        ? t('sign.approve')
        : status === 'verify' || status === 'nonce'
          ? t('session.verifying')
          : t('sign.connect')
    return (
      <Card testID="session-card">
        <Text variant="body" tone="inkMuted">
          {reason ?? t('session.connectWhy')}
        </Text>
        {errorCard}
        <Button label={label} loading={busy} onPress={() => void signIn()} testID="session-connect" />
      </Card>
    )
  }

  return (
    <Card testID="session-card">
      <View style={styles.block}>
        <Text variant="caption" tone="inkMuted">
          {t('session.address')}
        </Text>
        <AddressText value={session.address} label={t('session.address')} testID="session-address" />
      </View>
      {session.skr ? (
        <View style={styles.block}>
          <Text variant="caption" tone="inkMuted">
            {t('session.skr')}
          </Text>
          <Text variant="ledger" testID="session-skr">
            {session.skr}
          </Text>
        </View>
      ) : null}
      <SeekerLine state={seeker} />
      <Text variant="small" tone="inkMuted">
        {t('session.network')}
      </Text>
      <Button
        label={t('session.disconnect')}
        variant="secondary"
        onPress={() => void signOut()}
        testID="session-disconnect"
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  block: { gap: spacing.xxs },
})
