/**
 * Small app preferences kept on this phone (AsyncStorage), read with `usePrefs()`.
 * Settings writes them with `setPref`; the theme, the haptics helper and the sign control read them.
 * Defaults follow docs/DESIGN.md: light theme, vibration on, hold-to-sign (single tap off).
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'

export type ThemeSetting = 'light' | 'dark' | 'system'

export interface Prefs {
  /** Light is the default (DESIGN §5); 'system' follows the phone. */
  theme: ThemeSetting
  /** Settings → Vibration (on by default). */
  haptics: boolean
  /** Settings → Sign with a single tap (off by default): the hold becomes a press. */
  singleTapSign: boolean
}

export const DEFAULT_PREFS: Prefs = { theme: 'light', haptics: true, singleTapSign: false }
export const PREFS_STORAGE_KEY = 'chenh.prefs'

/** Keeps only known keys with the right types; anything else falls back to the default. */
export function parsePrefs(raw: string | null | undefined): Prefs {
  if (!raw) return { ...DEFAULT_PREFS }
  let o: unknown
  try {
    o = JSON.parse(raw)
  } catch {
    return { ...DEFAULT_PREFS }
  }
  if (typeof o !== 'object' || o === null) return { ...DEFAULT_PREFS }
  const v = o as Record<string, unknown>
  return {
    theme: v.theme === 'light' || v.theme === 'dark' || v.theme === 'system' ? v.theme : DEFAULT_PREFS.theme,
    haptics: typeof v.haptics === 'boolean' ? v.haptics : DEFAULT_PREFS.haptics,
    singleTapSign: typeof v.singleTapSign === 'boolean' ? v.singleTapSign : DEFAULT_PREFS.singleTapSign,
  }
}

let current: Prefs = { ...DEFAULT_PREFS }
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getPrefs(): Prefs {
  return current
}

/** Reads the stored prefs once at start-up. Safe to call more than once. */
export async function initPrefs(): Promise<Prefs> {
  try {
    current = parsePrefs(await AsyncStorage.getItem(PREFS_STORAGE_KEY))
  } catch {
    current = { ...DEFAULT_PREFS }
  }
  emit()
  return current
}

export async function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): Promise<void> {
  current = { ...current, [key]: value }
  emit()
  try {
    await AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // The choice still holds for this session.
  }
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, getPrefs)
}
