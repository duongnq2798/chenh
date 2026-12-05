/**
 * Small app preferences kept on this phone (AsyncStorage), read with `usePrefs()`.
 * Settings writes them with `setPref`; the theme, the haptics helper and the sign control read them; Boards reads and
 * writes the reporters hidden on this phone (`hideReporter`, `showHiddenReporters`).
 * Defaults follow docs/DESIGN.md: light theme, vibration on, hold-to-sign (single tap off), nobody hidden.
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
  /** Boards → "Hide this reporter": reporter addresses whose boards this phone does not show. Never leaves the phone. */
  hiddenReporters: readonly string[]
}

export const DEFAULT_PREFS: Prefs = { theme: 'light', haptics: true, singleTapSign: false, hiddenReporters: [] }
export const PREFS_STORAGE_KEY = 'chenh.prefs'
/** Enough for any real use; keeps the stored prefs small. */
export const HIDDEN_REPORTERS_MAX = 500

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/** Solana addresses only, each once, in the order given, at most HIDDEN_REPORTERS_MAX. */
function parseHidden(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  for (const a of v) {
    if (typeof a !== 'string' || !BASE58_ADDRESS.test(a) || out.includes(a)) continue
    out.push(a)
    if (out.length >= HIDDEN_REPORTERS_MAX) break
  }
  return out
}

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
    hiddenReporters: parseHidden(v.hiddenReporters),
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

/** Stops showing this reporter's boards on this phone. Ignores anything that is not a Solana address. */
export async function hideReporter(address: string): Promise<void> {
  if (!BASE58_ADDRESS.test(address) || current.hiddenReporters.includes(address)) return
  // At the cap the oldest entry makes room for the newest.
  await setPref('hiddenReporters', parseHidden([...current.hiddenReporters, address].slice(-HIDDEN_REPORTERS_MAX)))
}

/** Shows every hidden reporter's boards again. */
export async function showHiddenReporters(): Promise<void> {
  await setPref('hiddenReporters', [])
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, getPrefs)
}
