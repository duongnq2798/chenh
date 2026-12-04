/**
 * "Try a sample board": real photos of real boards, bundled with the app, each with who took it, where and when.
 * Ships EMPTY on purpose (no invented boards). To add one:
 *   1. put the photo in assets/boards/ (for example `pnj-q3-2026-12-07.jpg`),
 *   2. add an entry to assets/boards/manifest.json:
 *      { "id": "pnj-q3-2026-12-07", "file": "pnj-q3-2026-12-07.jpg", "shop": "PNJ Q.3",
 *        "date": "2026-12-07", "takenAt": "2026-12-07T09:41:00Z", "takenBy": "builder" }
 *      (same fields as features/today/sample-boards.ts reads, plus `takenAt`: the board's observed time, which a
 *      report needs; an entry without it is not offered on Scan)
 *   3. register the file in features/scan/sample-images.ts (Metro needs a static require).
 * An entry whose photo is not registered, or whose fields are wrong, is skipped (never shown half-filled).
 * The Scan screen shows the sample button only when at least one valid entry exists.
 */
import manifestJson from '@/assets/boards/manifest.json'
import { SAMPLE_IMAGES } from './sample-images'

export interface SampleBoard {
  id: string
  /** File name inside assets/boards/. */
  file: string
  /** Shop as written on the board or the shop front. */
  shop: string
  /** The day the photo was taken, "2026-12-07". */
  date: string
  /** When the photo was taken, ISO 8601 UTC. This is the board's observed time. */
  takenAt: string
  /** Who took the photo ("builder" for the app's author). */
  takenBy: string
  /** Metro asset id from `require()`. */
  image: number
}

export interface ManifestResult {
  boards: SampleBoard[]
  /** Why entries were skipped, as short codes ("1:file", "2:image-missing"). */
  skipped: string[]
}

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\.(jpe?g|png|webp)$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const s = (typeof v.normalize === 'function' ? v.normalize('NFC') : v).trim()
  return s.length > 0 && [...s].length <= max ? s : null
}

/** Validates the manifest against the registered photos. Pure, so it is unit-tested. */
export function parseSampleManifest(json: unknown, images: Record<string, number>): ManifestResult {
  const out: ManifestResult = { boards: [], skipped: [] }
  const list = typeof json === 'object' && json !== null ? (json as { boards?: unknown }).boards : undefined
  if (!Array.isArray(list)) {
    out.skipped.push('manifest')
    return out
  }
  const ids = new Set<string>()
  list.forEach((entry: unknown, i: number) => {
    const e = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
    const id = typeof e.id === 'string' && ID.test(e.id) ? e.id : null
    const file = typeof e.file === 'string' && FILE.test(e.file) ? e.file : null
    const shop = text(e.shop, 40)
    const takenBy = text(e.takenBy, 40)
    const date = typeof e.date === 'string' && DAY.test(e.date) && !Number.isNaN(Date.parse(e.date)) ? e.date : null
    const takenAt = typeof e.takenAt === 'string' && !Number.isNaN(Date.parse(e.takenAt)) ? e.takenAt : null
    if (!id) return void out.skipped.push(`${i}:id`)
    if (ids.has(id)) return void out.skipped.push(`${i}:duplicate`)
    if (!file) return void out.skipped.push(`${i}:file`)
    if (!shop) return void out.skipped.push(`${i}:shop`)
    if (!date) return void out.skipped.push(`${i}:date`)
    if (!takenAt) return void out.skipped.push(`${i}:takenAt`)
    if (!takenBy) return void out.skipped.push(`${i}:takenBy`)
    const image = images[file]
    if (typeof image !== 'number') return void out.skipped.push(`${i}:image-missing`)
    ids.add(id)
    out.boards.push({ id, file, shop, date, takenAt: new Date(Date.parse(takenAt)).toISOString(), takenBy, image })
  })
  return out
}

let cached: ManifestResult | null = null

/** The bundled sample boards (empty until real photos are added). */
export function sampleBoards(): SampleBoard[] {
  cached ??= parseSampleManifest(manifestJson, SAMPLE_IMAGES)
  return cached.boards
}

/** A file:// uri for a bundled sample photo, so OCR and hashing read it like any other photo. */
export async function sampleUri(sample: SampleBoard): Promise<string> {
  const { Asset } = await import('expo-asset')
  const asset = Asset.fromModule(sample.image)
  await asset.downloadAsync()
  const uri = asset.localUri ?? asset.uri
  if (!uri) throw new Error('Sample photo could not be opened')
  return uri
}
