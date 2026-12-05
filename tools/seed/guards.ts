/**
 * What may be signed when the builder seeds the feed (README "Builder-signed boards"): one report per public shop
 * price page per day, built only from a tools/daily-gap capture (page text and a screenshot of the same load), in the
 * unit the page prints, labelled "<shop> (website)", with the screenshot's SHA-256 as `img`. Pure, so it is tested.
 */
import { toMinuteUtc, validateReport, type Report } from '@/shared/gold'

type Draft = Omit<Report, 'r' | 'sgt'>

interface GapRow {
  label?: string
  buyRaw?: string
  sellRaw?: string
  buy?: number
  sell?: number
  missing?: string
}

/** One shop entry of tools/daily-gap/gap.mjs output (the fields this file reads). */
export interface GapShop {
  id: string
  name: string
  url: string
  fetchedAt?: string
  unit?: { board?: string; money?: number; source?: string }
  shot?: { file: string; sha256: string; takenAt?: string }
  rows: Partial<Record<'sjc' | 'ring', GapRow>> | null
  error?: string
}

/** A captured page must be signed within this long. */
export const MAX_AGE_MS = 6 * 60 * 60 * 1000
/** Clock slack for a capture time slightly ahead of this machine. */
const FUTURE_SLACK_MS = 2 * 60 * 1000
const WEBSITE = / \(website\)$/
const PURE_9999 = /9999|999[.,]9|99[.,]99/

function rowOf(k: 'sjc' | 'nhan9999', r: GapRow | undefined) {
  if (!r || r.missing) return null
  const row: { k: 'sjc' | 'nhan9999'; b?: number; s?: number } = { k }
  if (typeof r.buy === 'number') row.b = r.buy
  if (typeof r.sell === 'number') row.s = r.sell
  return row.b === undefined && row.s === undefined ? null : row
}

export function draftFromGap(shop: GapShop): { draft?: Draft; skip?: string } {
  if (shop.error || !shop.rows) return { skip: shop.error ?? 'nothing was read from the page' }
  if (!shop.shot?.sha256) return { skip: 'no screenshot of the page (run gap.mjs with --shots)' }
  if (shop.unit?.source !== 'page' || (shop.unit.board !== 'luong' && shop.unit.board !== 'chi'))
    return { skip: 'the page does not print its unit (lượng or chỉ), so the report could not say it' }
  if (!shop.fetchedAt) return { skip: 'no capture time' }
  const rows = [rowOf('sjc', shop.rows.sjc)]
  // A ring row counts as "nhẫn 9999" only when the page says so; "Nhẫn Trơn 24K" is left out.
  if (PURE_9999.test(shop.rows.ring?.label ?? '')) rows.push(rowOf('nhan9999', shop.rows.ring))
  const kept = rows.filter((r) => r !== null)
  if (kept.length === 0) return { skip: 'no price for the SJC bar or a 9999 ring on the page' }
  const draft: Draft = {
    v: 1,
    t: toMinuteUtc(new Date(shop.fetchedAt)),
    u: shop.unit.board,
    rows: kept,
    shop: `${shop.name} (website)`,
    img: shop.shot.sha256,
  }
  const errors = validateReport(draft)
  if (errors.length) return { skip: `the draft is not a valid report: ${errors.join(', ')}` }
  return { draft }
}

export interface CheckInput {
  now: Date
  /** The page text saved with the capture (tools/daily-gap evidence file). */
  evidenceText: string
  /** SHA-256 of the screenshot file as it is on disk now. */
  shotSha256: string
  /** Path of the screenshot, to refuse test fixtures and synthetic images. */
  source: string
}

/** Problems that block signing; an empty list means the draft may be signed. */
export function checkDraft(draft: Draft, shop: GapShop, input: CheckInput): string[] {
  const out: string[] = []
  const src = input.source.replace(/\\/g, '/')
  if (/(^|\/)e2e\/fixtures\//.test(src) || /(^|\/)fixtures\//.test(src)) out.push(`${src} is a test fixture`)
  if (/synth/i.test(src)) out.push(`${src} is a synthetic image`)
  if (!WEBSITE.test(draft.shop ?? '')) out.push('the shop label must end with " (website)"')
  if (draft.img !== input.shotSha256) out.push('the screenshot on disk does not match the hash in the report')
  const t = Date.parse(draft.t)
  if (Number.isNaN(t)) out.push('no capture time')
  else {
    if (t - input.now.getTime() > FUTURE_SLACK_MS) out.push(`the capture time ${draft.t} is in the future`)
    if (input.now.getTime() - t > MAX_AGE_MS) out.push(`the capture ${draft.t} is too old to sign (over 6 h)`)
  }
  for (const [key, row] of Object.entries(shop.rows ?? {})) {
    for (const raw of [row?.buyRaw, row?.sellRaw]) {
      if (raw && !input.evidenceText.includes(raw)) out.push(`${key}: "${raw}" is not in the saved page text`)
    }
  }
  const errors = validateReport(draft)
  if (errors.length) out.push(`not a valid report: ${errors.join(', ')}`)
  return out
}
