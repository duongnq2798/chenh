#!/usr/bin/env node
/**
 * Reads logcat text (stdin, or a file argument) and prints the last complete OCR dump the staging APK logged
 * (features/scan/ocr-dump.ts: "chenh-ocr i/n <json chunk>" lines) as pretty JSON, or exits 1 when there is none.
 * e2e/fakewallet.sh calls it after each board so the artifact keeps the exact ML Kit lines per fixture.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const LINE = /chenh-ocr (\d+)\/(\d+) (.*)$/

/** The OCR lines of the last dump whose chunks 1..n all arrived in order, or null. */
export function lastDump(text) {
  let found = null
  let parts = null
  let total = 0
  for (const raw of String(text).split(/\r?\n/)) {
    const m = LINE.exec(raw)
    if (!m) continue
    const i = Number(m[1])
    const n = Number(m[2])
    if (i === 1) {
      parts = [m[3]]
      total = n
    } else if (parts && n === total && i === parts.length + 1) {
      parts.push(m[3])
    } else {
      parts = null
      continue
    }
    if (parts && parts.length === total) {
      try {
        found = JSON.parse(parts.join(''))
      } catch {
        // A garbled dump: keep the previous complete one.
      }
      parts = null
    }
  }
  return found
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : readFileSync(0, 'utf8')
  const dump = lastDump(input)
  if (!dump) process.exit(1)
  process.stdout.write(JSON.stringify(dump, null, 1) + '\n')
}
