/** SYNTHETIC FIXTURES: hand-written OCR lines, not from any real photo or shop. */
import { describe, expect, it } from 'vitest'
// The e2e side (plain Node, no TypeScript) that turns logcat back into the lines.
import { lastDump } from '@/e2e/ocr-dump.mjs'
import { OCR_DUMP_CHUNK, ocrDumpMessages } from './ocr-dump'
import type { OcrLine } from './parse-board'

const lines: OcrLine[] = [
  { text: 'Vàng Miếng SJC (Loại 10 chỉ)', box: { x: 264, y: 341, w: 299, h: 18 } },
  { text: '13.300.000', box: { x: 873, y: 341, w: 117, h: 18 } },
  { text: 'no box' },
]

/** How logcat prints a ReactNativeJS line (threadtime format). */
const logcat = (messages: string[], pid = 4242) =>
  messages.map((m, i) => `12-05 10:11:0${i}.123  ${pid}  ${pid + 18} I ReactNativeJS: ${m}`).join('\n')

describe('ocrDumpMessages', () => {
  it('writes ASCII only, so a chunk never splits a multi-byte letter and stays under the logcat limit', () => {
    const msgs = ocrDumpMessages(lines)
    for (const m of msgs) expect(m).toMatch(/^[\x20-\x7e]+$/)
    expect(msgs.join('')).toContain('V\\u00e0ng Mi\\u1ebfng SJC')
  })

  it('numbers its chunks and keeps each one at most OCR_DUMP_CHUNK characters of payload', () => {
    const many: OcrLine[] = Array.from({ length: 200 }, (_, i) => ({
      text: `Nhẫn Trơn ${i}`,
      box: { x: i, y: i * 2, w: 100, h: 20 },
    }))
    const msgs = ocrDumpMessages(many)
    expect(msgs.length).toBeGreaterThan(1)
    msgs.forEach((m, i) => {
      const head = `chenh-ocr ${i + 1}/${msgs.length} `
      expect(m.startsWith(head)).toBe(true)
      expect(m.length - head.length).toBeLessThanOrEqual(OCR_DUMP_CHUNK)
    })
  })

  it('round-trips through logcat to the same lines', () => {
    expect(lastDump(logcat(ocrDumpMessages(lines)))).toEqual(lines)
  })

  it('dumps an empty read as one chunk', () => {
    expect(ocrDumpMessages([])).toEqual(['chenh-ocr 1/1 []'])
  })
})

describe('lastDump (e2e/ocr-dump.mjs)', () => {
  it('takes the last complete dump when several boards were read', () => {
    const first: OcrLine[] = [{ text: 'first board' }]
    const text = logcat([...ocrDumpMessages(first), 'unrelated line', ...ocrDumpMessages(lines)])
    expect(lastDump(text)).toEqual(lines)
  })

  it('skips a dump with a chunk missing (logcat dropped it) and falls back to the previous complete one', () => {
    const first: OcrLine[] = [{ text: 'first board' }]
    const many: OcrLine[] = Array.from({ length: 800 }, (_, i) => ({ text: `row ${i}` }))
    const broken = ocrDumpMessages(many)
    expect(broken.length).toBeGreaterThan(2)
    const text = logcat([...ocrDumpMessages(first), ...broken.filter((_, i) => i !== 1)])
    expect(lastDump(text)).toEqual(first)
  })

  it('answers null when there is no dump', () => {
    expect(lastDump(logcat(['hello']))).toBeNull()
  })
})
