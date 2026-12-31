'use client'

import { useMemo, useRef, useState } from 'react'

import { useLocale } from '@/lib/locale'
import type { Interval, NotePeriod } from '@/lib/note-activity'
import type { PrRecord } from '@/lib/pr-stats.mjs'
import { OrderPicker, useTimelineOrder } from './timeline-order'
import { ChartIcon, NoteActivity } from './note-activity'
import styles from './pull-requests.module.css'

interface Snapshot {
  sourceRevision: string
  since: string
  through: string
  skipped: number
  records: PrRecord[]
}

const prTypes = ['feat', 'fix', 'refactor', 'docs', 'test', 'other'] as const
const commitTypes = [...prTypes, 'merge'] as const
type Category = typeof commitTypes[number]
type CommitRecord = Pick<PrRecord, 'date' | 'sha' | 'title'> & { category: Category; pr?: number }
type CommitSnapshot = Omit<Snapshot, 'skipped' | 'records'> & { records: CommitRecord[] }

function prNumber(row: PrRecord | CommitRecord) {
  return 'number' in row ? row.number : row.pr
}

const pageSize = 25
const num = (n: number) => n.toLocaleString('en-US')

export function PullRequests({ snapshot, repository }: { snapshot: Snapshot; repository: string }) {
  const { lang, t } = useLocale()
  const labels = t.pr
  const [commitMode, setCommitMode] = useState(false)
  const [commits, setCommits] = useState<CommitSnapshot | 'loading' | 'error' | null>(null)
  const [categories, setCategories] = useState(() => new Set<Category>(prTypes))
  const [query, setQuery] = useState('')
  const { newestFirst, setOrder } = useTimelineOrder()
  const [showChart, setShowChart] = useState(true)
  const [grouped, setGrouped] = useState(false)
  const [interval, setInterval] = useState<Interval>('month')
  const [period, setPeriod] = useState<NotePeriod | null>(null)
  const [page, setPage] = useState(1)
  const heading = useRef<HTMLHeadingElement>(null)
  const types = commitMode ? commitTypes : prTypes
  const data = commitMode ? (typeof commits === 'object' ? commits : null) : snapshot
  const searchLabel = commitMode ? labels.commitSearch : labels.search
  const all = categories.size === types.length
  const searching = query.trim().toLowerCase()
  const filtered = !all || !!searching || !!period

  const candidates = useMemo(() => new Set(snapshot.records.filter(row => row.kind === 'candidate').map(row => row.number)), [snapshot.records])
  const matches = useMemo(() => {
    if (!data) return []
    const exact = /^#(\d+)$/.exec(searching)
    return data.records.filter(row => {
      if (!categories.has(row.category)) return false
      if (!searching) return true
      const number = prNumber(row)
      if (exact) return number === Number(exact[1])
      return `${number ?? ''} ${row.title} ${row.sha}`.toLowerCase().includes(searching)
    })
  }, [data, categories, searching])
  const rows = useMemo(() => {
    const dated = period ? matches.filter(row => row.date >= period.start && row.date <= period.end) : matches
    return newestFirst ? [...dated].reverse() : dated
  }, [matches, period, newestFirst])
  const pages = Math.ceil(rows.length / pageSize)
  const offset = (page - 1) * pageSize
  const options = useMemo(() => Array.from({ length: pages }, (_, i) =>
    <option key={i} value={i + 1}>{i + 1} / {pages}</option>
  ), [pages])

  function selectPeriod(next: NotePeriod | null) {
    setPage(1)
    setPeriod(next)
  }

  async function loadCommits() {
    setCommits('loading')
    try {
      const response = await fetch('/data/commits.json', { cache: 'no-cache' })
      if (!response.ok) throw new Error('Commit history unavailable')
      const next: CommitSnapshot = await response.json()
      if (next.sourceRevision !== snapshot.sourceRevision || !next.since || !next.through || !Array.isArray(next.records)) {
        throw new Error('Incompatible commit history')
      }
      setCommits(next)
    } catch {
      setCommits('error')
    }
  }

  function switchMode(next: boolean) {
    if (next === commitMode) return
    setCommitMode(next)
    setCategories(new Set(next ? commitTypes : prTypes))
    if (!/^#\d+$/.test(query.trim())) setQuery('')
    selectPeriod(null)
    if (next && !commits) void loadCommits()
  }

  function filterCategory(key?: Category) {
    if (!key || (!all && categories.size === 1 && categories.has(key))) setCategories(new Set(types))
    else if (all) setCategories(new Set([key]))
    else setCategories(new Set(types.filter(type => type === key ? !categories.has(type) : categories.has(type))))
    selectPeriod(null)
  }

  function clearFilters() {
    setQuery('')
    filterCategory()
  }

  function jumpTo(next: number) {
    setPage(next)
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }

  return (
    <section className={styles.root} lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      <header className={`shell section-intro ${styles.intro}`}>
        <h1>{commitMode ? labels.commitTitle : labels.title}</h1>
        <p>{commitMode ? labels.commitIntro : labels.intro}</p>
      </header>
      <div className="toolbar"><div className="shell">
        <div className={styles.filters}>
          <input className="control search" type="search" value={query} placeholder={searchLabel} aria-label={searchLabel}
            onChange={event => { setQuery(event.target.value); selectPeriod(null) }} />
          <div className={`segmented ${styles.mode}`} role="group" aria-label={`${labels.prMode} / ${labels.commitMode}`}>
            <button type="button" className={!commitMode ? 'active' : ''} aria-pressed={!commitMode} onClick={() => switchMode(false)}>{labels.prMode}</button>
            <button type="button" className={commitMode ? 'active' : ''} aria-pressed={commitMode} onClick={() => switchMode(true)}>{labels.commitMode}</button>
          </div>
          <OrderPicker className={styles.order} newestFirst={newestFirst} setOrder={reverse => { setOrder(reverse); setPage(1) }} />
          <span className="count" aria-live="polite">{data && `${num(rows.length)} / ${num(data.records.length)}`}</span>
          <div className={`segmented ${styles.chartToggle}`}>
            <button type="button" className={showChart ? 'active' : ''} aria-controls="pr-chart" aria-expanded={showChart}
              onClick={() => setShowChart(!showChart)}><ChartIcon />{showChart ? labels.hideChart : labels.showChart}</button>
          </div>
        </div>
        <div className="tag-filters" role="group" aria-label={labels.categoryFilter}>
          <button className="tag-filter" type="button" aria-pressed={all} onClick={() => filterCategory()}>{labels.all}</button>
          {types.map(key => <button key={key} className="tag-filter" type="button"
            aria-pressed={!all && categories.has(key)} onClick={() => filterCategory(key)}>{labels.categories[key]}</button>)}
          {period && <button className="tag-filter clear-period" type="button" title={labels.clearDate} onClick={() => selectPeriod(null)}>
            {period.start}{period.start !== period.end && ' – ' + period.end} ×
          </button>}
          {filtered && <button className={styles.reset} type="button" onClick={clearFilters}>{labels.clear}</button>}
        </div>
      </div></div>
      <div className="shell">
        {!data && <div className={styles.empty} role="status">
          {commits === 'error' ? <>{labels.loadError} <button className={styles.reset} type="button" onClick={loadCommits}>{labels.retry}</button></> : labels.loading}
        </div>}
        <div id="pr-chart" hidden={!showChart}>
          {showChart && data && data.records.length > 0 && <NoteActivity
            kind={commitMode ? 'commit' : 'pr'}
            notes={matches}
            firstDate={data.since}
            lastDate={data.through}
            newestFirst={newestFirst}
            categories={categories}
            interval={interval}
            onInterval={next => { setInterval(next); selectPeriod(null) }}
            grouped={grouped}
            onGrouped={setGrouped}
            selected={period}
            onSelect={selectPeriod}
          />}
        </div>
        {data && <section id="records" className={styles.index}>
          <header className={styles.heading}>
            <h2 tabIndex={-1} ref={heading}>{commitMode ? labels.commitResults : labels.results}
              {rows.length > 0 && <small>{num(offset + 1)}–{num(Math.min(offset + pageSize, rows.length))} / {num(rows.length)}</small>}
            </h2>
            <details className={styles.method}>
              <summary>{labels.method}</summary>
              <p>{commitMode ? labels.commitDefinition : <>{labels.definition} · {num(snapshot.skipped)}</>}</p>
            </details>
          </header>
          {rows.length ? <ul className={styles.list}>
            {rows.slice(offset, offset + pageSize).map(row => {
              const number = prNumber(row)
              return <li key={row.sha} data-category={row.category}>
                <time dateTime={row.date}>{row.date}</time>
                <span className={styles.type}>{labels.categories[row.category]}</span>
                <a className={styles.commit} href={repository + '/commit/' + row.sha} target="_blank" rel="noreferrer">
                  {number ? <b>#{number}{candidates.has(number) && '*'}</b> : <small>{labels.unlinked}</small>}
                  <span dir="auto">{row.title}</span>
                  <code>{row.sha.slice(0, 8)} ↗</code>
                </a>
              </li>
            })}
          </ul> : <div className={styles.empty}>{labels.empty} <button type="button" className={styles.reset} onClick={clearFilters}>{labels.clear}</button></div>}
          {pages > 1 && <nav className={styles.pagination} aria-label={commitMode ? labels.commitPagination : labels.pagination}>
            <button type="button" onClick={() => jumpTo(page - 1)} disabled={page === 1}>← {labels.previous}</button>
            <select aria-label={labels.page} value={page} onChange={event => jumpTo(Number(event.target.value))}>
              {options}
            </select>
            <button type="button" onClick={() => jumpTo(page + 1)} disabled={page === pages}>{labels.next} →</button>
          </nav>}
        </section>}
      </div>
    </section>
  )
}
