'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { Breadcrumbs } from '@/app/_components/archive-locale'
import { useLocale } from '@/lib/locale'
import { notePageHref } from '@/lib/note-pages.mjs'
import type { Language, NoteMetadata } from '@/lib/types'

type Labels = Pick<NoteMetadata, 'status' | 'category'>
type NoteLink = { href: string; title: NoteMetadata['title'] }

export function NotesHeading({ total, counts }: { total: number; counts: Record<NoteMetadata['status'], number> }) {
  const { t: { archive, explorer } } = useLocale()
  return (
    <div className="shell index-head">
      <Breadcrumbs section="notes" />
      <h1>{archive.allNotes}</h1>
      <p className="index-lede">{archive.notesDescription} <Link href="/">{archive.browseTimeline}</Link></p>
      <div className="metrics">
        <span className="metric"><b>{total}</b> {explorer.bilingual}</span>
        {(['implemented', 'rejected', 'proposed'] as const).map(status => (
          <span className="metric" key={status}><b>{counts[status]}</b> {explorer.status.options[status]}</span>
        ))}
      </div>
    </div>
  )
}

export function MonthLabel({ month }: { month: string }) {
  const { lang } = useLocale()
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function NoteLabels({ status, category }: Labels) {
  const { t: { explorer } } = useLocale()
  return (
    <>
      <span className="badge status">{explorer.status.options[status]}</span>
      <span className="badge category">{explorer.categories[category]}</span>
    </>
  )
}

export function NoteRow({ title, status, category }: Labels & Pick<NoteMetadata, 'title'>) {
  const { lang } = useLocale()
  const alt = lang === 'en' ? 'zh' : 'en'
  return (
    <>
      <span className="index-title">{title[lang]}<span className="index-alt" lang={alt}>{title[alt]}</span></span>
      <span className="index-badges"><NoteLabels status={status} category={category} /></span>
    </>
  )
}

export function NotePages({ page, pages }: { page: number; pages: number }) {
  const { t: { archive } } = useLocale()
  return (
    <nav className="document-nav" aria-label={archive.notePages}>
      {page > 1 && <Link className="document-nav-link" href={notePageHref(page - 1)}>← {archive.newer}</Link>}
      <span>{archive.page.replace('{page}', String(page)).replace('{pages}', String(pages))}</span>
      {page < pages && <Link className="document-nav-link next" href={notePageHref(page + 1)}>{archive.older} →</Link>}
    </nav>
  )
}

type HeadingProps = Labels & Pick<NoteMetadata, 'date' | 'title' | 'summary' | 'sourceWarnings' | 'sourcePath'> & {
  archivedDate?: string
  sourceLink: string
}

export function NoteHeading({ title, date, status, category, archivedDate, summary, sourceWarnings, sourcePath, sourceLink }: HeadingProps) {
  const { lang, t: { explorer } } = useLocale()
  const alt = lang === 'en' ? 'zh' : 'en'
  const warnings: Record<string, string> = explorer.warnings
  const path = lang === 'zh' ? sourcePath.replace(/\.md$/, '.zh.md') : sourcePath
  return (
    <>
      <Breadcrumbs section="notes" title={title[lang]} />
      <div className="note-meta">
        <span>{date}</span>
        <NoteLabels status={status} category={category} />
        {archivedDate !== undefined && <span className="badge">{explorer.lifecycle.options.archived} {archivedDate}</span>}
      </div>
      <h1>{title[lang]}</h1>
      <p className="document-alt" lang={alt}>{title[alt]}</p>
      <p className="document-summary">{summary[lang]}</p>
      <div className="source-path"><a href={`${sourceLink}/${path}`} target="_blank" rel="noreferrer">{path}</a></div>
      {sourceWarnings.length > 0 && <p className="source-warning">{explorer.sourceCompatibility} · {sourceWarnings.map(warning => warnings[warning] ?? warning).join(explorer.separator)}</p>}
    </>
  )
}

/** Both slots contain server-rendered Markdown and stay visible to crawlers. */
export function NoteBodies({ en, zh }: Record<Language, ReactNode>) {
  const { lang } = useLocale()
  return lang === 'zh' ? <>{zh}{en}</> : <>{en}{zh}</>
}

export function NoteNavigation({ previous, next, related, category }: {
  previous?: NoteLink
  next?: NoteLink
  related: Array<NoteLink & { date: string }>
  category: NoteMetadata['category']
}) {
  const { lang, t: { archive, explorer } } = useLocale()
  return (
    <>
      <nav className="document-nav" aria-label={archive.adjacent}>
        {previous && <Link className="document-nav-link" href={previous.href} prefetch={false}><span>← {archive.earlier}</span>{previous.title[lang]}</Link>}
        {next && <Link className="document-nav-link next" href={next.href} prefetch={false}><span>{archive.later} →</span>{next.title[lang]}</Link>}
      </nav>
      {related.length > 0 && (
        <section className="related">
          <h2>{archive.related.replace('{category}', explorer.categories[category])}</h2>
          <ul>{related.map(entry => <li key={entry.href}><Link href={entry.href} prefetch={false}>{entry.title[lang]}</Link> <span className="related-date">{entry.date}</span></li>)}</ul>
        </section>
      )}
    </>
  )
}
