import { beforeEach, describe, expect, it } from 'vitest'
import { resetBuckets, take } from './ratelimit'

describe('token bucket', () => {
  beforeEach(() => resetBuckets())

  it('allows a burst up to capacity, then asks to wait', () => {
    const spec = { capacity: 3, refillPerSec: 1 }
    const t = 1_000_000
    expect([take('ip', spec, t), take('ip', spec, t), take('ip', spec, t)]).toEqual([0, 0, 0])
    expect(take('ip', spec, t)).toBeGreaterThan(0)
  })

  it('refills over time and keeps keys apart', () => {
    const spec = { capacity: 1, refillPerSec: 0.5 }
    const t = 2_000_000
    expect(take('a', spec, t)).toBe(0)
    expect(take('a', spec, t)).toBe(2)
    expect(take('b', spec, t)).toBe(0)
    expect(take('a', spec, t + 2_000)).toBe(0)
  })
})
