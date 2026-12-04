/** Words for the Confirm screen's checks, built only from i18n keys and lib/format. */
import { formatVnd } from '@/lib/format'
import type { I18nKey, I18nParams, Lang } from '@/lib/i18n'
import type { Kind, Unit } from '@/shared/gold'
import { KIND_KEY } from '@/features/sign/labels'
import type { Side } from '@/features/scan/parse-board'
import type { SlotIssue, Suggestion } from './board-state'

type T = (key: I18nKey, params?: I18nParams) => string

export const SIDE_HEAD_KEY: Record<Side, I18nKey> = { b: 'confirm.colBuy', s: 'confirm.colSell' }

export const SUGGESTION_KEY: Record<Suggestion, I18nKey> = {
  'per-chi': 'confirm.fixPerChi',
  'per-luong': 'confirm.fixPerLuong',
  'thousands-on': 'confirm.fixThousandsOn',
  'thousands-off': 'confirm.fixThousandsOff',
}

/** "SJC bar, Bán ra": the code a locked chip carries. */
export function slotCode(t: T, kind: Kind, side: Side): string {
  return t('confirm.slotCode', { kind: t(KIND_KEY[kind]), side: t(SIDE_HEAD_KEY[side]) })
}

/** "13.530.000 ₫ per lượng is too low." */
export function issueSentence(t: T, lang: Lang, issue: SlotIssue, value: number | null, unit: Unit): string {
  if (issue.code === 'unreadable' || value === null) return t('confirm.unreadable')
  const params = { value: formatVnd(value, lang), unit: t(unit === 'luong' ? 'money.perLuong' : 'money.perChi') }
  return t(issue.code === 'too-low' ? 'confirm.tooLow' : 'confirm.tooHigh', params)
}
