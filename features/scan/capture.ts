/**
 * What Scan hands to Confirm: the photo (if any), where it came from, when the board was seen, and the OCR parse.
 * Kept in memory only (the photo stays on the phone and is never stored by Chênh).
 */
import { useSyncExternalStore } from 'react'
import { OCR_DUMP } from '@/lib/build-flags'
import { parseBoard, type BoardParse, type OcrLine } from './parse-board'
import { readBoardPhoto, type Recognize } from './ocr'
import { dumpOcrLines } from './ocr-dump'
import type { SampleBoard } from './samples'

export type CaptureSource = 'camera' | 'library' | 'sample' | 'manual'

export interface CapturedPhoto {
  uri: string
  /** Pixel size as reported by the camera or picker; 0 when unknown (Confirm then measures the loaded image). */
  width: number
  height: number
}

export interface Capture {
  id: number
  source: CaptureSource
  photo: CapturedPhoto | null
  sample: SampleBoard | null
  /** When the board was seen, ISO 8601. */
  observedAt: string
  /** OCR result; null for typed prices or when OCR was skipped. */
  parse: BoardParse | null
}

let current: Capture | null = null
let nextId = 1
const listeners = new Set<() => void>()

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function getCapture(): Capture | null {
  return current
}

export function setCapture(next: Omit<Capture, 'id'>): Capture {
  current = { ...next, id: nextId++ }
  for (const l of listeners) l()
  return current
}

export function clearCapture() {
  current = null
  for (const l of listeners) l()
}

export function useCapture(): Capture | null {
  return useSyncExternalStore(subscribe, getCapture, getCapture)
}

/**
 * On-device OCR, then the board parser. Throws when OCR itself fails (no ML Kit, unreadable file). `onLines` sees the
 * raw OCR lines first; by default only CI's staging build sets it, to log them (features/scan/ocr-dump.ts).
 */
export async function readBoard(
  uri: string,
  recognize?: Recognize,
  onLines: ((lines: OcrLine[]) => void) | null = OCR_DUMP ? dumpOcrLines : null,
): Promise<BoardParse> {
  const lines = await readBoardPhoto(uri, recognize)
  onLines?.(lines)
  return parseBoard(lines)
}

/** True when the parse found at least one number worth showing as a chip. */
export function hasNumbers(parse: BoardParse | null): boolean {
  return Boolean(parse && parse.chips.length > 0)
}

const EXIF_TIME = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/
const EXIF_OFFSET = /^([+-])(\d{2}):?(\d{2})$/

/**
 * When a chosen photo was taken, from its EXIF `DateTimeOriginal` (+ `OffsetTimeOriginal` when present; without it
 * the phone's own time zone is assumed, since the photo was most likely taken on this phone). Falls back to `fallback`
 * when there is no usable EXIF time or it lies in the future.
 */
export function observedAtFromExif(exif: Record<string, unknown> | null | undefined, fallback: Date): Date {
  const raw = exif?.DateTimeOriginal ?? exif?.DateTimeDigitized ?? exif?.DateTime
  if (typeof raw !== 'string') return fallback
  const m = EXIF_TIME.exec(raw.trim())
  if (!m) return fallback
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number)
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return fallback
  const offsetRaw = exif?.OffsetTimeOriginal ?? exif?.OffsetTime
  const off = typeof offsetRaw === 'string' ? EXIF_OFFSET.exec(offsetRaw.trim()) : null
  let date: Date
  if (off) {
    const minutes = (Number(off[2]) * 60 + Number(off[3])) * (off[1] === '-' ? -1 : 1)
    date = new Date(Date.UTC(y, mo - 1, d, h, mi, s) - minutes * 60_000)
  } else {
    date = new Date(y, mo - 1, d, h, mi, s)
  }
  if (Number.isNaN(date.getTime()) || date.getTime() > fallback.getTime() + 60_000) return fallback
  return date
}
