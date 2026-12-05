import { describe, expect, it } from 'vitest'
import { barFraction, gapSegment, sharedScaleMax } from './bar-scale'

describe('sharedScaleMax', () => {
  it('is the largest real value, so every bar shares one scale from zero', () => {
    expect(sharedScaleMax([119_100_000, 150_000_000, 152_000_000])).toBe(152_000_000)
  })

  it('ignores missing, negative and non-finite values', () => {
    expect(sharedScaleMax([Number.NaN, -5, Infinity, 10, undefined, null])).toBe(10)
  })

  it('is 0 when there is nothing to draw', () => {
    expect(sharedScaleMax([])).toBe(0)
    expect(sharedScaleMax([0, -1, Number.NaN])).toBe(0)
  })
})

describe('barFraction', () => {
  it('measures from zero (no cropped baseline)', () => {
    expect(barFraction(119_100_000, 152_000_000)).toBeCloseTo(0.78355, 4)
    expect(barFraction(150_000_000, 152_000_000)).toBeCloseTo(0.98684, 4)
    expect(barFraction(152_000_000, 152_000_000)).toBe(1)
  })

  it('clamps to 0..1 and draws nothing for values it cannot place', () => {
    expect(barFraction(200, 100)).toBe(1)
    expect(barFraction(-3, 100)).toBe(0)
    expect(barFraction(Number.NaN, 100)).toBe(0)
    expect(barFraction(5, 0)).toBe(0)
    expect(barFraction(5, Number.NaN)).toBe(0)
  })
})

describe('gapSegment', () => {
  it('spans from world gold to the board price when the board is above', () => {
    const seg = gapSegment(119_100_000, 152_000_000, 152_000_000)
    expect(seg.direction).toBe('above')
    expect(seg.start).toBeCloseTo(0.78355, 4)
    expect(seg.width).toBeCloseTo(0.21645, 4)
  })

  it('spans the other way when the board is below world gold', () => {
    const seg = gapSegment(120, 100, 120)
    expect(seg.direction).toBe('below')
    expect(seg.start).toBeCloseTo(100 / 120, 6)
    expect(seg.width).toBeCloseTo(20 / 120, 6)
  })

  it('is empty when equal or when a value is missing', () => {
    expect(gapSegment(100, 100, 100)).toEqual({ start: 1, width: 0, direction: 'none' })
    expect(gapSegment(Number.NaN, 100, 100)).toEqual({ start: 0, width: 0, direction: 'none' })
    expect(gapSegment(100, 50, 0)).toEqual({ start: 0, width: 0, direction: 'none' })
  })
})
