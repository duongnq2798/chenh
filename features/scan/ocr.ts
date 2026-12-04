/**
 * On-device OCR with Google ML Kit text recognition v2 (bundled Latin model, no Play services download)
 * through expo-mlkit-ocr. Flattens the result to OCR lines with boxes for parseBoard().
 */
import type { OcrBox, OcrLine } from './parse-board'

interface MlkitBox {
  x?: number
  y?: number
  width?: number
  height?: number
}

export interface MlkitResult {
  text: string
  blocks: { text: string; boundingBox?: MlkitBox; lines?: { text: string; boundingBox?: MlkitBox }[] }[]
}

function toBox(b?: MlkitBox): OcrBox | undefined {
  if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') return undefined
  if (typeof b.width !== 'number' || typeof b.height !== 'number' || b.width <= 0 || b.height <= 0) return undefined
  return { x: b.x, y: b.y, w: b.width, h: b.height }
}

/** One OcrLine per ML Kit line (falls back to the block when a block has no lines). */
export function flattenMlkit(result: MlkitResult): OcrLine[] {
  const out: OcrLine[] = []
  for (const block of result.blocks ?? []) {
    const lines = block.lines?.length ? block.lines : [block]
    for (const line of lines) {
      if (!line.text?.trim()) continue
      out.push({ text: line.text, box: toBox(line.boundingBox) })
    }
  }
  return out
}

export type Recognize = (uri: string) => Promise<MlkitResult>

async function defaultRecognize(uri: string): Promise<MlkitResult> {
  const { recognizeText } = await import('expo-mlkit-ocr')
  return recognizeText(uri) as Promise<MlkitResult>
}

/** Reads a photo (file:// or content:// uri). Pass `recognize` in tests. */
export async function readBoardPhoto(uri: string, recognize: Recognize = defaultRecognize): Promise<OcrLine[]> {
  return flattenMlkit(await recognize(uri))
}
