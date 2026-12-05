/**
 * The OCR dump: CI's staging APK logs every ML Kit read as numbered "chenh-ocr i/n <json>" console lines (logcat tag
 * ReactNativeJS), and e2e/ocr-dump.mjs puts them back together, so a board the parser misreads on the emulator
 * becomes an exact parser test (features/scan/parse-board.boards.test.ts) instead of a guess.
 * Off unless the build sets EXPO_PUBLIC_OCR_DUMP=1 (lib/build-flags.ts); the released APK never does.
 */
import type { OcrLine } from './parse-board'

/** Payload characters per message. All ASCII, so well under logcat's ~4 KB per-message limit. */
export const OCR_DUMP_CHUNK = 3000

/** JSON with every non-ASCII character escaped, so a chunk boundary can never split a letter. */
function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[^\x20-\x7e]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

export function ocrDumpMessages(lines: OcrLine[]): string[] {
  const json = asciiJson(lines)
  const n = Math.max(1, Math.ceil(json.length / OCR_DUMP_CHUNK))
  return Array.from(
    { length: n },
    (_, i) => `chenh-ocr ${i + 1}/${n} ${json.slice(i * OCR_DUMP_CHUNK, (i + 1) * OCR_DUMP_CHUNK)}`,
  )
}

export function dumpOcrLines(lines: OcrLine[], log: (message: string) => void = console.log): void {
  for (const message of ocrDumpMessages(lines)) log(message)
}
