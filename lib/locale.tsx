'use client'

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

import en from '@/locales/en.json'
import zh from '@/locales/zh-cn.json'
import { resolveLanguage } from './language'
import type { Language } from './types'

const preference = 'dsh-atlas:language'
const locale = createContext<Language>('en')
const messages: Record<Language, typeof en> = { en, zh }
const events = ['popstate', 'atlas:view', 'storage', 'languagechange']

function subscribe(refresh: () => void) {
  for (const event of events) window.addEventListener(event, refresh)
  return () => { for (const event of events) window.removeEventListener(event, refresh) }
}

function browserLanguage() {
  let saved = null
  try { saved = window.localStorage.getItem(preference) } catch { /* Storage may be disabled. */ }
  const url = new URLSearchParams(window.location.search)
  return resolveLanguage(url.get('lang'), saved, navigator.languages?.length ? navigator.languages : [navigator.language])
}

function setLang(lang: Language) {
  const url = new URL(window.location.href)
  url.searchParams.set('lang', lang)
  window.history.replaceState(null, '', url)
  try { window.localStorage.setItem(preference, lang) } catch { /* The current URL retains the selection. */ }
  window.dispatchEvent(new Event('atlas:view'))
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  // App Router navigation can replace the current URL without a popstate event.
  usePathname()
  const lang = useSyncExternalStore<Language>(subscribe, browserLanguage, () => 'en')
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])
  return <locale.Provider value={lang}>{children}</locale.Provider>
}

export function useLocale() {
  const lang = useContext(locale)
  return { lang, t: messages[lang], setLang }
}

export function LanguageSwitcher({ onChange }: { onChange?: () => void }) {
  const { lang, t } = useLocale()
  return (
    <div className="segmented language-picker" role="group" aria-label={t.language}>
      {(['zh', 'en'] as const).map(key => (
        <button key={key} type="button" lang={key === 'zh' ? 'zh-CN' : 'en'}
          className={lang === key ? 'active' : ''} aria-pressed={lang === key}
          onClick={() => { setLang(key); onChange?.() }}>
          {key === 'zh' ? '中文' : 'English'}
        </button>
      ))}
    </div>
  )
}

const summaries: Record<string, { title: string; description: string }> = zh.skillSummaries

/** New or untranslated Skills retain the upstream wording. The source Markdown is never replaced. */
export function skillCopy<T extends { name: string; title: string; description: string }>(skill: T, lang: Language): T {
  const copy = lang === 'zh' && summaries[skill.name]
  return copy ? { ...skill, ...copy } : skill
}
