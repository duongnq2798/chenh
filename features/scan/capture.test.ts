/** SYNTHETIC FIXTURES: hand-written OCR output and EXIF values, not from any real photo or shop. */
import { describe, expect, it } from 'vitest'
import { clearCapture, getCapture, hasNumbers, observedAtFromExif, readBoard, setCapture } from './capture'
import type { MlkitResult } from './ocr'
import { parseSampleManifest, sampleBoards } from './samples'

const now = new Date('2026-12-07T10:00:00Z')

describe('observedAtFromExif', () => {
  it('uses DateTimeOriginal with its offset', () => {
    const d = observedAtFromExif({ DateTimeOriginal: '2026:12:07 16:41:05', OffsetTimeOriginal: '+07:00' }, now)
    expect(d.toISOString()).toBe('2026-12-07T09:41:05.000Z')
  })
  it('reads a negative offset', () => {
    const d = observedAtFromExif({ DateTimeOriginal: '2026:12:06 22:00:00', OffsetTimeOriginal: '-03:00' }, now)
    expect(d.toISOString()).toBe('2026-12-07T01:00:00.000Z')
  })
  it('assumes the phone zone without an offset', () => {
    const d = observedAtFromExif({ DateTimeOriginal: '2026:12:07 08:30:00' }, now)
    expect(d.getTime()).toBe(new Date(2026, 11, 7, 8, 30, 0).getTime())
  })
  it('falls back when EXIF is missing, malformed or in the future', () => {
    expect(observedAtFromExif(null, now)).toBe(now)
    expect(observedAtFromExif({ DateTimeOriginal: 'yesterday' }, now)).toBe(now)
    expect(observedAtFromExif({ DateTimeOriginal: '2026:13:07 08:30:00' }, now)).toBe(now)
    expect(observedAtFromExif({ DateTimeOriginal: '2027:01:01 00:00:00', OffsetTimeOriginal: '+00:00' }, now)).toBe(now)
  })
})

describe('readBoard', () => {
  const result: MlkitResult = {
    text: '',
    blocks: [
      { text: 'Vàng miếng SJC', boundingBox: { x: 20, y: 100, width: 300, height: 40 } },
      { text: '130.800', boundingBox: { x: 400, y: 102, width: 140, height: 40 } },
      { text: '135.300', boundingBox: { x: 700, y: 99, width: 140, height: 40 } },
    ],
  }
  it('runs OCR then the parser', async () => {
    const parse = await readBoard('file:///x.jpg', async () => result)
    expect(hasNumbers(parse)).toBe(true)
    expect(parse.slots.sjc?.s?.value).toBe(135_300_000)
  })
  it('reports no numbers on an empty result', async () => {
    const parse = await readBoard('file:///x.jpg', async () => ({ text: '', blocks: [] }))
    expect(hasNumbers(parse)).toBe(false)
    expect(hasNumbers(null)).toBe(false)
  })
  it('hands the OCR lines to the dump hook before parsing (CI staging build only)', async () => {
    const seen: string[][] = []
    const parse = await readBoard(
      'file:///x.jpg',
      async () => result,
      (lines) => seen.push(lines.map((l) => l.text)),
    )
    expect(seen).toEqual([['Vàng miếng SJC', '130.800', '135.300']])
    expect(parse.slots.sjc?.s?.value).toBe(135_300_000)
  })
  it('passes OCR failures on', async () => {
    await expect(
      readBoard('file:///x.jpg', async () => {
        throw new Error('no ml kit')
      }),
    ).rejects.toThrow('no ml kit')
  })
})

describe('capture store', () => {
  it('keeps the last capture with a new id each time', () => {
    const a = setCapture({ source: 'manual', photo: null, sample: null, observedAt: now.toISOString(), parse: null })
    const b = setCapture({ source: 'manual', photo: null, sample: null, observedAt: now.toISOString(), parse: null })
    expect(b.id).toBeGreaterThan(a.id)
    expect(getCapture()).toBe(b)
    clearCapture()
    expect(getCapture()).toBeNull()
  })
})

describe('sample manifest', () => {
  const images = { 'a.jpg': 7 }
  const entry = {
    id: 'shop-a-2026-12-01',
    file: 'a.jpg',
    shop: 'Shop A',
    date: '2026-12-01',
    takenAt: '2026-12-01T09:41:00Z',
    takenBy: 'builder',
  }
  it('ships empty', () => {
    expect(sampleBoards()).toEqual([])
  })
  it('accepts a complete entry whose photo is registered', () => {
    const res = parseSampleManifest({ boards: [entry] }, images)
    expect(res.boards).toEqual([{ ...entry, takenAt: '2026-12-01T09:41:00.000Z', image: 7 }])
    expect(res.skipped).toEqual([])
  })
  it('skips entries with a missing photo, field or duplicate id', () => {
    const res = parseSampleManifest(
      {
        boards: [
          entry,
          { ...entry },
          { ...entry, id: 'b', file: 'b.jpg' },
          { ...entry, id: 'c', takenAt: undefined },
          { ...entry, id: 'd', shop: '' },
          { ...entry, id: 'e', file: '../x.jpg' },
          'nope',
        ],
      },
      images,
    )
    expect(res.boards.map((b) => b.id)).toEqual([entry.id])
    expect(res.skipped).toEqual(['1:duplicate', '2:image-missing', '3:takenAt', '4:shop', '5:file', '6:id'])
  })
  it('rejects a manifest without a list', () => {
    expect(parseSampleManifest(null, images)).toEqual({ boards: [], skipped: ['manifest'] })
  })
})
