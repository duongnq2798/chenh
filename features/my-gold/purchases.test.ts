/** SYNTHETIC FIXTURES: made-up purchases and a made-up world price, for testing only. */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { beforeEach, describe, expect, it } from 'vitest'
import { OZ_PER_CHI, OZ_PER_LUONG } from '@/shared/gold'
import {
  addPurchase,
  checkPurchase,
  isValidDay,
  loadPurchases,
  MY_GOLD_STORAGE_KEY,
  parsePurchases,
  parseWeight,
  removePurchase,
  totals,
  valuePurchase,
  type Purchase,
} from './purchases'

const VND_PER_OZ = 100_000_000
const ring: Purchase = { id: 'a', kind: 'nhan9999', weight: 2, unit: 'chi', paid: 20_000_000, date: '2026-11-30' }

describe('checks', () => {
  it('accepts a complete purchase', () => {
    expect(checkPurchase(ring, '2026-12-07')).toEqual([])
  })
  it('names every bad field', () => {
    expect(
      checkPurchase({ kind: 'silver' as never, weight: 0, unit: 'kg' as never, paid: 1.5, date: '2026-02-30' }),
    ).toEqual(['kind', 'weight', 'unit', 'paid', 'date'])
    expect(checkPurchase({ ...ring, date: '2026-12-08' }, '2026-12-07')).toEqual(['date'])
  })
  it('reads days and weights', () => {
    expect(isValidDay('2024-02-29')).toBe(true)
    expect(isValidDay('2026-02-29')).toBe(false)
    expect(parseWeight('0,5')).toBe(0.5)
    expect(parseWeight('2')).toBe(2)
    expect(parseWeight('-1')).toBeNull()
    expect(parseWeight('1.2345')).toBeNull()
  })
  it('drops malformed stored entries', () => {
    const raw = JSON.stringify([ring, { ...ring, id: '' }, { ...ring, id: 'b', paid: -1 }, 'x'])
    expect(parsePurchases(raw)).toEqual([ring])
    expect(parsePurchases('not json')).toEqual([])
    expect(parsePurchases(null)).toEqual([])
  })
})

describe('valuation', () => {
  it('values a purchase with shared/gold.ts', () => {
    const v = valuePurchase(ring, VND_PER_OZ)
    expect(v.value).toBeCloseTo(VND_PER_OZ * OZ_PER_CHI * 0.9999 * 2, 6)
    expect(v.diff).toBeCloseTo(v.value - ring.paid, 6)
    expect(v.diffPct).toBeCloseTo(v.diff / ring.paid, 9)
  })
  it('sums a list and is null when empty', () => {
    const bar: Purchase = { ...ring, id: 'b', kind: 'sjc', unit: 'luong', weight: 1, paid: 120_000_000 }
    const t = totals([ring, bar], VND_PER_OZ)!
    const value = VND_PER_OZ * 0.9999 * (OZ_PER_CHI * 2 + OZ_PER_LUONG)
    expect(t.value).toBeCloseTo(value, 4)
    expect(t.diff).toBeCloseTo(value - 140_000_000, 4)
    expect(totals([], VND_PER_OZ)).toBeNull()
  })
})

describe('store', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
  })
  it('adds, persists and removes on this phone', async () => {
    await loadPurchases()
    const added = await addPurchase({ kind: 'sjc', weight: 1, unit: 'luong', paid: 120_000_000, date: '2026-12-01' })
    expect(JSON.parse((await AsyncStorage.getItem(MY_GOLD_STORAGE_KEY))!)).toHaveLength(1)
    await loadPurchases()
    await removePurchase(added.id)
    expect(JSON.parse((await AsyncStorage.getItem(MY_GOLD_STORAGE_KEY))!)).toEqual([])
  })
})
