'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { LanguageSwitcher, skillCopy, useLocale } from '@/lib/locale'
import type { ExplorerCatalog, Language } from '@/lib/types'
import type { Interval, NotePeriod } from '@/lib/note-activity'
import { filterNotes } from '@/lib/note-filters'
import { MultiFilter } from './multi-filter'
import { ChartIcon, NoteActivity } from './note-activity'
import {
  backEntry,
  entryFor,
  forwardEntry,
  getHistoryServerSnapshot,
  getHistorySnapshot,
  getProgressServerSnapshot,
  getProgressSnapshot,
  pushHistory,
  rememberReading,
  resolveNoteId,
  setHistory,
  stepHistory,
  subscribeReading,
} from '@/lib/reading-session'

function LoadingBody({ kind }: { kind: 'loadingNote' | 'loadingSkill' }) {
  const { t } = useLocale()
  return <p className="note-load-state">{t.explorer[kind]}</p>
}

const NoteBody = dynamic(() => import('./note-body').then(module => module.NoteBody), {
  loading: () => <LoadingBody kind="loadingNote" />,
})
// Kept dynamic alongside NoteBody: a static import would pull react-markdown and its remark
// pipeline into the explorer's initial bundle, where nothing needs them until a body is opened.
const SkillBody = dynamic(() => import('./skill-body').then(module => module.SkillBody), {
  loading: () => <LoadingBody kind="loadingSkill" />,
})

const NOTE_CLASSES = ['architecture', 'bug-fix', 'feature', 'process', 'simplification', 'testing'] as const
const INITIAL_BATCH = 80

// Read shareable chart settings after hydration so the static export still contains the timeline.
function subscribeView(listener: () => void) {
  window.addEventListener('popstate', listener)
  window.addEventListener('atlas:view', listener)
  return () => {
    window.removeEventListener('popstate', listener)
    window.removeEventListener('atlas:view', listener)
  }
}

function updateView(key: 'category' | 'interval', value: string) {
  const url = new URL(window.location.href)
  if (value) url.searchParams.set(key, value)
  else url.searchParams.delete(key)
  window.history.replaceState(null, '', url)
  window.dispatchEvent(new Event('atlas:view'))
}

function setCategories(next: Set<string>) {
  updateView('category', next.size === NOTE_CLASSES.length ? '' : [...next].join(','))
}

function parseView(search: string) {
  const params = new URLSearchParams(search)
  const requested = params.get('category')?.split(',')
  const valid = NOTE_CLASSES.filter(category => requested?.includes(category))
  const unit = params.get('interval')
  const interval: Interval = unit === 'week' || unit === 'day' ? unit : 'month'
  return { categories: new Set<string>(valid.length ? valid : NOTE_CLASSES), interval }
}

interface ExplorerProps {
  catalog: ExplorerCatalog
  children: ReactNode
}

interface NoteTarget {
  id: string
  language: Language
}

