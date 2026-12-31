import type { ReactNode } from 'react'

import { ArchiveFooter, ArchiveHeader } from './archive-locale'

interface PageFrameProps {
  active: 'notes' | 'skills'
  sourceRepository: string
  sourceBranch: string
  sourceRevision: string
  noteCount: number
  children: ReactNode
}

/** Static chrome for the crawlable Note and Skill routes, mirroring the explorer's topbar and footer. */
export function PageFrame({ active, sourceRepository, sourceBranch, sourceRevision, noteCount, children }: PageFrameProps) {
  return (
    <>
      <ArchiveHeader active={active} sourceRepository={sourceRepository} sourceBranch={sourceBranch} sourceRevision={sourceRevision} />
      <main>{children}</main>
      <ArchiveFooter sourceRepository={sourceRepository} noteCount={noteCount} />
    </>
  )
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }} />
}
