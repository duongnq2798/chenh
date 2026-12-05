/**
 * A VND amount, always formatted by lib/format (no screen formats money by hand; DESIGN §7).
 * - Ledger variants (default `ledgerLarge`): IBM Plex Mono, full amount with ₫ (the slip, rows, slots).
 * - Product variants, all Spectral SemiBold (it has ₫), lining proportional figures so commas sit tight:
 *   `figure` / `title`: one run, "11.9M ₫" / "11,9 triệu ₫".
 *   `monument` / `boardPrice`: the digits big ("+32.9", "119.1") and the tail ("M ₫ per lượng") beside them
 *   in `title`, so one card speaks in one voice.
 * Money is ink: never coloured red or green (DESIGN §5.2); on the lacquer board pass tone `goldOnLacquer`
 * (digits) and `tailTone` `onLacquer`. Screen readers get words.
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
  variant?: Extract<TypeStep, 'ledgerLarge' | 'ledger' | 'ledgerSmall' | 'figure' | 'title' | 'monument' | 'boardPrice'>
  tone?: TextTone
  /** Colour of the unit tail on `monument` / `boardPrice` (default: `tone`). */
  tailTone?: TextTone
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
  tailTone,
  style,
  testID,
}: MoneyProps) {
  const { t, lang } = useT()
  const unitText = unit ? t(unit === 'luong' ? 'money.perLuong' : 'money.perChi') : ''
  const label = moneyA11yLabel(amount, lang, t, { signed, unit })
  const big = variant === 'monument' || variant === 'boardPrice'
  const product = big || variant === 'title' || variant === 'figure'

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

  const compact = formatVndCompact(amount, lang, { signed })
  if (!big) {
    const text = [compact, '₫', unitText].filter(Boolean).join(NBSP)
    return (
      <View testID={testID} accessible accessibilityLabel={label} style={[styles.row, style]}>
        <Text variant={variant} tone={tone}>
          {text}
        </Text>
      </View>
    )
  }

  const [digits, words] = splitNumber(compact)
  const tail = [words, '₫', unitText].filter(Boolean).join(NBSP)
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={[styles.row, styles.wrap, style]}>
      <Text variant={variant} tone={tone}>
        {digits}
      </Text>
      <Text variant="title" tone={tailTone ?? tone}>
        {tail}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', columnGap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
})
