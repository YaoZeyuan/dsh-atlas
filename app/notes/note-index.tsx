import Link from 'next/link'

import { JsonLd, PageFrame } from '@/app/_components/page-frame'
import { noteHref } from '@/lib/catalog'
import { notePageCount, notesForPage, notesIndexStructuredData, notesPerPage } from '@/lib/note-pages.mjs'
import { absoluteUrl, notesIndexDescription, siteName } from '@/lib/site'
import type { Catalog, NoteMetadata } from '@/lib/types'

import { MonthLabel, NotePages, NoteRow, NotesHeading } from './note-locale'

export function NotesIndex({ catalog, page }: { catalog: Catalog; page: number }) {
  const notes = notesForPage(catalog.notes, page, notesPerPage)
  const pages = notePageCount(catalog.notes, notesPerPage)
  const months = notes.reduce<Array<{ key: string; notes: NoteMetadata[] }>>((groups, note) => {
    const key = note.date.slice(0, 7)
    const current = groups.at(-1)
    if (current?.key === key) current.notes.push(note)
    else groups.push({ key, notes: [note] })
    return groups
  }, [])
  const counts = {
    implemented: catalog.notes.filter(note => note.status === 'implemented').length,
    proposed: catalog.notes.filter(note => note.status === 'proposed').length,
    rejected: catalog.notes.filter(note => note.status === 'rejected').length,
  }

  return (
    <>
      <JsonLd data={notesIndexStructuredData({ page, pageNoteCount: notes.length, siteName, description: notesIndexDescription, url: absoluteUrl })} />
      <PageFrame active="notes" sourceRepository={catalog.sourceRepository} sourceBranch={catalog.sourceBranch} sourceRevision={catalog.sourceRevision} noteCount={catalog.notes.length}>
        <NotesHeading total={catalog.notes.length} counts={counts} />
        <div className="shell index-list">
          {months.map(month => (
            <section key={month.key}>
              <h2 className="index-month"><MonthLabel month={month.key} /><span>{month.notes.length}</span></h2>
              <ul>{month.notes.map(note => (
                <li key={note.id} data-status={note.status} data-category={note.category}>
                  <Link href={noteHref(note.id)} prefetch={false}>
                    <span className="index-date">{note.date}</span>
                    <NoteRow title={note.title} status={note.status} category={note.category} />
                  </Link>
                </li>
              ))}</ul>
            </section>
          ))}
          <NotePages page={page} pages={pages} />
        </div>
      </PageFrame>
    </>
  )
}
