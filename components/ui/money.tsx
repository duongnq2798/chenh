/**
 * A VND amount, always formatted by lib/format (no screen formats money by hand; DESIGN §7).
 * - Ledger variants (default `ledgerLarge`): IBM Plex Mono, tabular, full amount with ₫.
 * - Product variants (`title`, `monument`): the digits in Barlow Condensed (tabular) and the unit words and ₫
 *   beside them in Be Vietnam Pro, because Barlow has no ₫ glyph.
 * Money is ink: never coloured red or green (DESIGN §5.2). Screen readers get words.
 */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import type { Unit } from '@/shared/gold'
import { spacing, type TypeStep } from '@/constants/theme'
import { formatVnd, formatVndCompact, groupDigits, NBSP } from '@/lib/format'
import { useT, type Lang } from '@/lib/i18n'
import { Text, type TextTone } from './text'

export type MoneyFormat = 'full' | 'compact'

export interface MoneyProps {
  /** Integer đồng. */
  amount: number
  format?: MoneyFormat
  /** Always show a sign (+ / −); for gaps and differences. */
  signed?: boolean
  /** Adds "per lượng" / "/ lượng". */
  unit?: Unit
  variant?: Extract<TypeStep, 'ledgerLarge' | 'ledger' | 'ledgerSmall' | 'title' | 'monument'>
  tone?: TextTone
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** "+17,1 triệu" -> ["+17,1", "triệu"]; "118.2M" -> ["118.2", "M"]; "135.300.000" -> ["135.300.000", ""]. */
export function splitNumber(text: string): [string, string] {
  const m = /^([+−-]?[\d.,]+)\s*(.*)$/.exec(text.replace(/ /g, ' '))
  return m ? [m[1], m[2]] : [text, '']
}

export function moneyA11yLabel(
  amount: number,
  lang: Lang,
  t: (k: 'money.plus' | 'money.minus' | 'money.dong' | 'money.perLuongWords' | 'money.perChiWords') => string,
  opts: { signed?: boolean; unit?: Unit } = {},
): string {
  const rounded = Math.round(amount)
  const sign = rounded < 0 ? `${t('money.minus')} ` : opts.signed && rounded > 0 ? `${t('money.plus')} ` : ''
  const unit =
    opts.unit === 'luong' ? ` ${t('money.perLuongWords')}` : opts.unit === 'chi' ? ` ${t('money.perChiWords')}` : ''
  return `${sign}${groupDigits(rounded, lang)} ${t('money.dong')}${unit}`
}

export function Money({
  amount,
  format = 'full',
  signed = false,
  unit,
  variant = 'ledgerLarge',
  tone = 'ink',
  style,
  testID,
}: MoneyProps) {
  const { t, lang } = useT()
  const unitText = unit ? t(unit === 'luong' ? 'money.perLuong' : 'money.perChi') : ''
  const label = moneyA11yLabel(amount, lang, t, { signed, unit })
  const product = variant === 'title' || variant === 'monument'

  if (!product) {
    const text =
      format === 'compact'
        ? `${formatVndCompact(amount, lang, { signed })}${NBSP}₫`
        : formatVnd(amount, lang, { signed })
    return (
      <View testID={testID} accessible accessibilityLabel={label} style={[styles.row, style]}>
        <Text variant={variant} tone={tone}>
          {unitText ? `${text}${NBSP}${unitText}` : text}
        </Text>
      </View>
    )
  }

  const [digits, words] = splitNumber(formatVndCompact(amount, lang, { signed }))
  const tail = [words, '₫', unitText].filter(Boolean).join(NBSP)
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={[styles.row, styles.wrap, style]}>
      <Text variant={variant} tone={tone}>
        {digits}
      </Text>
      <Text variant={variant === 'monument' ? 'heading' : 'bodyStrong'} tone={tone}>
        {tail}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', columnGap: spacing.xs },
  wrap: { flexWrap: 'wrap' },
})
