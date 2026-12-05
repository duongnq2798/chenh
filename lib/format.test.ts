import { describe, expect, it } from 'vitest'
import { formatPct, formatUsd, formatVnd, formatVndCompact, formatVndDelta, groupDigits, MINUS, NBSP } from './format'

describe('formatVnd', () => {
  it('full amounts in both languages', () => {
    expect(formatVnd(135_300_000, 'vi')).toBe(`135.300.000${NBSP}₫`)
    expect(formatVnd(135_300_000, 'en')).toBe(`135,300,000${NBSP}₫`)
  })
  it('rounds and signs', () => {
    expect(formatVnd(118_190_123.6, 'en')).toBe(`118,190,124${NBSP}₫`)
    expect(formatVnd(-4_500_000, 'vi')).toBe(`${MINUS}4.500.000${NBSP}₫`)
    expect(formatVnd(-4_500_000, 'en')).toBe(`${MINUS}4,500,000${NBSP}₫`)
    expect(formatVnd(17_100_000, 'en', { signed: true })).toBe(`+17,100,000${NBSP}₫`)
    expect(formatVnd(0, 'vi', { signed: true })).toBe(`0${NBSP}₫`)
  })
  it('groups small numbers', () => {
    expect(groupDigits(999, 'vi')).toBe('999')
    expect(groupDigits(1000, 'vi')).toBe('1.000')
    expect(groupDigits(1000, 'en')).toBe('1,000')
  })
})

describe('formatVndCompact', () => {
  it('millions', () => {
    expect(formatVndCompact(135_300_000, 'vi')).toBe(`135,3${NBSP}triệu`)
    expect(formatVndCompact(135_300_000, 'en')).toBe('135.3M')
    expect(formatVndCompact(130_000_000, 'vi')).toBe(`130${NBSP}triệu`)
    expect(formatVndCompact(13_530_000, 'en')).toBe('13.5M')
  })
  it('billions, thousands and small values', () => {
    expect(formatVndCompact(1_250_000_000, 'vi')).toBe(`1,3${NBSP}tỷ`)
    expect(formatVndCompact(1_250_000_000, 'en')).toBe('1.3B')
    expect(formatVndCompact(450_000, 'vi')).toBe(`450${NBSP}nghìn`)
    expect(formatVndCompact(450_000, 'en')).toBe('450K')
    expect(formatVndCompact(950, 'en')).toBe('950')
  })
  it('rolls over to the next unit when rounding reaches 1000', () => {
    expect(formatVndCompact(999_960_000, 'en')).toBe('1B')
    expect(formatVndCompact(999_960, 'vi')).toBe(`1${NBSP}triệu`)
  })
  it('more decimals on request', () => {
    expect(formatVndCompact(118_190_000, 'en', { decimals: 2 })).toBe('118.19M')
  })
})

describe('formatVndDelta', () => {
  it('signed compact deltas', () => {
    expect(formatVndDelta(17_110_000, 'vi')).toBe(`+17,1${NBSP}triệu`)
    expect(formatVndDelta(17_110_000, 'en')).toBe('+17.1M')
    expect(formatVndDelta(-4_500_000, 'vi')).toBe(`${MINUS}4,5${NBSP}triệu`)
    expect(formatVndDelta(-4_500_000, 'en')).toBe(`${MINUS}4.5M`)
    expect(formatVndDelta(0, 'en')).toBe('0')
  })
  it('signed full deltas', () => {
    expect(formatVndDelta(-4_500_000, 'en', { compact: false })).toBe(`${MINUS}4,500,000${NBSP}₫`)
  })
})

describe('formatPct', () => {
  it('one decimal from 10% up, two below', () => {
    expect(formatPct(0.1448, 'vi')).toBe('+14,5%')
    expect(formatPct(0.1448, 'en')).toBe('+14.5%')
    expect(formatPct(0.0344, 'en')).toBe('+3.44%')
    expect(formatPct(-0.0066, 'vi')).toBe(`${MINUS}0,66%`)
    expect(formatPct(-0.0066, 'en')).toBe(`${MINUS}0.66%`)
  })
  it('explicit decimals and unsigned', () => {
    expect(formatPct(0.0333, 'en', { decimals: 1 })).toBe('+3.3%')
    expect(formatPct(0.0333, 'en', { signed: false })).toBe('3.33%')
    expect(formatPct(-0.0333, 'en', { signed: false })).toBe(`${MINUS}3.33%`)
  })
  it('zero has no sign', () => {
    expect(formatPct(0, 'en')).toBe('0.00%')
    expect(formatPct(-0.00001, 'en')).toBe('0.00%')
  })
})

describe('formatUsd', () => {
  it('whole US dollars: US$ in front in English, USD after a no-break space in Vietnamese', () => {
    expect(formatUsd(3_786.74, 'en')).toBe('US$3,787')
    expect(formatUsd(3_786.74, 'vi')).toBe(`3.787${NBSP}USD`)
    expect(formatUsd(3_749, 'en')).toBe('US$3,749')
    expect(formatUsd(999.4, 'vi')).toBe(`999${NBSP}USD`)
  })
  it('signs a negative amount with U+2212', () => {
    expect(formatUsd(-12.6, 'en')).toBe(`${MINUS}US$13`)
    expect(formatUsd(-12.6, 'vi')).toBe(`${MINUS}13${NBSP}USD`)
  })
})
