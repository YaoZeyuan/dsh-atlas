import type { ReactNode } from 'react'

import { Explorer } from '@/app/_components/explorer'
import { getCatalog } from '@/lib/catalog'
import type { ExplorerCatalog } from '@/lib/types'

// Keep the explorer mounted so switching views preserves filters and reading state.
export default async function ExplorerLayout({ children }: { children: ReactNode }) {
  const catalog = await getCatalog()
  const explorerCatalog: ExplorerCatalog = {
    sourceRepository: catalog.sourceRepository,
    sourceBranch: catalog.sourceBranch,
    sourceRevision: catalog.sourceRevision,
    skills: catalog.skills.map(skill => ({ id: skill.id, name: skill.name, group: skill.group, title: skill.title, workflow: skill.workflow, description: skill.description, sourcePath: skill.sourcePath, bodyPath: skill.bodyPath })),
    notes: catalog.notes.map(note => ({ id: note.id, date: note.date, lifecycle: note.lifecycle, category: note.category, status: note.status, archived: note.archived, sourcePath: note.sourcePath, title: note.title, statusLine: note.statusLine, summary: note.summary, sourceWarnings: note.sourceWarnings, bodyPath: note.bodyPath })),
  }

  return (
    <>
      {children}
      <Explorer catalog={explorerCatalog} />
    </>
  )
}
