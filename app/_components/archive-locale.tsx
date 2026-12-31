'use client'

import Link from 'next/link'

import { LanguageSwitcher, useLocale } from '@/lib/locale'
import { siteRepository } from '@/lib/site'

type Section = 'notes' | 'skills'

export function ArchiveHeader({ active, sourceRepository, sourceBranch, sourceRevision }: {
  active: Section
  sourceRepository: string
  sourceBranch: string
  sourceRevision: string
}) {
  const { t: { explorer } } = useLocale()
  return (
    <header className="shell topbar">
      <Link className="brand" href="/"><b>DSH</b> / Atlas</Link>
      <nav className="tabs" aria-label={explorer.views}>
        <Link className={`tab ${active === 'notes' ? 'active' : ''}`} href="/notes">{explorer.notes}</Link>
        <Link className={`tab ${active === 'skills' ? 'active' : ''}`} href="/skills">{explorer.skills}</Link>
        <Link className="tab" prefetch={false} href="/explore/prs">{explorer.prs}</Link>
      </nav>
      <div className="repo-links">
        <a className="repo-link" href={siteRepository} target="_blank" rel="noreferrer">{explorer.repo}</a>
        <a className="repo-link" href={`${sourceRepository}/tree/${sourceRevision}`} target="_blank" rel="noreferrer">{explorer.tracking} {sourceBranch} @ {sourceRevision.slice(0, 10)}</a>
      </div>
      <LanguageSwitcher />
    </header>
  )
}

export function ArchiveFooter({ sourceRepository, noteCount }: { sourceRepository: string; noteCount: number }) {
  const { t: { archive } } = useLocale()
  return (
    <footer className="footer"><div className="shell">
      <Link href="/">{archive.timeline}</Link> · <Link href="/notes">{archive.allNotes}</Link> · <Link href="/skills">{archive.allSkills}</Link> · {archive.footer.replace('{count}', String(noteCount))} <a href={sourceRepository} target="_blank" rel="noreferrer">{sourceRepository}</a>
    </div></footer>
  )
}

export function Breadcrumbs({ section, title }: { section: Section; title?: string }) {
  const { t } = useLocale()
  const separator = <span className="breadcrumb-sep" aria-hidden="true">/</span>
  return (
    <nav className="breadcrumbs" aria-label={t.archive.breadcrumb}>
      <Link href="/">Atlas</Link>{separator}
      {title && <><Link href={`/${section}`}>{t.explorer[section]}</Link>{separator}</>}
      <span aria-current="page">{title || t.explorer[section]}</span>
    </nav>
  )
}
