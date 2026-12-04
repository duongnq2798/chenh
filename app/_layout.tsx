/**
 * Root: providers, start-up reads (language, prefs, session, receipts) under the splash screen, the theme,
 * and the stack: (tabs) Today / Boards / My gold / Settings, then scan, confirm, result and sealed on top.
 * Fonts are embedded at build time by the expo-font config plugin (app.json), so there is no runtime font load
 * and no flash; the family names equal the file names (constants/theme.ts fontFamily).
 */
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { useTheme } from '@/components/ui'
import { fontFamily } from '@/constants/theme'
import { initI18n, useT } from '@/lib/i18n'
import { initSession } from '@/features/session/session-store'
import { initSealed } from '@/features/sign/sealed-store'
import { useReducedMotion } from '@/utils/a11y'
import { initPrefs } from '@/utils/prefs'

SplashScreen.preventAutoHideAsync().catch(() => {
  // Already hidden (fast refresh) or not available: nothing to hold.
})

/** Reads everything the first screen needs; never blocks on a failure (each init falls back to defaults). */
async function startUp() {
  await Promise.allSettled([initI18n(), initPrefs(), initSession(), initSealed()])
}

export default function RootLayout() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    startUp().finally(() => {
      if (!alive) return
      setReady(true)
      SplashScreen.hideAsync().catch(() => {})
    })
    return () => {
      alive = false
    }
  }, [])

  if (!ready) return null

  return (
    <AppProviders>
      <RootStack />
    </AppProviders>
  )
}

function RootStack() {
  const { t } = useT()
  const { name, colors } = useTheme()
  const reduced = useReducedMotion()

  const navTheme = useMemo(() => {
    const base = name === 'dark' ? DarkTheme : DefaultTheme
    return {
      ...base,
      dark: name === 'dark',
      colors: {
        ...base.colors,
        primary: colors.ink,
        background: colors.bg,
        card: colors.surface,
        text: colors.ink,
        border: colors.line,
        notification: colors.seal,
      },
      fonts: {
        regular: { fontFamily: fontFamily.ui, fontWeight: 'normal' as const },
        medium: { fontFamily: fontFamily.uiMedium, fontWeight: 'normal' as const },
        bold: { fontFamily: fontFamily.uiSemiBold, fontWeight: 'normal' as const },
        heavy: { fontFamily: fontFamily.uiSemiBold, fontWeight: 'normal' as const },
      },
    }
  }, [name, colors])

  return (
    <ThemeProvider value={navTheme}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.ink,
          headerTitleStyle: { fontFamily: fontFamily.product, fontSize: 24, color: colors.ink },
          contentStyle: { backgroundColor: colors.bg },
          // Each screen shows its own `display` title (DESIGN §9); the bar keeps only the back button.
          headerTitle: '',
          // Under reduced motion, screens crossfade instead of sliding (DESIGN §3.5).
          animation: reduced ? 'fade' : 'default',
          animationDuration: reduced ? 120 : undefined,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="scan" options={{ title: t('scan.title') }} />
        <Stack.Screen name="confirm" options={{ title: t('confirm.title') }} />
        <Stack.Screen name="result" options={{ title: t('result.title') }} />
        <Stack.Screen name="sealed" options={{ title: t('sealed.screenTitle') }} />
      </Stack>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  )
}
