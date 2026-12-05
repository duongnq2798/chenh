import { describe, expect, it } from 'vitest'
import { arcAngles, hashSeed, seededGrain, zigzagPath } from './shapes'

describe('arcAngles', () => {
  it('spreads letters evenly and symmetrically about the top', () => {
    expect(arcAngles(5, 80)).toEqual([-40, -20, 0, 20, 40])
  })

  it('puts a single letter at the centre and handles none', () => {
    expect(arcAngles(1, 80)).toEqual([0])
    expect(arcAngles(0, 80)).toEqual([])
  })
})

describe('hashSeed', () => {
  it('is stable for the same text and differs for different text', () => {
    expect(hashSeed('01:05')).toBe(hashSeed('01:05'))
    expect(hashSeed('01:05')).not.toBe(hashSeed('01:06'))
  })
})

describe('seededGrain', () => {
  it('is the same for the same seed, so a report always renders the same stamp', () => {
    expect(seededGrain(42, 20, 50)).toEqual(seededGrain(42, 20, 50))
    expect(seededGrain(42, 20, 50)).not.toEqual(seededGrain(43, 20, 50))
  })

  it('keeps every dot inside the disc', () => {
    for (const d of seededGrain(7, 200, 60)) {
      expect(Math.hypot(d.x, d.y) + d.r).toBeLessThanOrEqual(60)
      expect(d.r).toBeGreaterThan(0)
      expect(d.opacity).toBeGreaterThan(0)
      expect(d.opacity).toBeLessThanOrEqual(1)
    }
  })
})

describe('zigzagPath', () => {
  it('draws whole teeth across the width and closes back along the straight side', () => {
    const d = zigzagPath(100, 10, 4, 'top')
    expect(d.startsWith('M0 4')).toBe(true)
    // 10 teeth -> 10 peaks at y = 0
    expect(d.match(/ 0(?= L| Z|$)/g)?.length).toBe(10)
    expect(d).toContain('L100 4')
    expect(d.endsWith('Z')).toBe(true)
  })

  it('points the teeth down on the bottom edge', () => {
    const d = zigzagPath(100, 10, 4, 'bottom')
    expect(d.startsWith('M0 0')).toBe(true)
    expect(d.match(/ 4(?= L| Z|$)/g)?.length).toBe(10)
  })

  it('returns an empty path before the width is known', () => {
    expect(zigzagPath(0, 10, 4, 'top')).toBe('')
  })
})
