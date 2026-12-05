import { describe, expect, it } from 'vitest'
import { ageCopy, ageMs, EXPIRE_AFTER_MS, freshness, isShowable, STALE_AFTER_MS } from './freshness'
import { hasSampleBoards } from './sample-boards'
import { chartPlacement, INLINE_CHART_MIN_HEIGHT } from './placement'
import { dailyCloses, layoutPoints, linePath, placeBetween, segments, shortDay, summarize } from './spark'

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

describe('31-day line axis', () => {
  it('spells the window ends short, day first', () => {
    expect(shortDay('2026-11-05', 'en')).toBe('5 Nov')
    expect(shortDay('2026-12-05', 'vi')).toBe('5/12')
    expect(shortDay('not a day', 'en')).toBe('not a day')
    expect(shortDay('2026-13-05', 'vi')).toBe('2026-13-05')
  })
  it('puts the Low label under its point, between the dates, or nowhere on that row', () => {
    // Row 300 wide, dates 40 and 44 wide, label 90 wide.
    expect(placeBetween(150, 90, 300, 40, 44)).toBe(105)
    expect(placeBetween(10, 90, 300, 40, 44)).toBe(48)
    expect(placeBetween(299, 90, 300, 40, 44)).toBe(300 - 44 - 8 - 90)
    expect(placeBetween(150, 250, 300, 40, 44)).toBeNull()
    expect(placeBetween(150, 0, 300, 40, 44)).toBeNull()
  })
  it('draws the line as one SVG path at real dp', () => {
    expect(
      linePath([
        { x: 5, y: 51.04 },
        { x: 10.26, y: 5 },
      ]),
    ).toBe('M5 51 L10.3 5')
    expect(linePath([])).toBe('')
  })
  it('keeps Scan a board in view: the line leaves the board on short or large-text screens', () => {
    expect(chartPlacement(914, 1)).toBe('inline')
    expect(chartPlacement(INLINE_CHART_MIN_HEIGHT, 1)).toBe('inline')
    expect(chartPlacement(640, 1)).toBe('separate')
    // 360 x 800 dp phones: the board with the line, the US dollar line and the basis line would push the plate down.
    expect(chartPlacement(800, 1)).toBe('separate')
    expect(chartPlacement(859, 1)).toBe('separate')
    expect(chartPlacement(914, 1.3)).toBe('separate')
    expect(chartPlacement(914, 0.85)).toBe('inline')
    expect(chartPlacement(914, Number.NaN)).toBe('inline')
  })
})

describe('sample boards', () => {
  it('ships empty, so Today hides "Try a sample board"', () => {
    expect(hasSampleBoards()).toBe(false)
  })
})
