import { describe, expect, it } from 'vitest'
import { ageCopy, ageMs, EXPIRE_AFTER_MS, freshness, isShowable, STALE_AFTER_MS } from './freshness'
import { hasSampleBoards } from './sample-boards'
import { dailyCloses, layoutPoints, segments, summarize } from './spark'

const NOW = Date.parse('2026-12-07T10:00:00Z')
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString()

describe('freshness', () => {
  it('splits fresh, stale and expired at 10 min and 24 h', () => {
    expect(freshness(iso(0), NOW)).toBe('fresh')
    expect(freshness(iso(STALE_AFTER_MS - 1), NOW)).toBe('fresh')
    expect(freshness(iso(STALE_AFTER_MS), NOW)).toBe('stale')
    expect(freshness(iso(EXPIRE_AFTER_MS - 1), NOW)).toBe('stale')
    expect(freshness(iso(EXPIRE_AFTER_MS), NOW)).toBe('expired')
  })
  it('never shows a value with no readable time', () => {
    expect(freshness(undefined, NOW)).toBe('expired')
    expect(freshness('not a time', NOW)).toBe('expired')
    expect(isShowable(null, NOW)).toBe(false)
  })
  it('counts a future time as age 0', () => {
    expect(ageMs(new Date(NOW + 60_000).toISOString(), NOW)).toBe(0)
  })
  it('words the age', () => {
    expect(ageCopy(30_000)).toEqual({ key: 'age.justNow', n: 0 })
    expect(ageCopy(23 * 60_000)).toEqual({ key: 'age.minutes', n: 23 })
    expect(ageCopy(5 * 3_600_000 + 59 * 60_000)).toEqual({ key: 'age.hours', n: 5 })
    expect(ageCopy(49 * 3_600_000)).toEqual({ key: 'age.days', n: 2 })
  })
})

describe('30-day line', () => {
  const points = [
    { t: '2026-12-01T22:00:00.000Z', vndPerLuong: 120 },
    { t: '2026-12-01T23:00:00.000Z', vndPerLuong: 121 },
    { t: '2026-12-02T01:00:00.000Z', vndPerLuong: 118 },
    { t: 'bad', vndPerLuong: 999 },
    { t: '2026-12-03T05:00:00.000Z', vndPerLuong: Number.NaN },
    { t: '2026-12-03T06:00:00.000Z', vndPerLuong: 125 },
  ]
  it('keeps the last valid point of each UTC day, oldest first', () => {
    expect(dailyCloses(points).map((c) => [c.day, c.value])).toEqual([
      ['2026-12-01', 121],
      ['2026-12-02', 118],
      ['2026-12-03', 125],
    ])
  })
  it('summarizes first, last, low and high', () => {
    const s = summarize(dailyCloses(points))!
    expect([s.first.value, s.last.value, s.low.value, s.high.value]).toEqual([121, 125, 118, 125])
    expect(summarize(dailyCloses(points.slice(0, 1)))).toBeNull()
  })
  it('lays points in the box, high at the top', () => {
    const xy = layoutPoints([10, 20, 15], 104, 54, 2)
    expect(xy[0]).toEqual({ x: 2, y: 52 })
    expect(xy[1]).toEqual({ x: 52, y: 2 })
    expect(xy[2].y).toBeCloseTo(27)
    expect(layoutPoints([5, 5], 100, 40, 2).every((p) => p.y === 20)).toBe(true)
    expect(layoutPoints([1, 2], 0, 40)).toEqual([])
  })
  it('joins points with segments', () => {
    const [s] = segments([
      { x: 0, y: 0 },
      { x: 3, y: 4 },
    ])
    expect(s.length).toBe(5)
    expect(s.cx).toBe(1.5)
    expect(s.angle).toBeCloseTo(Math.atan2(4, 3))
  })
})

describe('sample boards', () => {
  it('ships empty, so Today hides "Try a sample board"', () => {
    expect(hasSampleBoards()).toBe(false)
  })
})
