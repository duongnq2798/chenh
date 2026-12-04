/**
 * Tiny typed i18n: VI and EN, default from the device locale (vi* -> VI, anything else -> EN),
 * an optional override kept in AsyncStorage, and a `useT()` hook that re-renders on change.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { getLocales } from 'expo-localization'
import { useCallback, useSyncExternalStore } from 'react'
import { en, I18nKey, vi } from './i18n-strings'

export type { I18nKey } from './i18n-strings'
export type Lang = 'vi' | 'en'
/** 'auto' follows the phone. */
export type LangSetting = Lang | 'auto'
export type I18nParams = Record<string, string | number>

export const LANGS: readonly Lang[] = ['vi', 'en']
export const DICTS: Record<Lang, Record<I18nKey, string>> = { en, vi }
export const LANG_STORAGE_KEY = 'chenh.lang'

/** vi, vi-VN, vi_VN -> 'vi'; everything else -> 'en'. */
export function langFromLocaleTag(tag: string | null | undefined): Lang {
  return typeof tag === 'string' && /^vi(?:[-_]|$)/i.test(tag.trim()) ? 'vi' : 'en'
}

export function deviceLang(): Lang {
  try {
    const first = getLocales()[0]
    return langFromLocaleTag(first?.languageCode ?? first?.languageTag)
  } catch {
    return 'en'
  }
}

/** Fills {name} placeholders; unknown placeholders are left as they are. */
export function interpolate(template: string, params?: I18nParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : whole,
  )
}

export function translate(lang: Lang, key: I18nKey, params?: I18nParams): string {
  return interpolate(DICTS[lang][key] ?? DICTS.en[key] ?? key, params)
}

// Store

let setting: LangSetting = 'auto'
let current: Lang = deviceLang()
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getLang(): Lang {
  return current
}

export function getLangSetting(): LangSetting {
  return setting
}

function apply(next: LangSetting) {
  setting = next
  current = next === 'auto' ? deviceLang() : next
  emit()
}

function isLangSetting(value: unknown): value is LangSetting {
  return value === 'vi' || value === 'en' || value === 'auto'
}

/** Reads the stored override once at start-up. Safe to call more than once. */
export async function initI18n(): Promise<Lang> {
  try {
    const stored = await AsyncStorage.getItem(LANG_STORAGE_KEY)
    apply(isLangSetting(stored) ? stored : 'auto')
  } catch {
    apply('auto')
  }
  return current
}

/** Sets the language ('auto' clears the override) and stores the choice. */
export async function setLangSetting(next: LangSetting): Promise<void> {
  apply(next)
  try {
    if (next === 'auto') await AsyncStorage.removeItem(LANG_STORAGE_KEY)
    else await AsyncStorage.setItem(LANG_STORAGE_KEY, next)
  } catch {
    // The choice still holds for this session.
  }
}

/** Translate with the current language, outside React. */
export function t(key: I18nKey, params?: I18nParams): string {
  return translate(current, key, params)
}

export interface UseT {
  t: (key: I18nKey, params?: I18nParams) => string
  lang: Lang
  setting: LangSetting
  setLang: (next: LangSetting) => Promise<void>
}

export function useT(): UseT {
  const lang = useSyncExternalStore(subscribe, getLang, getLang)
  const langSetting = useSyncExternalStore(subscribe, getLangSetting, getLangSetting)
  const tr = useCallback((key: I18nKey, params?: I18nParams) => translate(lang, key, params), [lang])
  return { t: tr, lang, setting: langSetting, setLang: setLangSetting }
}
