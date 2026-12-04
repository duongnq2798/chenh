/**
 * Builds the report draft a person signs (without `r`/`sgt`, which the server fills) from the rows
 * they confirmed, and fingerprints the photo with SHA-256. The photo itself never leaves the phone.
 */
import { Kind, KINDS, Row, toMinuteUtc, Unit, validateReport } from '@/shared/gold'
import type { ReportDraft } from './api'

export interface ConfirmedRow {
  k: Kind
  b?: number | null
  s?: number | null
}

export interface DraftInput {
  unit: Unit
  rows: ConfirmedRow[]
  /** When the person saw the board. */
  observedAt: Date
  shop?: string | null
  /** Geohash-5, only when the person opted in. */
  area?: string | null
  /** SHA-256 hex of the photo. */
  img?: string | null
}

export type DraftResult = { ok: true; report: ReportDraft } | { ok: false; errors: string[] }

function clean(n: number | null | undefined): number | undefined {
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : undefined
}

/** Rows in KINDS order, empty sides dropped, then checked with the shared validator. */
export function buildReportDraft(input: DraftInput): DraftResult {
  const rows: Row[] = []
  for (const kind of KINDS) {
    const matches = input.rows.filter((r) => r.k === kind)
    if (matches.length > 1) return { ok: false, errors: [`rows.${kind}.duplicate`] }
    const src = matches[0]
    if (!src) continue
    const row: Row = { k: kind }
    const b = clean(src.b)
    const s = clean(src.s)
    if (b !== undefined) row.b = b
    if (s !== undefined) row.s = s
    if (row.b !== undefined || row.s !== undefined) rows.push(row)
  }
  const unknown = input.rows.filter((r) => !KINDS.includes(r.k))
  if (unknown.length) return { ok: false, errors: ['rows.k'] }

  const report: ReportDraft = { v: 1, t: toMinuteUtc(input.observedAt), u: input.unit, rows }
  const shop = input.shop?.trim()
  if (shop) report.shop = shop
  if (input.area) report.area = input.area
  if (input.img) report.img = input.img.toLowerCase()

  const errors = validateReport(report)
  return errors.length ? { ok: false, errors } : { ok: true, report }
}

// Photo fingerprint

export interface HashDeps {
  readBytes: (uri: string) => Promise<Uint8Array>
  sha256: (bytes: Uint8Array) => Promise<ArrayBuffer>
}

export function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

const defaultDeps: HashDeps = {
  async readBytes(uri) {
    const { File } = await import('expo-file-system')
    return new File(uri).bytes()
  },
  async sha256(bytes) {
    const Crypto = await import('expo-crypto')
    return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>)
  },
}

/** SHA-256 hex (lower case, 64 chars) of the file at `uri`. */
export async function photoSha256(uri: string, deps: HashDeps = defaultDeps): Promise<string> {
  const bytes = await deps.readBytes(uri)
  const hex = toHex(await deps.sha256(bytes))
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('SHA-256 digest has the wrong length')
  return hex
}
