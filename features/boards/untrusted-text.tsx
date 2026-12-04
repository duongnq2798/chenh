/**
 * Other people's words (shop names in the feed), DESIGN §8: control and bidi characters stripped, NFC,
 * at most 40 characters, plain text only, in the ledger voice so it never reads as Chênh speaking.
 */
import { Text } from '@/components/ui'
import { cleanUntrusted } from './feed-model'

export function UntrustedText({
  value,
  variant = 'ledger',
  testID,
}: {
  value: unknown
  variant?: 'ledger' | 'ledgerSmall'
  testID?: string
}) {
  const clean = cleanUntrusted(value)
  if (!clean) return null
  return (
    <Text variant={variant} testID={testID} numberOfLines={2}>
      {clean}
    </Text>
  )
}
