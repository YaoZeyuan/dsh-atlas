import type { NoteMetadata } from './types'

interface NoteFilters {
  search: string
  categories: ReadonlySet<string>
  statuses: ReadonlySet<string>
  lifecycles: ReadonlySet<string>
}

type FilterableNote = Pick<NoteMetadata, 'title' | 'summary' | 'category' | 'status' | 'lifecycle'>

export function filterNotes<T extends FilterableNote>(notes: readonly T[], options: NoteFilters): T[] {
  const { categories, statuses, lifecycles } = options
  const query = options.search.trim().toLowerCase()
  return notes.filter(note => (
    categories.has(note.category) &&
    (!statuses.size || statuses.has(note.status)) &&
    (!lifecycles.size || lifecycles.has(note.lifecycle)) &&
    (!query || `${note.title.en} ${note.title.zh} ${note.summary.en} ${note.summary.zh}`.toLowerCase().includes(query))
  ))
}
