import AsyncStorage from '@react-native-async-storage/async-storage'
import { renderHook, waitFor } from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'
import { describe, expect, it, vi } from 'vitest'
import { useReducedMotion } from './a11y'
import { ApiError } from '@/lib/api'
import { errorCopy, isSessionError } from './error-copy'
import { groupedLines, groupsOf, shortAddress } from './group'
import {
  DEFAULT_PREFS,
  getPrefs,
  hideReporter,
  HIDDEN_REPORTERS_MAX,
  initPrefs,
  parsePrefs,
  PREFS_STORAGE_KEY,
  showHiddenReporters,
} from './prefs'
import { clockAt, dualTime, parseReportTime, utcOffsetLabel } from './time'

const NBSP = ' '

describe('groups of 4', () => {
  const addr = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'

  it('never shortens: every character is kept, in order', () => {
    const lines = groupedLines(addr, 6)
    expect(lines.join('').replaceAll(NBSP, '')).toBe(addr)
    expect(lines).toHaveLength(2)
    expect(lines[0].split(NBSP)).toHaveLength(6)
    expect(groupsOf(addr)).toHaveLength(11)
    expect(groupsOf(addr).at(-1)).toBe('ZoP1')
  })

  it('a signature of 88 characters fills 4 lines of 6 groups', () => {
    expect(groupedLines('5'.repeat(88), 6)).toHaveLength(4)
  })

  it('the header chip short form: first 4 and last 4 with an ellipsis, only for an address', () => {
    expect(shortAddress(addr)).toBe('Gsbw…ZoP1')
    expect(shortAddress(` ${addr} `)).toBe('Gsbw…ZoP1')
    // Not an address: returned as it is, never cut into something that looks like one.
    expect(shortAddress('lan.skr')).toBe('lan.skr')
    expect(shortAddress('')).toBe('')
  })
})

describe('time', () => {
  const d = new Date(Date.UTC(2026, 11, 7, 9, 41, 13))

  it('formats UTC and a local offset, 24-hour', () => {
    expect(clockAt(d)).toBe('09:41')
    expect(clockAt(d, 420)).toBe('16:41')
    expect(clockAt(d, 420, { seconds: true })).toBe('16:41:13')
    expect(dualTime(d, 420)).toEqual({ utc: '09:41', local: '16:41', offset: 'UTC+7', dayDiffers: false })
    expect(dualTime(new Date(Date.UTC(2026, 11, 7, 20, 0)), 420).dayDiffers).toBe(true)
  })

  it('labels offsets with the real minus sign', () => {
    expect(utcOffsetLabel(0)).toBe('UTC')
    expect(utcOffsetLabel(330)).toBe('UTC+5:30')
    expect(utcOffsetLabel(-180)).toBe('UTC−3')
  })

  it('parses only minute-precision report times', () => {
    expect(parseReportTime('2026-12-07T09:41Z')?.getTime()).toBe(Date.UTC(2026, 11, 7, 9, 41))
    expect(parseReportTime('2026-12-07T09:41:00Z')).toBeNull()
    expect(parseReportTime('2026-13-07T09:41Z')).toBeNull()
  })
})

