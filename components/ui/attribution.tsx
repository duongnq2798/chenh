/**
 * The two attribution lines, exact and never shortened or translated (DESIGN §8, docs/CONTRACT.md):
 * - coingecko: "Data provided by CoinGecko" -> https://www.coingecko.com/en/api, under every world-price block
 * - geckoterminal: "On-chain data provided by GeckoTerminal" -> https://www.geckoterminal.com, under on-chain token lines
 * `small`, `link` colour, opened in an in-app browser tab. The text comes from lib/i18n (same English in VI).
 */
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { COINGECKO_ATTRIBUTION_URL, GECKOTERMINAL_ATTRIBUTION_URL } from '@/lib/config'
import { useT } from '@/lib/i18n'
import { openLink } from '@/utils/open-link'
import { Text } from './text'

export type AttributionSource = 'coingecko' | 'geckoterminal'

export const ATTRIBUTION = {
  coingecko: { key: 'attr.coingecko', url: COINGECKO_ATTRIBUTION_URL },
  geckoterminal: { key: 'attr.geckoterminal', url: GECKOTERMINAL_ATTRIBUTION_URL },
} as const

export interface AttributionProps {
  source: AttributionSource
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Attribution({ source, style, testID }: AttributionProps) {
  const { t } = useT()
  const { key, url } = ATTRIBUTION[source]
  const label = t(key)
  return (
    <Pressable
      testID={testID ?? `attribution-${source}`}
      onPress={() => void openLink(url)}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={t('ui.opensBrowser')}
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => [styles.link, { opacity: pressed ? 0.7 : 1 }, style]}
    >
      <Text variant="small" tone="link" style={styles.underline}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  link: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline' },
})
