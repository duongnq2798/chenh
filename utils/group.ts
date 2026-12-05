/**
 * Long machine values (addresses, signatures, hashes) are shown in full, never shortened (DESIGN §8, §12):
 * groups of 4 characters joined by U+00A0, on a fixed grid of groups per line. One exception, `shortAddress`, for
 * the header chip only (PLAN-TOP1 M2): the chip speaks the full address and Settings shows it in full.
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

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/**
 * The one short form: the header chip's "Gsbw…ZoP1" (first 4 and last 4 characters around U+2026), used only where
 * the full address is one tap away (Settings → Wallet) and is also the chip's spoken label. Anything that is not a
 * Solana address comes back unchanged, so a name is never cut into something that looks like an address.
 */
export function shortAddress(value: string): string {
  const clean = value.trim()
  if (!BASE58_ADDRESS.test(clean)) return value
  return `${clean.slice(0, 4)}…${clean.slice(-4)}`
}
