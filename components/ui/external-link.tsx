/** A link out (Solana Explorer and the like): `link` colour, underlined, 48 dp to touch, opens in-app browser. */
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { useT } from '@/lib/i18n'
import { openLink } from '@/utils/open-link'
import { Text } from './text'

export interface ExternalLinkProps {
  label: string
  url: string
  variant?: 'body' | 'small'
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function ExternalLink({ label, url, variant = 'body', style, testID }: ExternalLinkProps) {
  const { t } = useT()
  return (
    <Pressable
      testID={testID}
      onPress={() => void openLink(url)}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={t('ui.opensBrowser')}
      style={({ pressed }) => [styles.link, { opacity: pressed ? 0.7 : 1 }, style]}
    >
      <Text variant={variant} tone="link" style={styles.underline}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  link: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline' },
})
