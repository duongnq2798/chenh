import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { errorCopy, isSessionError } from './error-copy'
import { groupedLines, groupsOf } from './group'
import { DEFAULT_PREFS, parsePrefs } from './prefs'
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
  it('defaults: light, vibration on, hold to sign', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS)
    expect(DEFAULT_PREFS).toEqual({ theme: 'light', haptics: true, singleTapSign: false })
  })

  it('keeps known values and drops the rest', () => {
    expect(parsePrefs('{"theme":"dark","haptics":false,"singleTapSign":true,"x":1}')).toEqual({
      theme: 'dark',
      haptics: false,
      singleTapSign: true,
    })
    expect(parsePrefs('{"theme":"blue","haptics":"no"}')).toEqual(DEFAULT_PREFS)
    expect(parsePrefs('nope')).toEqual(DEFAULT_PREFS)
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
