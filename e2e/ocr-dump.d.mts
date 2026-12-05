import type { OcrLine } from '../features/scan/parse-board'

/** The OCR lines of the last complete "chenh-ocr i/n" dump in logcat text, or null. */
export function lastDump(text: string): OcrLine[] | null
