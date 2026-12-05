import { describe, expect, it } from 'vitest'
import { flattenMlkit, MlkitResult, readBoardPhoto } from './ocr'
import { parseBoard } from './parse-board'

// Synthetic fixture shaped like an expo-mlkit-ocr result; not from a real photo.
const result: MlkitResult = {
  text: '',
  blocks: [
    {
      text: 'Vàng miếng SJC\nNhẫn trơn 9999',
      boundingBox: { x: 20, y: 100, width: 300, height: 120 },
      lines: [
        { text: 'Vàng miếng SJC', boundingBox: { x: 20, y: 100, width: 300, height: 40 } },
        { text: 'Nhẫn trơn 9999', boundingBox: { x: 20, y: 180, width: 300, height: 40 } },
      ],
    },
    { text: '130.800', boundingBox: { x: 400, y: 102, width: 140, height: 40 } },
    { text: '135.300', boundingBox: { x: 700, y: 99, width: 140, height: 40 } },
    { text: '128.500', boundingBox: { x: 400, y: 181, width: 140, height: 40 } },
    { text: '132.000', boundingBox: { x: 700, y: 178, width: 140, height: 40 } },
    { text: 'no box', boundingBox: {} },
    { text: '   ' },
  ],
}

describe('ocr', () => {
  it('flattens blocks to lines with boxes', () => {
    const lines = flattenMlkit(result)
    expect(lines).toHaveLength(7)
    expect(lines[0]).toEqual({ text: 'Vàng miếng SJC', box: { x: 20, y: 100, w: 300, h: 40 } })
    expect(lines[6]).toEqual({ text: 'no box', box: undefined })
  })

  it("keeps each line's words (ML Kit elements) with their boxes", () => {
    const lines = flattenMlkit({
      text: '',
      blocks: [
        {
          text: 'Vàng SJC 134.000',
          lines: [
            {
              text: 'Vàng SJC 134.000',
              boundingBox: { x: 10, y: 20, width: 300, height: 52 },
              elements: [
                { text: 'Vàng', boundingBox: { x: 10, y: 20, width: 80, height: 40 } },
                { text: 'SJC', boundingBox: { x: 100, y: 25, width: 60, height: 40 } },
                { text: '134.000', boundingBox: { x: 180, y: 32, width: 130, height: 40 } },
                { text: 'x', boundingBox: {} },
              ],
            },
          ],
        },
      ],
    })
    expect(lines[0].words).toEqual([
      { text: 'Vàng', box: { x: 10, y: 20, w: 80, h: 40 } },
      { text: 'SJC', box: { x: 100, y: 25, w: 60, h: 40 } },
      { text: '134.000', box: { x: 180, y: 32, w: 130, h: 40 } },
      { text: 'x', box: undefined },
    ])
  })

  it('reads through an injected recognizer and parses', async () => {
    const lines = await readBoardPhoto('file:///tmp/board.jpg', async () => ({
      ...result,
      blocks: result.blocks.slice(0, 5),
    }))
    const p = parseBoard(lines)
    expect(p.slots.sjc?.s?.value).toBe(135_300_000)
    expect(p.slots.nhan9999?.b?.value).toBe(128_500_000)
  })
})
