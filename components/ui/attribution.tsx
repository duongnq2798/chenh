/**
 * The two attribution lines, exact and never shortened or translated (DESIGN §8, docs/CONTRACT.md):
 * - coingecko: "Data provided by CoinGecko" -> https://www.coingecko.com (the attribution guide's pairing for these
 *   words), under every block that shows a CoinGecko-derived number
 * - geckoterminal: "On-chain data provided by GeckoTerminal" -> https://www.geckoterminal.com, under on-chain token lines
 * One look on every screen, the same as every other link out: `small` Medium in `link` blue (ballpoint ink),
 * underlined, with an external-link icon after the words; opened in an in-app browser tab. On Today it hangs just
 * under the lacquer board, on the paper, rather than on the board (blue ink does not read on lacquer).
 * The text comes from lib/i18n (same English in VI). The words stay the first text inside the link (e2e reads them).
 */
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { fontFamily, spacing } from '@/constants/theme'
import { COINGECKO_ATTRIBUTION_URL, GECKOTERMINAL_ATTRIBUTION_URL } from '@/lib/config'
import { useT } from '@/lib/i18n'
import { openLink } from '@/utils/open-link'
import { ExternalIcon } from './icons'
import { Text } from './text'
import { useColors } from './theme'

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
  const colors = useColors()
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
      <Text variant="small" tone="link" style={[styles.medium, styles.underline]}>
        {label}
      </Text>
      <ExternalIcon size={14} color={colors.link} strokeWidth={2} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  link: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start' },
  medium: { fontFamily: fontFamily.uiMedium },
  underline: { textDecorationLine: 'underline' },
})
