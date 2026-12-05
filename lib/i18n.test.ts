import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, renderHook } from '@testing-library/react-native'
import { beforeEach, describe, expect, it, vi as vitest } from 'vitest'
import {
  DICTS,
  getLang,
  getLangSetting,
  initI18n,
  interpolate,
  LANG_STORAGE_KEY,
  langFromLocaleTag,
  setLangSetting,
  t,
  translate,
  useT,
} from './i18n'
import { en, vi } from './i18n-strings'

const locale = vitest.hoisted(() => ({ languageCode: 'en', languageTag: 'en-US' as string }))
vitest.mock('expo-localization', () => ({ getLocales: () => [locale] }))

describe('dictionaries', () => {
  it('VI and EN have the same keys', () => {
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort())
  })

  it('every key is non-empty in both languages', () => {
    for (const lang of ['vi', 'en'] as const) {
      for (const [key, value] of Object.entries(DICTS[lang])) {
        expect(value.trim(), `${lang}:${key}`).not.toBe('')
      }
    }
  })

  it('placeholders match between languages', () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(names(vi[key]), key).toEqual(names(en[key]))
    }
  })

  it('keeps the required attribution and basis wording', () => {
    expect(en['attr.coingecko']).toBe('Data provided by CoinGecko')
    expect(en['attr.geckoterminal']).toBe('On-chain data provided by GeckoTerminal')
    expect(en['basis.line']).toBe(
      "Chênh's calculation from CoinGecko's XAU rate (× 1.20565 oz per lượng); 24 h change from CoinGecko's PAXG history. Not the SJC or bank rate.",
    )
    expect(vi['basis.line']).toContain('1,20565')
    expect(vi['basis.line']).toContain('Không phải giá SJC hay giá ngân hàng')
  })

  it('Vietnamese uses the gold words with diacritics', () => {
    const all = Object.values(vi).join(' ')
    for (const word of ['lượng', 'chỉ', 'Mua vào', 'Bán ra', 'Vàng miếng SJC', 'Nhẫn trơn 9999']) {
      expect(all).toContain(word)
    }
  })
})

describe('language choice', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
    locale.languageCode = 'en'
    locale.languageTag = 'en-US'
  })

  it('maps locale tags', () => {
    expect(langFromLocaleTag('vi')).toBe('vi')
    expect(langFromLocaleTag('vi-VN')).toBe('vi')
    expect(langFromLocaleTag('vi_VN')).toBe('vi')
    expect(langFromLocaleTag('en-US')).toBe('en')
    expect(langFromLocaleTag('fr')).toBe('en')
    expect(langFromLocaleTag('vietnamese')).toBe('en')
    expect(langFromLocaleTag(undefined)).toBe('en')
  })

  it('follows the device when there is no override', async () => {
    locale.languageCode = 'vi'
    expect(await initI18n()).toBe('vi')
    expect(getLangSetting()).toBe('auto')
    locale.languageCode = 'de'
    expect(await initI18n()).toBe('en')
  })

  it('stores and restores an override', async () => {
    await setLangSetting('vi')
    expect(getLang()).toBe('vi')
    expect(await AsyncStorage.getItem(LANG_STORAGE_KEY)).toBe('vi')
    expect(await initI18n()).toBe('vi')
    expect(t('tab.today')).toBe('Hôm nay')
    await setLangSetting('auto')
    expect(await AsyncStorage.getItem(LANG_STORAGE_KEY)).toBeNull()
    expect(getLang()).toBe('en')
  })

  it('ignores a corrupt stored value', async () => {
    await AsyncStorage.setItem(LANG_STORAGE_KEY, 'klingon')
    expect(await initI18n()).toBe('en')
    expect(getLangSetting()).toBe('auto')
  })
})

describe('interpolation', () => {
  it('fills placeholders and keeps unknown ones', () => {
    expect(interpolate('Board #{n} on {net}', { n: 128 })).toBe('Board #128 on {net}')
    expect(translate('en', 'sealed.title', { n: 7 })).toBe('Board #7 recorded on Solana devnet')
    expect(translate('vi', 'result.sellBack', { value: '−4,5 triệu' })).toBe('Bán lại ngay: −4,5 triệu')
  })
})

describe('useT', () => {
  it('re-renders when the language changes', async () => {
    await setLangSetting('en')
    const { result } = await renderHook(() => useT())
    expect(result.current.t('tab.myGold')).toBe('My gold')
    await act(async () => {
      await result.current.setLang('vi')
    })
    expect(result.current.lang).toBe('vi')
    expect(result.current.t('tab.myGold')).toBe('Tủ vàng')
    expect(result.current.setting).toBe('vi')
  })
})
