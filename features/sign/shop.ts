/** The optional shop name on a report: what the person typed, trimmed and NFC, at most 40 characters. */
import type { ReportDraft } from '@/lib/api'

export const SHOP_MAX_CHARS = 40

/** The draft with the shop name the person typed, or with no shop at all when it is blank. */
export function withShop(draft: ReportDraft, shop: string): ReportDraft {
  const rest: ReportDraft = { ...draft }
  delete rest.shop
  const clean = (typeof shop.normalize === 'function' ? shop.normalize('NFC') : shop).trim()
  if (!clean) return rest
  return { ...rest, shop: [...clean].slice(0, SHOP_MAX_CHARS).join('').trim() }
}
