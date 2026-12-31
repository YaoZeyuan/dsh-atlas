'use client'

import { useEffect, useState } from 'react'

import { useLocale } from '@/lib/locale'
import type { SkillBodyRecord } from '@/lib/types'
import { MarkdownContent } from './markdown-content'

interface SkillBodyProps {
  bodyPath: string
}

export function SkillBody({ bodyPath }: SkillBodyProps) {
  const { t } = useLocale()
  const [content, setContent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(bodyPath, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<SkillBodyRecord>
      })
      .then(record => setContent(record.content))
      .catch(cause => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : '')
      })
    return () => controller.abort()
  }, [bodyPath])

  if (error !== null) return <p className="note-load-state error">{t.explorer.skillError}{error && ` (${error})`}</p>
  if (content === null) return <p className="note-load-state">{t.explorer.loadingSkill}</p>
  return <MarkdownContent>{content}</MarkdownContent>
}
