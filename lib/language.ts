import type { Language } from './types'

/** Explicit links override a saved preference for this view only. */
export function resolveLanguage(url: string | null, saved: string | null, preferred: readonly string[]): Language {
  for (const tag of [url, saved, ...preferred]) {
    const base = tag?.split(/[-_]/, 1)[0].toLowerCase()
    if (base === 'zh' || base === 'en') return base
  }
  return 'en'
}
