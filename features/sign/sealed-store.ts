/**
 * Receipts of boards this phone sealed, newest first, kept on this phone (AsyncStorage 'chenh.sealed', 50 max)
 * so the Sealed screen opens again from Boards (own reports): `/sealed?sig=<signature>`.
 * Only results that reached `sealed` (a confirmed devnet signature) are ever stored.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useSyncExternalStore } from 'react'
import { validateReport } from '@/shared/gold'
import type { SealedResult } from './sign-machine'

export const SEALED_STORAGE_KEY = 'chenh.sealed'
export const SEALED_MAX = 50

let receipts: SealedResult[] = []
let loaded = false
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function isReceipt(v: unknown): v is SealedResult {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return (
    typeof r.signature === 'string' &&
    typeof r.explorer === 'string' &&
    (r.path === 'A' || r.path === 'B') &&
    typeof r.confirmedAt === 'number' &&
    validateReport(r.report, { requireReporter: true }).length === 0
  )
}

export function parseReceipts(raw: string | null | undefined): SealedResult[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw) as unknown
    return Array.isArray(list) ? list.filter(isReceipt).slice(0, SEALED_MAX) : []
  } catch {
    return []
  }
}

/** Newest first, one per signature. */
export function addReceipt(list: SealedResult[], next: SealedResult): SealedResult[] {
  return [next, ...list.filter((r) => r.signature !== next.signature)].slice(0, SEALED_MAX)
}

export async function initSealed(): Promise<void> {
  try {
    const stored = parseReceipts(await AsyncStorage.getItem(SEALED_STORAGE_KEY))
    // Keep anything sealed in this run before storage answered.
    const fresh = stored.filter((s) => !receipts.some((r) => r.signature === s.signature))
    receipts = [...receipts, ...fresh].slice(0, SEALED_MAX)
  } catch {
    // Memory only.
  }
  loaded = true
  emit()
}

export async function saveSealed(result: SealedResult): Promise<void> {
  receipts = addReceipt(receipts, result)
  emit()
  try {
    await AsyncStorage.setItem(SEALED_STORAGE_KEY, JSON.stringify(receipts))
  } catch {
    // Still in memory for this run.
  }
}

const getReceipts = () => receipts

export function getSealed(signature?: string): SealedResult | null {
  if (!signature) return receipts[0] ?? null
  return receipts.find((r) => r.signature === signature) ?? null
}

/** All receipts sealed on this phone, newest first. */
export function useSealedReceipts(): SealedResult[] {
  const list = useSyncExternalStore(subscribe, getReceipts, getReceipts)
  useEffect(() => {
    if (!loaded) void initSealed()
  }, [])
  return list
}

/** One receipt by signature, or the latest when none is given. */
export function useSealed(signature?: string): SealedResult | null {
  const list = useSealedReceipts()
  if (!signature) return list[0] ?? null
  return list.find((r) => r.signature === signature) ?? null
}

export function isSealedLoaded(): boolean {
  return loaded
}
