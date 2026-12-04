/**
 * Text in one of the four voices (DESIGN §4): product (Barlow Condensed), interface (Be Vietnam Pro),
 * human (Be Vietnam Pro Italic), ledger (IBM Plex Mono). `variant` picks the step from constants/theme.ts.
 * String children are NFC-normalised (Vietnamese keyboards can emit NFD).
 */
import { Children, type ComponentRef, type ReactNode, type Ref } from 'react'
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native'
import { typography, type ColorTokens, type TypeStep } from '@/constants/theme'
import { useColors } from './theme'

export type TextTone = Extract<
  keyof ColorTokens,
  'ink' | 'inkMuted' | 'onInk' | 'seal' | 'onSeal' | 'gold' | 'ok' | 'warn' | 'danger' | 'link' | 'onChip'
>

export interface TextProps extends RNTextProps {
  variant?: TypeStep
  tone?: TextTone
  align?: TextStyle['textAlign']
  children?: ReactNode
  /** React 19 passes `ref` as a prop; it reaches the native Text (focus on arrival, measuring). */
  ref?: Ref<ComponentRef<typeof RNText>>
}

export function nfc(value: string): string {
  try {
    return typeof value.normalize === 'function' ? value.normalize('NFC') : value
  } catch {
    return value
  }
}

function normalizeChildren(children: ReactNode): ReactNode {
  if (typeof children === 'string') return nfc(children)
  if (Array.isArray(children)) return Children.map(children, (c) => (typeof c === 'string' ? nfc(c) : c))
  return children
}

/** The style object for a type step (fontFamily, size, line height, tabular figures). */
export function typeStyle(variant: TypeStep): TextStyle {
  const t = typography[variant] as (typeof typography)[TypeStep] & { tabular?: boolean }
  return {
    fontFamily: t.fontFamily,
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
    ...(t.tabular ? { fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] } : {}),
  }
}

export function Text({ variant = 'body', tone = 'ink', align, style, children, ...rest }: TextProps) {
  const colors = useColors()
  const t = typography[variant] as (typeof typography)[TypeStep] & { maxFontSizeMultiplier?: number }
  // Screen titles and section headings are headers for TalkBack; `title` also sets numbers, so it is not.
  const headerRole = variant === 'display' || variant === 'heading'
  return (
    <RNText
      accessibilityRole={headerRole && rest.accessibilityRole === undefined ? 'header' : rest.accessibilityRole}
      maxFontSizeMultiplier={t.maxFontSizeMultiplier}
      {...rest}
      style={[typeStyle(variant), { color: colors[tone] }, align ? { textAlign: align } : null, style]}
    >
      {normalizeChildren(children)}
    </RNText>
  )
}