describe('prefs', () => {
  const A = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
  const B = 'D2ehZ1xVxkE3m3ZcQ5qB8x9w7Yk4mR1hTfJ6pLsUtCrs'

  it('defaults: light, vibration on, hold to sign, nobody hidden', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS)
    expect(DEFAULT_PREFS).toEqual({ theme: 'light', haptics: true, singleTapSign: false, hiddenReporters: [] })
  })

  it('keeps known values and drops the rest', () => {
    expect(parsePrefs('{"theme":"dark","haptics":false,"singleTapSign":true,"x":1}')).toEqual({
      theme: 'dark',
      haptics: false,
      singleTapSign: true,
      hiddenReporters: [],
    })
    expect(parsePrefs('{"theme":"blue","haptics":"no"}')).toEqual(DEFAULT_PREFS)
    expect(parsePrefs('nope')).toEqual(DEFAULT_PREFS)
  })

  it('hidden reporters: only Solana addresses, once each, capped', () => {
    const raw = JSON.stringify({ hiddenReporters: [A, A, 'not an address', 7, B, `${A}x`] })
    expect(parsePrefs(raw).hiddenReporters).toEqual([A, B])
    expect(parsePrefs('{"hiddenReporters":"nope"}').hiddenReporters).toEqual([])
    // Distinct base58 strings: padded with x (not a digit), and 0 (not in base58) written as z.
    const many = Array.from(
      { length: HIDDEN_REPORTERS_MAX + 5 },
      (_, i) => `${'1'.repeat(40)}${String(i).padStart(4, 'x').replaceAll('0', 'z')}`,
    )
    expect(new Set(many).size).toBe(many.length)
    expect(parsePrefs(JSON.stringify({ hiddenReporters: many })).hiddenReporters).toHaveLength(HIDDEN_REPORTERS_MAX)
  })

  it('hides a reporter on this phone, keeps it across a restart, and shows them all again', async () => {
    await AsyncStorage.clear()
    await initPrefs()
    await hideReporter(A)
    await hideReporter(A)
    await hideReporter('not an address')
    expect(getPrefs().hiddenReporters).toEqual([A])
    expect(JSON.parse((await AsyncStorage.getItem(PREFS_STORAGE_KEY)) as string).hiddenReporters).toEqual([A])
    await initPrefs()
    expect(getPrefs().hiddenReporters).toEqual([A])
    await showHiddenReporters()
    expect(getPrefs().hiddenReporters).toEqual([])
  })
})

describe('errorCopy', () => {
  it('maps server codes to sentences, keeping the code', () => {
    expect(errorCopy(new ApiError('network', 'x'))).toEqual({ key: 'error.network', code: 'network' })
    expect(errorCopy(new ApiError('daily-limit', 'x', 429))).toEqual({ key: 'error.dailyLimit', code: 'daily-limit' })
    expect(errorCopy(new ApiError('session-expired', 'x', 401)).key).toBe('error.sessionExpired')
    expect(errorCopy(new ApiError('nonce-expired', 'x', 401)).key).toBe('session.nonceExpired')
    expect(errorCopy(new ApiError('tampered', 'x', 400))).toEqual({ key: 'error.signatureRejected', code: 'tampered' })
    expect(errorCopy(new ApiError('global-daily-limit', 'x', 429)).key).toBe('error.globalDailyLimit')
    expect(errorCopy(new ApiError('devnet-unavailable', 'x', 503)).key).toBe('error.serviceUnavailable')
    expect(errorCopy(new ApiError('something-new', 'x', 400))).toEqual({ key: 'error.unknown', code: 'something-new' })
    expect(isSessionError(new ApiError('session-bad-mac', 'x', 401))).toBe(true)
    expect(isSessionError(new ApiError('network', 'x'))).toBe(false)
  })

  it('maps wallet outcomes', () => {
    expect(errorCopy(Object.assign(new Error('x'), { code: 'no-wallet-found' })).key).toBe('wallet.noWallet')
    expect(errorCopy(Object.assign(new Error('x'), { code: 'request-declined' })).key).toBe('wallet.declined')
    expect(errorCopy(new Error('boom'))).toEqual({ key: 'wallet.error', code: 'wallet-error' })
  })
})

describe('a11y', () => {
  it('a component mounted later starts from the last value read, not false (no slide -> fade flip on open)', async () => {
    const spy = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
    const first = await renderHook(() => useReducedMotion())
    await waitFor(() => expect(first.result.current).toBe(true))
    // The next read never answers: the only source for the new component is the value kept from the first read.
    spy.mockReturnValue(new Promise<boolean>(() => {}))
    const later = await renderHook(() => useReducedMotion())
    expect(later.result.current).toBe(true)
    spy.mockRestore()
  })
})
