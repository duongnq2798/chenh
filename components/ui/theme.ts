/**
 * The active theme. Light by default (DESIGN §5); Settings can pick dark or follow the phone.
 * Tokens come from constants/theme.ts only.
 */
import { useColorScheme } from 'react-native'
import {
  colors,
  elevation,
  layout,
  motion,
  radii,
  spacing,
  typography,
  type ColorTokens,
  type ThemeName,
} from '@/constants/theme'
import { usePrefs, type ThemeSetting } from '@/utils/prefs'

export function resolveThemeName(setting: ThemeSetting, system: string | null | undefined): ThemeName {
  if (setting === 'system') return system === 'dark' ? 'dark' : 'light'
  return setting
}

export function useThemeName(): ThemeName {
  const { theme } = usePrefs()
  const system = useColorScheme()
  return resolveThemeName(theme, system)
}

export interface ActiveTheme {
  name: ThemeName
  colors: ColorTokens
  spacing: typeof spacing
  radii: typeof radii
  elevation: typeof elevation
  typography: typeof typography
  motion: typeof motion
  layout: typeof layout
}

export function useTheme(): ActiveTheme {
  const name = useThemeName()
  return { name, colors: colors[name], spacing, radii, elevation, typography, motion, layout }
}

export function useColors(): ColorTokens {
  return colors[useThemeName()]
}