function toggleSet<T>(source: Set<T>, value: T) {
  const next = new Set(source)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

export function Explorer({ catalog, children }: ExplorerProps) {
  const { lang, t } = useLocale()
  const copy = t.explorer
  const pathname = usePathname()
  const activeTab = pathname === '/explore/prs' ? 'prs' : pathname === '/explore/skills' ? 'skills' : 'notes'
  const [lastNotesSearch, setLastNotesSearch] = useState('')
  const [skillSearch, setSkillSearch] = useState('')
  const [skillGroup, setSkillGroup] = useState('all')
  const [openSkills, setOpenSkills] = useState<Set<string>>(() => new Set())
  const [noteSearch, setNoteSearch] = useState('')
  const [statuses, setStatuses] = useState(() => new Set<string>())
  const [lifecycles, setLifecycles] = useState(() => new Set<string>())
  const search = useSyncExternalStore(subscribeView, () => window.location.search, () => '')
  const { categories, interval } = useMemo(() => parseView(search), [search])
  const notesParams = new URLSearchParams(activeTab === 'notes' ? search : lastNotesSearch)
  notesParams.set('lang', lang)
  const [showChart, setShowChart] = useState(false)
  const [grouped, setGrouped] = useState(false)
  const chartRef = useRef<HTMLDivElement>(null)
  const [period, setPeriod] = useState<NotePeriod | null>(null)
  const [newestFirst, setNewestFirst] = useState(false)
  const [languageOverrides, setLanguageOverrides] = useState<Record<string, Language>>({})
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH)
  const [pendingTarget, setPendingTarget] = useState<string | null>(null)
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null)
  const [resumeDismissed, setResumeDismissed] = useState(false)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // The reading session lives in localStorage. The server snapshot stays empty and the browser
  // swaps in the stored one right after hydration, so the two renders never disagree.
  const progress = useSyncExternalStore(subscribeReading, getProgressSnapshot, getProgressServerSnapshot)
  const history = useSyncExternalStore(subscribeReading, getHistorySnapshot, getHistoryServerSnapshot)

  const resumeNote = useMemo(() => {
    if (!progress || resumeDismissed) return null
    const id = resolveNoteId(progress, catalog.notes)
    return id ? catalog.notes.find(note => note.id === id) ?? null : null
  }, [catalog.notes, progress, resumeDismissed])

  const skillGroups = useMemo(() => [...new Set(catalog.skills.map(skill => skill.group))], [catalog.skills])
  const groupLabels: Record<string, string> = copy.skillGroups
  const visibleSkills = useMemo(() => {
    const query = skillSearch.trim().toLowerCase()
    const steps: Record<string, string> = copy.workflow
    return catalog.skills.flatMap(skill => {
      if (skillGroup !== 'all' && skill.group !== skillGroup) return []
      const localized = skillCopy(skill, lang)
      const workflow = skill.workflow.map(step => steps[step] ?? step)
      const fields = [skill.name, skill.title, skill.description, ...skill.workflow, localized.title, localized.description, ...workflow]
      if (query && !fields.join(' ').toLowerCase().includes(query)) return []
      return [{ ...localized, workflow }]
    })
  }, [catalog.skills, copy.workflow, lang, skillGroup, skillSearch])

  const matchedNotes = useMemo(() => filterNotes(catalog.notes, {
    search: noteSearch, categories, statuses, lifecycles,
  }), [catalog.notes, categories, lifecycles, noteSearch, statuses])

  // Selecting a bar only narrows the timeline. Keep the other bars available for comparison.
  const visibleNotes = useMemo(() => {
    const notes = period
      ? matchedNotes.filter(note => note.date >= period.start && note.date <= period.end)
      : matchedNotes
    return newestFirst ? [...notes].reverse() : notes
  }, [matchedNotes, newestFirst, period])

  const notePathIndex = useMemo(() => Object.fromEntries(catalog.notes.flatMap(note => [
    [note.sourcePath, { id: note.id, language: 'en' as const }],
    [note.sourcePath.replace(/\.md$/, '.zh.md'), { id: note.id, language: 'zh' as const }],
  ])), [catalog.notes])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || visibleCount >= visibleNotes.length) return
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) setVisibleCount(count => Math.min(count + INITIAL_BATCH, visibleNotes.length))
    }, { rootMargin: '700px' })
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [activeTab, visibleCount, visibleNotes.length])

  useEffect(() => {
    if (!pendingTarget) return
    const index = visibleNotes.findIndex(note => note.id === pendingTarget)
    if (index < 0) return
    if (index >= visibleCount) return
    let settleFrame = 0
    const startedAt = performance.now()
    const frame = requestAnimationFrame(() => {
      const target = [...document.querySelectorAll<HTMLElement>('[data-note-id]')].find(element => element.dataset.noteId === pendingTarget)
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const settle = () => {
          const bounds = target.getBoundingClientRect()
          const centerDistance = Math.abs((bounds.top + bounds.bottom) / 2 - window.innerHeight / 2)
          if (centerDistance < 140 || performance.now() - startedAt > 1400) {
            target.scrollIntoView({ block: 'center' })
            setHighlightedNoteId(pendingTarget)
            setPendingTarget(null)
            return
          }
          settleFrame = requestAnimationFrame(settle)
        }
        settleFrame = requestAnimationFrame(settle)
      }
    })
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(settleFrame)
    }
  }, [pendingTarget, visibleCount, visibleNotes])

  useEffect(() => {
    if (!highlightedNoteId) return
    const timeout = window.setTimeout(() => setHighlightedNoteId(null), 3200)
    return () => window.clearTimeout(timeout)
  }, [highlightedNoteId])

  useEffect(() => {
    if (!focusedNoteId || pendingTarget || highlightedNoteId === focusedNoteId) return
    let observer: IntersectionObserver | undefined
    const frame = requestAnimationFrame(() => {
      const target = [...document.querySelectorAll<HTMLElement>('[data-note-id]')].find(element => element.dataset.noteId === focusedNoteId)
      if (!target) return
      let hasIntersected = false
      observer = new IntersectionObserver(entries => {
        if (entries[0]?.isIntersecting) {
          hasIntersected = true
          return
        }
        if (hasIntersected) setFocusedNoteId(current => current === focusedNoteId ? null : current)
      })
      observer.observe(target)
    })
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [focusedNoteId, highlightedNoteId, pendingTarget, visibleCount])

  function languageFor(noteId: string) {
    return languageOverrides[noteId] || lang
  }

  function revealNote(note: ExplorerCatalog['notes'][number], language: Language) {
    const ordered = newestFirst ? [...catalog.notes].reverse() : catalog.notes
    const nextCategories = new Set(categories).add(note.category)
    const revealed = ordered.filter(candidate => nextCategories.has(candidate.category))
    setNoteSearch('')
    setStatuses(new Set())
    setLifecycles(new Set())
    setPeriod(null)
    setCategories(nextCategories)
    setFocusedNoteId(null)
    setLanguageOverrides(current => ({ ...current, [note.id]: language }))
    setVisibleCount(Math.max(INITIAL_BATCH, revealed.findIndex(candidate => candidate.id === note.id) + 1))
    setPendingTarget(note.id)
  }

  function rememberNote(note: ExplorerCatalog['notes'][number], language: Language) {
    rememberReading(note, language, catalog.sourceRevision)
  }

  function recordPath(note: ExplorerCatalog['notes'][number], language: Language) {
    setHistory(pushHistory(history, entryFor(note, language)))
  }

  /** A deliberate move to a Note: reveal it, remember it as the reading position, and record the path. */
  function openNote(target: NoteTarget) {
    const note = catalog.notes.find(candidate => candidate.id === target.id)
    if (!note) return
    revealNote(note, target.language)
    recordPath(note, target.language)
    rememberNote(note, target.language)
  }

  /** Opening a Note where it sits in the timeline rather than jumping to it. */
  function toggleNote(note: ExplorerCatalog['notes'][number]) {
    if (focusedNoteId === note.id) {
      setFocusedNoteId(null)
      return
    }
    const language = languageFor(note.id)
    setFocusedNoteId(note.id)
    recordPath(note, language)
    rememberNote(note, language)
  }

  function stepTo(direction: -1 | 1) {
    const stepped = stepHistory(history, direction, entry => resolveNoteId(entry, catalog.notes) !== null)
    if (!stepped.entry) return
    const id = resolveNoteId(stepped.entry, catalog.notes)
    const note = catalog.notes.find(candidate => candidate.id === id)
    if (!note) return
    setHistory(stepped.state)
    revealNote(note, stepped.entry.language)
    rememberNote(note, stepped.entry.language)
  }

  function resumeReading() {
    if (!resumeNote || !progress) return
    setResumeDismissed(true)
    openNote({ id: resumeNote.id, language: progress.language })
  }

  const previous = backEntry(history)
  const next = forwardEntry(history)

  function setOrder(reverse: boolean) {
    setNewestFirst(reverse)
    setVisibleCount(INITIAL_BATCH)
    setFocusedNoteId(null)
  }

  function selectPeriod(nextPeriod: NotePeriod | null) {
    setPeriod(nextPeriod)
    setVisibleCount(INITIAL_BATCH)
    setFocusedNoteId(null)
    setPendingTarget(null)
  }

  const allCategories = categories.size === NOTE_CLASSES.length

  function toggleChart() {
    setShowChart(!showChart)
    if (showChart) return
    // A sticky toolbar can open the chart from far down the timeline.
    requestAnimationFrame(() => {
      const chart = chartRef.current
      if (!chart) return
      const toolbarHeight = chart.previousElementSibling?.clientHeight ?? 0
      const { top, bottom } = chart.getBoundingClientRect()
      if (top < toolbarHeight || bottom > window.innerHeight) {
        window.scrollBy({ top: top - toolbarHeight })
      }
    })
  }

  function filterCategory(category?: string) {
    if (!category) setCategories(new Set(NOTE_CLASSES))
    else setCategories(allCategories ? new Set([category]) : toggleSet(categories, category))
    selectPeriod(null)
  }

  return (
    <>
      <div className="progress" aria-hidden="true" />
      <header className="shell topbar">
        <div className="brand"><b>DSH</b> / Atlas</div>
        <nav className="tabs" aria-label={copy.views}>
          <Link className={`tab ${activeTab === 'notes' ? 'active' : ''}`} aria-current={activeTab === 'notes' ? 'page' : undefined}
            href={`/explore/notes?${notesParams}`}>{copy.notes}</Link>
          <Link className={`tab ${activeTab === 'skills' ? 'active' : ''}`} aria-current={activeTab === 'skills' ? 'page' : undefined}
            href={`/explore/skills?lang=${lang}`} onNavigate={() => { if (activeTab === 'notes') setLastNotesSearch(search) }}>{copy.skills}</Link>
          <Link className={`tab ${activeTab === 'prs' ? 'active' : ''}`} aria-current={activeTab === 'prs' ? 'page' : undefined}
            href={`/explore/prs?lang=${lang}`} prefetch={false}
            onNavigate={() => { if (activeTab === 'notes') setLastNotesSearch(search) }}>{copy.prs}</Link>
        </nav>
        <div className="repo-links"><a className="repo-link" href="https://github.com/iyidgnaw/dsh-atlas" target="_blank" rel="noreferrer">{copy.repo}</a><a className="repo-link" href={`${catalog.sourceRepository}/tree/${catalog.sourceRevision}`} target="_blank" rel="noreferrer">{copy.tracking} {catalog.sourceBranch} @ {catalog.sourceRevision.slice(0, 10)}</a></div>
        <LanguageSwitcher onChange={() => setLanguageOverrides({})} />
      </header>

      <main>
        {children}
        {activeTab !== 'prs' && <header className="shell site-hero">
          <div className="eyebrow">{copy.eyebrow}</div>
          <h1>DeepSeek Harness Atlas</h1>
          <p className="tagline">{copy.tagline}</p>
          <p className="learn">{copy.learn.replace('{notes}', String(catalog.notes.length)).replace('{skills}', String(catalog.skills.length))}<a href={catalog.sourceRepository} target="_blank" rel="noreferrer">{catalog.sourceRepository}</a>{copy.revision.replace('{branch}', catalog.sourceBranch).replace('{revision}', catalog.sourceRevision.slice(0, 12))}</p>
        </header>}

        {activeTab === 'skills' && (
          <section>
            <div className="shell section-intro">
              <h2>{copy.skillTitle}</h2>
              <p>{copy.skillDescription}</p>
              <div className="metrics"><span className="metric"><b>{catalog.skills.length}</b> {copy.skills}</span></div>
            </div>
            <div className="toolbar"><div className="shell controls">
              <input className="control search" type="search" value={skillSearch} onChange={event => setSkillSearch(event.target.value)} placeholder={copy.skillSearch} aria-label={copy.skillSearchLabel} />
              <select className="control" value={skillGroup} onChange={event => setSkillGroup(event.target.value)} aria-label={copy.skillGroup}>
                <option value="all">{copy.allGroups}</option>
                {skillGroups.map(group => <option key={group} value={group}>{groupLabels[group] ?? group}</option>)}
              </select>
              <span className="count">{visibleSkills.length} / {catalog.skills.length}</span>
            </div></div>
            {!visibleSkills.length && <div className="shell empty">{copy.noSkills}</div>}
            <div className="shell skills-grid">
              {visibleSkills.map(skill => {
                const open = openSkills.has(skill.id)
                return <article className={`skill-card ${open ? 'open' : ''}`} key={skill.id}>
                  <div className="skill-main">
                    <div className="skill-id">{skill.name}</div>
                    <h3><Link className="permalink-title" href={`/skills/${skill.name}?lang=${lang}`} prefetch={false}>{skill.title}</Link></h3>
                    <p className="description">{skill.description}</p>
                    <div className="flow">{skill.workflow.map((step, index) => <div className="flow-step" data-step={index + 1} key={step}>{step}</div>)}</div>
                  </div>
                  <button className="disclose" type="button" aria-expanded={open} onClick={() => setOpenSkills(current => toggleSet(current, skill.id))}>{open ? copy.closeSkill : copy.readSkill}</button>
                  {open && <div className="skill-source"><div className="source-path"><a href={`${catalog.sourceRepository}/blob/${catalog.sourceRevision}/${skill.sourcePath}`} target="_blank" rel="noreferrer">{skill.sourcePath}</a></div><div className="markdown"><SkillBody bodyPath={skill.bodyPath} /></div></div>}
                </article>
              })}
            </div>
          </section>
        )}
        {activeTab === 'notes' && (
          <section>
            <div className="shell section-intro">
              <h2>{copy.timeline}</h2>
              <p>{copy.timelineDescription}</p>
              <div className="metrics">
                <span className="metric"><b>{catalog.notes.length}</b> {copy.bilingual}</span>
                <span className="metric"><b>{catalog.notes.filter(note => note.status === 'implemented').length}</b> {copy.status.options.implemented}</span>
                <span className="metric"><b>{catalog.notes.filter(note => note.status === 'rejected').length}</b> {copy.status.options.rejected}</span>
                <span className="metric"><b>{catalog.notes.filter(note => note.status === 'proposed').length}</b> {copy.status.options.proposed}</span>
              </div>
            </div>
            {resumeNote && progress && <div className="shell"><div className="resume-bar">
              <button className="resume-jump" type="button" onClick={resumeReading}>
                <span className="resume-eyebrow">{copy.resume}</span>
                <span className="resume-title">{resumeNote.title[progress.language]}</span>
                <span className="resume-meta">{resumeNote.date} · {copy.categories[resumeNote.category]}</span>
                <span className="resume-arrow" aria-hidden="true">→</span>
              </button>
              <button className="resume-dismiss" type="button" aria-label={copy.dismissResume} title={copy.dismiss} onClick={() => setResumeDismissed(true)}>×</button>
            </div></div>}
            <div className="toolbar" id="activity"><div className="shell">
              <div className="timeline-controls">
                <input className="control search" type="search" value={noteSearch} onChange={event => { setNoteSearch(event.target.value); selectPeriod(null) }} placeholder={copy.noteSearch} aria-label={copy.noteSearchLabel} />
                <MultiFilter kind="status" selected={statuses} onChange={next => { setStatuses(next); selectPeriod(null) }} />
                <MultiFilter kind="lifecycle" selected={lifecycles} onChange={next => { setLifecycles(next); selectPeriod(null) }} />
                <div className="segmented" role="group" aria-label={copy.order}>
                  <button className={newestFirst ? '' : 'active'} type="button" aria-pressed={!newestFirst} onClick={() => setOrder(false)}>{copy.oldest}</button>
                  <button className={newestFirst ? 'active' : ''} type="button" aria-pressed={newestFirst} onClick={() => setOrder(true)}>{copy.newest}</button>
                </div>
                <span className="count">{visibleNotes.length} / {catalog.notes.length}</span>
                <div className="segmented chart-toggle">
                  <button type="button" className={showChart ? 'active' : ''} aria-controls="note-activity-chart" aria-expanded={showChart} onClick={toggleChart}>
                    <ChartIcon />
                    {showChart ? copy.hideChart : copy.showChart}
                  </button>
                </div>
              </div>
              <div className="tag-filters" aria-label={copy.categoryLabel}>
                <button className="tag-filter" type="button" aria-pressed={allCategories} onClick={() => filterCategory()}>{copy.all}</button>
                {NOTE_CLASSES.map(category => <button className="tag-filter" key={category} type="button" aria-pressed={!allCategories && categories.has(category)} onClick={() => filterCategory(category)}>{copy.categories[category]}</button>)}
                {period && <button className="tag-filter clear-period" type="button" onClick={() => selectPeriod(null)} title={copy.clearDate}>
                  {period.start}{period.end !== period.start && ` – ${period.end}`} ×
                </button>}
              </div>
            </div></div>
            <div id="note-activity-chart" ref={chartRef} hidden={!showChart}>
              {showChart && catalog.notes.length > 0 && <NoteActivity
                notes={matchedNotes}
                newestFirst={newestFirst}
                firstDate={catalog.notes[0].date}
                lastDate={catalog.notes[catalog.notes.length - 1].date}
                categories={categories}
                grouped={grouped}
                onGrouped={setGrouped}
                interval={interval}
                onInterval={unit => { updateView('interval', unit === 'month' ? '' : unit); selectPeriod(null) }}
                selected={period}
                onSelect={selectPeriod}
              />}
            </div>
            <div className="timeline-region" onClick={event => { if (focusedNoteId && !(event.target as Element).closest('.note-card')) setFocusedNoteId(null) }}>
              <div className="shell">
                <div className="legend"><span><i className="implemented" />{copy.implementedLegend}</span><span><i className="rejected" />{copy.status.options.rejected}</span><span><i className="proposed" />{copy.status.options.proposed}</span></div>
                <div className={`timeline ${focusedNoteId ? `focused focus-${visibleNotes.findIndex(note => note.id === focusedNoteId) % 2 ? 'right' : 'left'}` : ''}`}>
                  {visibleNotes.slice(0, visibleCount).map((note, index) => <TimelineNote key={note.id} note={note} index={index} previousDate={visibleNotes[index - 1]?.date} language={languageFor(note.id)} open={focusedNoteId === note.id} highlighted={highlightedNoteId === note.id} sourceRepository={catalog.sourceRepository} sourceRevision={catalog.sourceRevision} notePathIndex={notePathIndex} onNavigate={openNote} onToggle={() => toggleNote(note)} onLanguage={() => setLanguageOverrides(current => ({ ...current, [note.id]: languageFor(note.id) === 'en' ? 'zh' : 'en' }))} />)}
                  {visibleCount < visibleNotes.length && <div className="sentinel" ref={sentinelRef}>{copy.moreNotes}</div>}
                </div>
                {!visibleNotes.length && <div className="empty">{copy.noNotes}</div>}
              </div>
            </div>
          </section>
        )}
      </main>
      {activeTab === 'notes' && (previous || next) && <div className="history-control" aria-label={copy.history}>
        <button className="history-step" type="button" disabled={!previous} aria-label={copy.prevNote} title={previous ? copy.backTo.replace('{title}', previous.title) : copy.historyStart} onClick={() => stepTo(-1)}>
          <span className="history-arrow" aria-hidden="true">‹</span>
          {previous && <span className="history-label">{previous.title}</span>}
        </button>
        <button className="history-step forward" type="button" disabled={!next} aria-label={copy.nextNote} title={next ? copy.forwardTo.replace('{title}', next.title) : copy.historyEnd} onClick={() => stepTo(1)}>
          <span className="history-arrow" aria-hidden="true">›</span>
        </button>
      </div>}
      <button className="top-button" type="button" aria-label={copy.top} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>
      <footer className="footer"><div className="shell"><Link href={`/notes?lang=${lang}`}>{copy.allNotes.replace('{count}', String(catalog.notes.length))}</Link> · <Link href={`/skills?lang=${lang}`}>{copy.allSkills.replace('{count}', String(catalog.skills.length))}</Link> · {copy.source} · <a href={catalog.sourceRepository} target="_blank" rel="noreferrer">{catalog.sourceRepository}</a></div></footer>
    </>
  )
}

