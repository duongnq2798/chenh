/**
 * Long machine values (addresses, signatures, hashes) are shown in full, never shortened (DESIGN §8, §12):
 * groups of 4 characters joined by U+00A0, on a fixed grid of groups per line.
 */
import { NBSP } from '@/lib/format'

/** "GsbwXfJr…" -> ["Gsbw", "XfJr", …]. Whitespace in the input is dropped first. */
export function groupsOf(value: string, size = 4): string[] {
  const clean = value.replace(/\s+/g, '')
  const out: string[] = []
  for (let i = 0; i < clean.length; i += size) out.push(clean.slice(i, i + size))
  return out
}

/** Lines of `perLine` groups, groups joined by a no-break space. */
export function groupedLines(value: string, perLine = 6, size = 4): string[] {
  const groups = groupsOf(value, size)
  const lines: string[] = []
  for (let i = 0; i < groups.length; i += perLine) lines.push(groups.slice(i, i + perLine).join(NBSP))
  return lines
}
