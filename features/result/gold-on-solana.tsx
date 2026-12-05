/**
 * "Gold on Solana" (DESIGN §9.4) from GET /api/gold/solana: for each listed gold token (PAXG, XAUt0) the price,
 * how far it sits from XAU, the reported reserve and what that reserve is in lượng (computed, labelled), and what
 * the mint and freeze authorities mean in one clause. The mint address in full. GeckoTerminal attribution under the
 * token lines; CoinGecko too, since "vs XAU" uses CoinGecko's XAU rate.
 * When this block fails, only this block says so; the rest of Result stands.
 * Look (direction A): a raised card, a gold-tint token disc, the price in the ledger voice (prices in lists are
 * ledger, never Spectral with tabular figures), everything else in the interface voice. Two voices per card.
 */
import { StyleSheet, View } from 'react-native'
import { AddressText, Attribution, Card, CoinIcon, Divider, StateCard, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import type { SolanaGoldToken } from '@/lib/api'
import { formatPct } from '@/lib/format'
import { useT, type I18nKey } from '@/lib/i18n'
import { errorCopy } from '@/utils/error-copy'
import { freshness } from '@/features/today/freshness'
import { useGoldSolana } from '@/features/today/use-world'
import { authorityState, formatUsd, formatUsdCompact, ratioText, reserveInLuong } from './result-maths'

const MINT_KEY: Record<ReturnType<typeof authorityState>, I18nKey> = {
  none: 'solana.mintNone',
  set: 'solana.mintSet',
  unknown: 'solana.mintUnknown',
}
const FREEZE_KEY: Record<ReturnType<typeof authorityState>, I18nKey> = {
  none: 'solana.freezeNone',
  set: 'solana.freezeSet',
  unknown: 'solana.freezeUnknown',
}

export function GoldOnSolana({ now, testID = 'result-solana' }: { now: number; testID?: string }) {
  const { t } = useT()
  const q = useGoldSolana()

  let body
  if (q.isPending) body = <StateCard kind="loading" lines={4} testID={`${testID}-loading`} />
  else if (!q.data || freshness(q.data.source.fetchedAt, now) === 'expired') {
    const copy = q.data ? null : errorCopy(q.error)
    body = (
      <StateCard
        kind="error"
        title={t('solana.unavailable')}
        body={copy ? t(copy.key) : t('world.needsFresh')}
        code={copy?.code}
        onAction={() => void q.refetch()}
        testID={`${testID}-error`}
      />
    )
  } else if (q.data.tokens.length === 0) {
    body = (
      <Text variant="body" tone="inkMuted" testID={`${testID}-none`}>
        {t('solana.none')}
      </Text>
    )
  } else {
    const usdPerOz = (q.data as { usdPerOz?: unknown }).usdPerOz
    body = (
      <Card variant="raised" testID={testID} style={styles.card}>
        {q.data.tokens.map((token, i) => (
          <View key={token.mint} style={styles.token}>
            {i > 0 ? <Divider /> : null}
            <TokenLines
              token={token}
              usdPerOz={typeof usdPerOz === 'number' ? usdPerOz : null}
              testID={`${testID}-${token.symbol.toLowerCase()}`}
            />
          </View>
        ))}
        <Attribution source="geckoterminal" testID={`${testID}-attribution-geckoterminal`} />
        <Attribution source="coingecko" testID={`${testID}-attribution-coingecko`} />
      </Card>
    )
  }

  return (
    <View style={styles.stack}>
      <Text variant="title" accessibilityRole="header">
        {t('result.goldOnSolana')}
      </Text>
      {body}
    </View>
  )
}

function TokenLines({ token, usdPerOz, testID }: { token: SolanaGoldToken; usdPerOz: number | null; testID: string }) {
  const { t, lang } = useT()
  const colors = useColors()
  const depth = reserveInLuong(token.reserveUsd, usdPerOz)
  const vs = token.vsXauPct
  return (
    <View style={styles.lines} testID={testID}>
      <View style={styles.head}>
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.disc, { backgroundColor: colors.goldTint, borderColor: colors.gold }]}
        >
          <CoinIcon size={22} color={colors.ink} />
        </View>
        <View style={styles.names}>
          <Text variant="bodyStrong">{token.symbol}</Text>
          <Text variant="small" tone="inkMuted">
            {token.name}
          </Text>
        </View>
        {typeof token.priceUsd === 'number' ? (
          <Text variant="ledgerLarge" style={styles.price} testID={`${testID}-price`}>
            {formatUsd(token.priceUsd, lang)}
          </Text>
        ) : (
          <Text variant="small" tone="inkMuted" style={styles.price} testID={`${testID}-price`}>
            {t('solana.noPrice')}
          </Text>
        )}
      </View>
      {typeof vs === 'number' ? (
        <Text variant="body" testID={`${testID}-vs-xau`}>
          {t(vs < 0 ? 'solana.belowXau' : 'solana.aboveXau', {
            pct: formatPct(Math.abs(vs), lang, { signed: false }),
          })}
        </Text>
      ) : null}
      {typeof token.reserveUsd === 'number' ? (
        <Text variant="body" testID={`${testID}-reserve`}>
          {t('solana.reserve', { value: formatUsdCompact(token.reserveUsd, lang) })}
        </Text>
      ) : null}
      {depth !== null ? (
        <Text variant="small" tone="inkMuted" testID={`${testID}-depth`}>
          {t('solana.reserveInLuong', { n: ratioText(depth, lang) })}
        </Text>
      ) : null}
      <Text variant="small" testID={`${testID}-mint-authority`}>
        {t(MINT_KEY[authorityState(token.mintAuthority)])}
      </Text>
      <Text variant="small" testID={`${testID}-freeze-authority`}>
        {t(FREEZE_KEY[authorityState(token.freezeAuthority)])}
      </Text>
      <Text variant="caption" tone="inkMuted">
        {t('solana.mint')}
      </Text>
      <AddressText value={token.mint} variant="ledgerSmall" label={t('solana.mint')} testID={`${testID}-mint`} />
    </View>
  )
}

const DISC = 44

const styles = StyleSheet.create({
  stack: { gap: spacing.sm, marginTop: spacing.md },
  card: { gap: spacing.md },
  token: { gap: spacing.md },
  lines: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  names: { flex: 1, gap: spacing.xxs },
  price: { textAlign: 'right', flexShrink: 0 },
})
