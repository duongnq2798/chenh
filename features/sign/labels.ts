/** i18n keys for report fields, so screens never build a key from a string. */
import type { Kind, Unit } from '@/shared/gold'
import type { I18nKey } from '@/lib/i18n'

export const KIND_KEY: Record<Kind, I18nKey> = {
  sjc: 'kind.sjc',
  nhan9999: 'kind.nhan9999',
  '24k': 'kind.24k',
  '18k': 'kind.18k',
}

export const PER_UNIT_KEY: Record<Unit, I18nKey> = { luong: 'unit.perLuong', chi: 'unit.perChi' }
