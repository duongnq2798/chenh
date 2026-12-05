/**
 * An address, signature or hash in full, never shortened (DESIGN §8, §12): ledger voice, groups of 4 joined by
 * U+00A0 (utils/group) on a fixed grid (6 groups per line), in IBM Plex Mono so the groups line up.
 * One accessibility label with the plain value.
 * Long-press copies the whole value and shows "Copied".
 */
import Clipboard from '@react-native-clipboard/clipboard'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { groupedLines } from '@/utils/group'
import { Text, type TextTone } from './text'

export interface AddressTextProps {
  value: string
  /** `ledger` (receipts) or `ledgerSmall` (Boards rows). */
  variant?: 'ledger' | 'ledgerSmall'
  /** Groups per line; 6 for addresses and signatures. */
  perLine?: number
  /** What this value is, read before it ("Signature", "Your address"). */
  label?: string
  copyable?: boolean
  /** Ink by default; `inkMuted` for a secondary line. */
  tone?: TextTone
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function AddressText({
  value,
  variant = 'ledger',
  perLine = 6,
  label,
  copyable = true,
  tone = 'ink',
  style,
  testID,
}: AddressTextProps) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const lines = groupedLines(value, perLine)
  const a11yLabel = label ? `${label}: ${value}` : value

  function copy() {
    try {
      Clipboard.setString(value)
    } catch {
      return
    }
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <View style={style}>
      <Pressable
        testID={testID}
        onLongPress={copyable ? copy : undefined}
        accessible
        accessibilityLabel={a11yLabel}
        accessibilityHint={copyable ? t('ui.copyHint') : undefined}
        accessibilityActions={copyable ? [{ name: 'longpress', label: t('ui.copy') }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') copy()
        }}
        style={styles.press}
      >
        {lines.map((line, i) => (
          <Text key={i} variant={variant} tone={tone} selectable={false}>
            {line}
          </Text>
        ))}
      </Pressable>
      {copied ? (
        <Text
          variant="caption"
          tone="ok"
          accessibilityLiveRegion="polite"
          testID={testID ? `${testID}-copied` : undefined}
        >
          {t('ui.copied')}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  press: { gap: spacing.none, minHeight: 24 },
})
