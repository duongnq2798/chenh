/**
 * Confirm -> Result: the report draft built by lib/report.ts plus what Result needs to show it honestly (the photo on
 * this phone, whether it is a sample). Goes through the Result screen's own store (features/result/draft-store).
 */
import type { ReportDraft } from '@/lib/api'
import type { SampleBoard } from '@/features/scan/samples'
import { setDraft } from '@/features/result/draft-store'

export interface ConfirmedBoard {
  draft: ReportDraft
  /** file:// uri of the photo on this phone; null for typed prices. Never uploaded. */
  photoUri: string | null
  /** Set for "Try a sample board": Result labels it and does not offer signing it as seen today. */
  sample: SampleBoard | null
}

/** Hands the confirmed board to Result; refused (with the validator's codes) when the draft is not valid. */
export function handToResult(board: ConfirmedBoard): { ok: true } | { ok: false; errors: string[] } {
  const s = board.sample
  const res = setDraft({
    report: board.draft,
    photoUri: board.photoUri,
    sample: s ? { id: s.id, shop: s.shop, date: s.date, takenBy: s.takenBy } : null,
  })
  return res.ok ? { ok: true } : { ok: false, errors: res.errors }
}
