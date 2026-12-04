/**
 * My gold (Tủ vàng, DESIGN §9.8): purchases the person typed, kept ONLY on this phone (AsyncStorage), never sent
 * anywhere. Valued at today's world price from /api/gold/ref with shared/gold.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import { KINDS, worldValue, type Kind, type Unit } from '@/shared/gold'

export const MY_GOLD_STORAGE_KEY = 'chenh.myGold'
export const MAX_PURCHASES = 200

export interface Purchase {
  id: string
  kind: Kind
  /** How much, in `unit` (for example 2 chỉ, 0.5 lượng). */
  weight: number
  unit: Unit
  /** What was paid in total, VND. */
  paid: number
  /** Day bought, "2026-12-07" (the person's own calendar day). */
  date: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function isValidDay(day: string, today?: string): boolean {
  if (!DAY.test(day)) return false
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return false
  if (y < 1900) return false
  return today ? day <= today : true
}

export type PurchaseField = 'kind' | 'weight' | 'unit' | 'paid' | 'date'

/** Problems with a purchase as field names; empty when valid. Weight up to 10,000 units, price up to 100 billion ₫. */
export function checkPurchase(p: Partial<Purchase>, today?: string): PurchaseField[] {
  const bad: PurchaseField[] = []
  if (!KINDS.includes(p.kind as Kind)) bad.push('kind')
  if (typeof p.weight !== 'number' || !Number.isFinite(p.weight) || p.weight <= 0 || p.weight > 10_000)
    bad.push('weight')
  if (p.unit !== 'luong' && p.unit !== 'chi') bad.push('unit')
  if (typeof p.paid !== 'number' || !Number.isInteger(p.paid) || p.paid <= 0 || p.paid > 100_000_000_000)
    bad.push('paid')
  if (typeof p.date !== 'string' || !isValidDay(p.date, today)) bad.push('date')
  return bad
}

/** Stored JSON -> purchases; malformed entries are dropped, never repaired. */
export function parsePurchases(raw: string | null | undefined): Purchase[] {
  if (!raw) return []
  let list: unknown
  try {
    list = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const out: Purchase[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const p = item as Purchase
    if (typeof p.id !== 'string' || !p.id) continue
    if (checkPurchase(p).length) continue
    out.push({ id: p.id, kind: p.kind, weight: p.weight, unit: p.unit, paid: p.paid, date: p.date })
  }
  return out.slice(0, MAX_PURCHASES)
}

/** "2,5" or "2.5" -> 2.5; null for anything that is not a positive decimal number. */
export function parseWeight(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(t)) return null
  const n = Number(t)
  return n > 0 ? n : null
}

/** Today's world value of a purchase and the difference from what was paid. */
export interface Valuation {
  value: number
  diff: number
  diffPct: number
}

export function valuePurchase(p: Purchase, vndPerOz: number): Valuation {
  const value = worldValue(vndPerOz, p.unit, p.kind) * p.weight
  const diff = value - p.paid
  return { value, diff, diffPct: diff / p.paid }
}

export function totals(list: Purchase[], vndPerOz: number): Valuation | null {
  if (list.length === 0) return null
  let value = 0
  let paid = 0
  for (const p of list) {
    value += valuePurchase(p, vndPerOz).value
    paid += p.paid
  }
  return { value, diff: value - paid, diffPct: (value - paid) / paid }
}

/** Local calendar day "2026-12-07" for a Date. */
export function localDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}

// Store

export type LoadState = 'loading' | 'ready' | 'error'

interface StoreState {
  status: LoadState
  list: Purchase[]
}

let state: StoreState = { status: 'loading', list: [] }
const listeners = new Set<() => void>()

function set(next: StoreState) {
  state = next
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const getState = () => state

export async function loadPurchases(): Promise<void> {
  set({ ...state, status: 'loading' })
  try {
    const raw = await AsyncStorage.getItem(MY_GOLD_STORAGE_KEY)
    set({ status: 'ready', list: parsePurchases(raw) })
  } catch {
    set({ status: 'error', list: [] })
  }
}

async function write(list: Purchase[]): Promise<void> {
  await AsyncStorage.setItem(MY_GOLD_STORAGE_KEY, JSON.stringify(list))
  set({ status: 'ready', list })
}

let counter = 0
function newId(): string {
  counter += 1
  return `${Date.now().toString(36)}-${counter.toString(36)}`
}

/** Adds a purchase (newest first). Throws when the phone could not store it. */
export async function addPurchase(p: Omit<Purchase, 'id'>): Promise<Purchase> {
  const item: Purchase = { ...p, id: newId() }
  await write([item, ...state.list].slice(0, MAX_PURCHASES))
  return item
}

export async function removePurchase(id: string): Promise<void> {
  await write(state.list.filter((p) => p.id !== id))
}

export function usePurchases(): StoreState {
  return useSyncExternalStore(subscribe, getState, getState)
}
