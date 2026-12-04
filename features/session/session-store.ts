/**
 * Where the session lives: memory plus AsyncStorage ('chenh.session'), dropped at its expiry.
 * A small external store (like lib/i18n) so any screen can read it without a provider.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useSyncExternalStore } from 'react'
import { isSessionValid, msUntilExpiry, parseStoredSession, type StoredSession } from './session'

export const SESSION_STORAGE_KEY = 'chenh.session'

let current: StoredSession | null = null
let loaded = false
let expiryTimer: ReturnType<typeof setTimeout> | null = null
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

function scheduleExpiry() {
  if (expiryTimer) clearTimeout(expiryTimer)
  expiryTimer = null
  if (!current) return
  // setTimeout caps at about 24.8 days; sessions last 24 h.
  const ms = Math.min(msUntilExpiry(current), 2_000_000_000)
  expiryTimer = setTimeout(() => {
    if (!isSessionValid(current)) void clearSession()
    else scheduleExpiry()
  }, ms)
}

export function getSession(): StoredSession | null {
  return isSessionValid(current) ? current : null
}

export function isSessionLoaded(): boolean {
  return loaded
}

/** Reads the stored session once at start-up. Safe to call more than once. */
export async function initSession(): Promise<StoredSession | null> {
  try {
    current = parseStoredSession(await AsyncStorage.getItem(SESSION_STORAGE_KEY))
  } catch {
    current = null
  }
  loaded = true
  scheduleExpiry()
  emit()
  return current
}

export async function saveSession(next: StoredSession): Promise<void> {
  current = next
  loaded = true
  scheduleExpiry()
  emit()
  try {
    await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Still signed in for this run of the app.
  }
}

export async function clearSession(): Promise<void> {
  current = null
  scheduleExpiry()
  emit()
  try {
    await AsyncStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Memory is already clear.
  }
}

/** The valid session, or null. Re-renders on sign-in, sign-out and expiry. */
export function useStoredSession(): StoredSession | null {
  const s = useSyncExternalStore(subscribe, getSession, getSession)
  useEffect(() => {
    if (!loaded) void initSession()
  }, [])
  return s
}