interface TimelineNoteProps {
  note: ExplorerCatalog['notes'][number]
  index: number
  previousDate?: string
  language: Language
  open: boolean
  highlighted: boolean
  sourceRepository: string
  sourceRevision: string
  notePathIndex: Record<string, NoteTarget>
  onNavigate: (target: NoteTarget) => void
  onToggle: () => void
  onLanguage: () => void
}

function TimelineNote({ note, index, previousDate, language, open, highlighted, sourceRepository, sourceRevision, notePathIndex, onNavigate, onToggle, onLanguage }: TimelineNoteProps) {
  const { lang, t } = useLocale()
  const copy = t.explorer
  const warnings: Record<string, string> = copy.warnings
  const sourcePath = language === 'zh' ? note.sourcePath.replace(/\.md$/, '.zh.md') : note.sourcePath
  const permalink = `/notes/${note.id}?lang=${lang}`
  return <>
    {note.date !== previousDate && <div className="date-row"><span>{note.date}</span></div>}
    <article className={`timeline-item ${index % 2 ? 'right' : 'left'} ${open ? 'focused' : ''} ${highlighted ? 'destination-highlight' : ''}`} data-status={note.status} data-category={note.category} data-note-id={note.id}>
      <span className="pin" aria-hidden="true" />
      <div className={`note-card ${open ? 'open' : ''}`}>
        <div className="note-head">
          <button className="note-open" type="button" aria-expanded={open} onClick={onToggle}>
            <span className="note-meta"><span>{note.date}</span><span className="badge status">{copy.status.options[note.status]}</span><span className="badge category">{copy.categories[note.category]}</span>{note.archived && <span className="badge">{copy.lifecycle.options.archived}</span>}{note.sourceWarnings.length > 0 && <span className="badge warning">{copy.sourceFormat}</span>}</span>
            <h3 className="note-title" lang={language}>{note.title[language]}</h3>
            <p className="note-summary" lang={language}>{note.summary[language] || note.statusLine[language]}</p>
          </button>
          <div className="card-actions">
            <Link className="mini-button permalink" href={permalink} prefetch={false} aria-label={copy.openPage.replace('{title}', note.title[language])} title={copy.openNote}>↗</Link>
            <button className="mini-button" type="button" onClick={onLanguage} aria-label={language === 'en' ? copy.readZh : copy.readEn}>{language === 'en' ? '中文' : 'EN'}</button>
            <button className="expand-button" type="button" aria-label={open ? copy.collapseNote : copy.expandNote} onClick={onToggle}>＋</button>
          </div>
        </div>
        {open && <div className="note-detail">
          <div className="source-path"><a href={`${sourceRepository}/blob/${sourceRevision}/${sourcePath}`} target="_blank" rel="noreferrer">{sourcePath}</a> · <Link href={permalink} prefetch={false}>{copy.permalink}</Link></div>
          {note.sourceWarnings.length > 0 && <p className="source-warning">{copy.sourceCompatibility} · {note.sourceWarnings.map(warning => warnings[warning] ?? warning).join(copy.separator)}</p>}
          <NoteBody bodyPath={note.bodyPath} language={language} sourcePath={sourcePath} sourceRepository={sourceRepository} sourceRevision={sourceRevision} notePathIndex={notePathIndex} onNavigate={onNavigate} />
        </div>}
      </div>
    </article>
  </>
}
