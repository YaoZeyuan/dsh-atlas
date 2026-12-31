import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { JsonLd, PageFrame } from '@/app/_components/page-frame'
import { RenderedMarkdown } from '@/app/_components/rendered-markdown'
import { getCatalog, getNote, getNoteBody, getNotePathIndex, noteHref } from '@/lib/catalog'
import { absoluteUrl, isPublicSite, metaDescription, siteName } from '@/lib/site'
import type { NoteMetadata } from '@/lib/types'

import { NoteBodies, NoteHeading, NoteNavigation } from '../note-locale'

export const dynamicParams = false

interface NotePageProps {
  params: Promise<{ slug: string[] }>
}

export async function generateStaticParams() {
  const catalog = await getCatalog()
  return catalog.notes.map(note => ({ slug: note.id.split('/') }))
}

function summaryOf(note: NoteMetadata) {
  return note.summary.en || note.statusLine.en || note.title.en
}

export async function generateMetadata({ params }: NotePageProps): Promise<Metadata> {
  const { slug } = await params
  const note = await getNote(slug.join('/'))
  if (!note) return {}
  const description = metaDescription(summaryOf(note))
  const pathname = noteHref(note.id)
  return {
    title: note.title.en,
    description,
    keywords: ['DeepSeek Harness', 'Agent Note', note.category, note.status, note.archived ? 'archived decision' : 'active decision'],
    alternates: isPublicSite ? { canonical: pathname } : undefined,
    openGraph: {
      type: 'article',
      title: note.title.en,
      description,
      siteName,
      locale: 'en_US',
      alternateLocale: 'zh_CN',
      url: isPublicSite ? pathname : undefined,
      publishedTime: note.date,
      modifiedTime: note.archivedDate || note.date,
      tags: [note.category, note.status, note.lifecycle],
    },
    twitter: { card: 'summary_large_image', title: note.title.en, description },
  }
}

export default async function NotePage({ params }: NotePageProps) {
  const { slug } = await params
  const id = slug.join('/')
  const [catalog, note, notePathIndex] = await Promise.all([getCatalog(), getNote(id), getNotePathIndex()])
  if (!note) notFound()

  const body = await getNoteBody(note.bodyPath)
  const position = catalog.notes.findIndex(entry => entry.id === note.id)
  const previous = catalog.notes[position - 1]
  const next = catalog.notes[position + 1]
  const related = catalog.notes.filter(entry => entry.category === note.category && entry.id !== note.id).slice(-6).reverse()
  const linkTo = (entry: NoteMetadata) => ({ href: noteHref(entry.id), title: entry.title })
  const renderBody = (language: 'en' | 'zh') => (
    <section key={language} className="document-body" lang={language === 'en' ? 'en' : 'zh-Hans'}>
      <h2 className="language-rule">{language === 'en' ? 'English' : '中文'}</h2>
      <RenderedMarkdown
        sourcePath={language === 'en' ? note.sourcePath : note.sourcePath.replace(/\.md$/, '.zh.md')}
        sourceRepository={catalog.sourceRepository}
        sourceRevision={catalog.sourceRevision}
        notePathIndex={notePathIndex}
      >
        {body.content[language]}
      </RenderedMarkdown>
    </section>
  )

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': absoluteUrl(noteHref(note.id)),
        headline: note.title.en,
        alternativeHeadline: note.title.zh,
        description: summaryOf(note),
        datePublished: note.date,
        dateModified: note.archivedDate || note.date,
        inLanguage: ['en', 'zh-CN'],
        articleSection: note.category,
        keywords: [note.category, note.status, note.lifecycle].join(', '),
        isPartOf: { '@type': 'WebSite', name: siteName, url: absoluteUrl('/') },
        mainEntityOfPage: absoluteUrl(noteHref(note.id)),
        about: { '@type': 'SoftwareSourceCode', name: 'DeepSeek Harness', codeRepository: catalog.sourceRepository },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: siteName, item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: 'Agent Notes', item: absoluteUrl('/notes') },
          { '@type': 'ListItem', position: 3, name: note.title.en, item: absoluteUrl(noteHref(note.id)) },
        ],
      },
    ],
  }

  return (
    <>
      <JsonLd data={structuredData} />
      <PageFrame active="notes" sourceRepository={catalog.sourceRepository} sourceBranch={catalog.sourceBranch} sourceRevision={catalog.sourceRevision} noteCount={catalog.notes.length}>
        <article className="shell document" data-status={note.status} data-category={note.category}>
          <NoteHeading
            title={note.title}
            date={note.date}
            status={note.status}
            category={note.category}
            archivedDate={note.archived ? note.archivedDate : undefined}
            summary={{ en: summaryOf(note), zh: note.summary.zh || note.statusLine.zh || note.title.zh }}
            sourcePath={note.sourcePath}
            sourceLink={`${catalog.sourceRepository}/blob/${catalog.sourceRevision}`}
            sourceWarnings={note.sourceWarnings}
          />
          <NoteBodies en={renderBody('en')} zh={renderBody('zh')} />
          <NoteNavigation
            previous={previous && linkTo(previous)}
            next={next && linkTo(next)}
            related={related.map(entry => ({ ...linkTo(entry), date: entry.date }))}
            category={note.category}
          />
        </article>
      </PageFrame>
    </>
  )
}
