'use client'

import { useMemo, useRef, useState } from 'react'

import { useLocale } from '@/lib/locale'
import type { Interval, NotePeriod } from '@/lib/note-activity'
import type { PrRecord } from '@/lib/pr-stats.mjs'
import { ChartIcon, NoteActivity } from './note-activity'
import styles from './pull-requests.module.css'

interface Snapshot {
  sourceRevision: string
  since: string
  through: string
  skipped: number
  records: PrRecord[]
}

const types = ['feat', 'fix', 'refactor', 'docs', 'test', 'other'] as const
const signals = ['review', 'coauthor'] as const
const pageSize = 25
const num = (n: number) => n.toLocaleString('en-US')

export function PullRequests({ snapshot, repository }: { snapshot: Snapshot; repository: string }) {
  const { lang, t } = useLocale()
  const labels = t.pr
  const [categories, setCategories] = useState(() => new Set<PrRecord['category']>(types))
  const [query, setQuery] = useState('')
  const [evidence, setEvidence] = useState<'' | typeof signals[number]>('')
  const [newestFirst, setNewestFirst] = useState(true)
  const [showChart, setShowChart] = useState(true)
  const [grouped, setGrouped] = useState(false)
  const [interval, setInterval] = useState<Interval>('month')
  const [period, setPeriod] = useState<NotePeriod | null>(null)
  const [page, setPage] = useState(1)
  const heading = useRef<HTMLHeadingElement>(null)
  const all = categories.size === types.length
  const searching = query.trim().toLowerCase()
  const filtered = !all || !!searching || !!period || !!evidence

  const matches = useMemo(() => snapshot.records.filter(row =>
    categories.has(row.category) && (!searching || ('#' + row.number + ' ' + row.title + ' ' + row.sha).toLowerCase().includes(searching))
  ), [snapshot.records, categories, searching])
  const chartRows = useMemo(() => evidence ? matches.filter(row => row.signals?.[evidence]) : matches, [matches, evidence])
  const rows = useMemo(() => {
    const dated = period ? chartRows.filter(row => row.date >= period.start && row.date <= period.end) : chartRows
    return newestFirst ? dated : [...dated].reverse()
  }, [chartRows, period, newestFirst])
  const pages = Math.ceil(rows.length / pageSize)
  const offset = (page - 1) * pageSize

  function selectPeriod(next: NotePeriod | null) {
    setPage(1)
    setPeriod(next)
  }

  function filterCategory(key?: PrRecord['category']) {
    if (!key || (!all && categories.size === 1 && categories.has(key))) setCategories(new Set(types))
    else if (all) setCategories(new Set([key]))
    else setCategories(new Set(types.filter(type => type === key ? !categories.has(type) : categories.has(type))))
    selectPeriod(null)
  }

  function clearFilters() {
    setQuery('')
    setEvidence('')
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
        <h1>{labels.title}</h1>
        <p>{labels.intro}</p>
      </header>
      <div className="toolbar"><div className="shell">
        <div className={styles.filters}>
          <input className="control search" type="search" value={query} placeholder={labels.search} aria-label={labels.search}
            onChange={event => { setQuery(event.target.value); selectPeriod(null) }} />
          <select className="control" value={evidence} aria-label={labels.evidence}
            onChange={event => { setEvidence(event.target.value as typeof evidence); selectPeriod(null) }}>
            <option value="">{labels.anyEvidence}</option>
            {signals.map(key => <option key={key} value={key}>{labels[key]} ({num(matches.filter(row => row.signals?.[key]).length)})</option>)}
          </select>
          <div className={`segmented ${styles.order}`} role="group" aria-label={labels.order}>
            {[false, true].map(reverse => <button key={String(reverse)} type="button" className={newestFirst === reverse ? 'active' : ''}
              aria-pressed={newestFirst === reverse} onClick={() => { setNewestFirst(reverse); setPage(1) }}>
              {reverse ? labels.newest : labels.oldest}
            </button>)}
          </div>
          <span className="count" aria-live="polite">{num(rows.length)} / {num(snapshot.records.length)}</span>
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
        <div id="pr-chart" hidden={!showChart}>
          {showChart && snapshot.records.length > 0 && <NoteActivity
            kind="pr"
            notes={chartRows}
            firstDate={snapshot.since}
            lastDate={snapshot.through}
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
        <section id="records" className={styles.index}>
          <header className={styles.heading}>
            <h2 tabIndex={-1} ref={heading}>{labels.results}
              {rows.length > 0 && <small>{num(offset + 1)}–{num(Math.min(offset + pageSize, rows.length))} / {num(rows.length)}</small>}
            </h2>
            <details className={styles.method}>
              <summary>{labels.method}</summary>
              <p>{labels.definition} · {num(snapshot.skipped)}</p>
              <p>{labels.signals}</p>
            </details>
          </header>
          {rows.length ? <ul className={styles.list}>
            {rows.slice(offset, offset + pageSize).map(row => <li key={row.sha} data-category={row.category}>
              <time dateTime={row.date}>{row.date}</time>
              <span className={styles.type}>{labels.categories[row.category]}</span>
              <a className={styles.commit} href={repository + '/commit/' + row.sha} target="_blank" rel="noreferrer">
                <b>#{row.number}{row.kind === 'candidate' && '*'}</b>
                <span dir="auto">{row.title}</span>
                <code>{row.sha.slice(0, 8)} ↗</code>
              </a>
              {row.signals && <div className={styles.evidence}>
                {signals.map(key => row.signals?.[key] && <a key={key} href={repository + '/commit/' + row.signals[key]}
                  target="_blank" rel="noreferrer">{labels[key]} ↗</a>)}
              </div>}
            </li>)}
          </ul> : <div className={styles.empty}>{labels.empty} <button type="button" className={styles.reset} onClick={clearFilters}>{labels.clear}</button></div>}
          {pages > 1 && <nav className={styles.pagination} aria-label={labels.pagination}>
            <button type="button" onClick={() => jumpTo(page - 1)} disabled={page === 1}>← {labels.previous}</button>
            <select aria-label={labels.page} value={page} onChange={event => jumpTo(Number(event.target.value))}>
              {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>{i + 1} / {pages}</option>)}
            </select>
            <button type="button" onClick={() => jumpTo(page + 1)} disabled={page === pages}>{labels.next} →</button>
          </nav>}
        </section>
      </div>
    </section>
  )
}
