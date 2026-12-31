import { useMemo, useState } from 'react'

import { useLocale } from '@/lib/locale'
import { groupActivityByCategory, type Interval, type NotePeriod } from '@/lib/note-activity'
import styles from './note-activity.module.css'

interface ActivityProps {
  kind?: 'note' | 'pr' | 'commit'
  notes: readonly { date: string; category: string }[]
  newestFirst: boolean
  firstDate: string
  lastDate: string
  categories: ReadonlySet<string>
  grouped: boolean
  onGrouped: (grouped: boolean) => void
  interval: Interval
  onInterval: (interval: Interval) => void
  selected: NotePeriod | null
  onSelect: (period: NotePeriod | null) => void
}

function axisLabel(start: string, interval: Interval) {
  if (interval === 'month') return `${start.slice(2, 4)}/${start.slice(5, 7)}`
  return `${Number(start.slice(5, 7))}/${Number(start.slice(8))}`
}

function range({ start, end }: NotePeriod) {
  return start === end ? start : `${start} – ${end}`
}

// Use whole-number ticks even when a narrow filter leaves just one or two notes.
function chartTicks(max: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(max / 4, 1)))
  const step = [1, 2, 2.5, 5, 10].map(n => n * magnitude)
    .find(n => Number.isInteger(n) && n >= max / 4) ?? magnitude * 10
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

export function ChartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <rect x="1" y="9" width="4" height="8" rx="1" />
      <rect x="7" y="1" width="4" height="16" rx="1" />
      <rect x="13" y="5" width="4" height="12" rx="1" />
    </svg>
  )
}

export function NoteActivity({ kind = 'note', notes, newestFirst, firstDate, lastDate, categories, grouped, onGrouped, interval, onInterval, selected, onSelect }: ActivityProps) {
  const { t } = useLocale()
  const labels = t.chart
  const unit = labels[kind]
  const categoryNames: Record<string, string> = kind === 'note' ? t.explorer.categories : t.pr.categories
  const countLabel = (count: number) => count.toLocaleString('en-US') + ' ' + (count === 1 ? unit.one : unit.many)
  const [hovered, setHovered] = useState<number | null>(null)
  const series = useMemo(() => [...categories], [categories])
  const category = series.length === 1 ? series[0] : undefined
  const periods = useMemo(
    () => groupActivityByCategory(notes, firstDate, lastDate, interval, series, newestFirst),
    [notes, firstDate, lastDate, interval, series, newestFirst],
  )
  const totals = useMemo(() => Object.fromEntries(series.map(key => [
    key, periods.reduce((sum, period) => sum + period.byCategory[key], 0),
  ])), [periods, series])
  const peak = periods.reduce((a, b) => a.count >= b.count ? a : b)
  const split = grouped && series.length > 1
  const maximum = split ? Math.max(...periods.map(p => Math.max(...Object.values(p.byCategory)))) : peak.count
  const ticks = chartTicks(maximum)
  const ceiling = ticks[ticks.length - 1]
  const selectedIndex = periods.findIndex(period => period.start === selected?.start)
  const highlighted = periods[hovered ?? selectedIndex]
  const detail = highlighted ?? peak
  const labelEvery = interval === 'day' ? (split ? 7 : 14) : interval === 'week' && !split ? 2 : 1
  const groupWidth = interval === 'month' ? 24 * series.length + 10
    : interval === 'week' ? Math.max(48, 8 * series.length + 12) : 6 * series.length + 6
  const tabStop = hovered ?? Math.max(0, selectedIndex)

  return (
    <section className={`${kind === 'note' ? 'shell' : ''} ${styles.activity}`} data-category={category} aria-labelledby="activity-title">
      <header className={styles.header}>
        <h3 id="activity-title">
          <ChartIcon />
          {unit.title}
        </h3>
        <span className={styles.summary}>{category && `${categoryNames[category]} · `}{countLabel(notes.length)} · {firstDate} – {lastDate}</span>
        <div className={styles.options}>
          <div className={`segmented ${styles.switcher}`} role="group" aria-label={labels.display}>
            <button type="button" className={!grouped ? 'active' : ''} aria-pressed={!grouped} onClick={() => onGrouped(false)}>
              {labels.combined}
            </button>
            <button type="button" className={grouped ? 'active' : ''} aria-pressed={grouped} onClick={() => onGrouped(true)}>
              {labels.grouped}
            </button>
          </div>
          <div className={`segmented ${styles.switcher}`} role="group" aria-label={labels.interval}>
            {(['month', 'week', 'day'] as const).map(unit => (
              <button key={unit} type="button" className={unit === interval ? 'active' : ''} aria-pressed={unit === interval}
                onClick={() => { if (unit !== interval) { setHovered(null); onInterval(unit) } }}>
                {labels[unit]}
              </button>
            ))}
          </div>
        </div>
      </header>
      {!notes.length ? <p className={styles.empty}>{unit.empty}</p> : <>
        {series.length > 1 && <div className={styles.legend}>
          <span>{highlighted ? range(highlighted) : labels.all}</span>
          {series.map(key => (
            <span key={key} data-category={key}>
              <i aria-hidden="true" />{categoryNames[key]} <b>{highlighted ? highlighted.byCategory[key] : totals[key]}</b>
            </span>
          ))}
        </div>}
        <div className={styles.chart} data-interval={interval}>
          <div className={styles.scale} aria-hidden="true">
            {ticks.map(tick => <span key={tick}>{tick}</span>)}
          </div>
          <div key={`${interval}-${split}-${newestFirst}`} className={styles.scroll}>
            <div className={styles.plot} role="group" aria-label={unit.filter}
              onPointerLeave={() => setHovered(null)} onBlur={() => setHovered(null)}>
              <div className={styles.grid} aria-hidden="true">
                {ticks.map(tick => <i key={tick} />)}
              </div>
              {periods.map((period, i) => {
                const active = selected?.start === period.start
                const showLabel = i % labelEvery === 0 && (interval !== 'day' || i === 0 || periods.length - i > 4)
                const breakdown = grouped ? series.map(key => `${categoryNames[key]} ${period.byCategory[key]}`) : []
                return (
                  <button key={period.start} type="button" className={styles.column}
                    style={split ? { minWidth: groupWidth } : undefined}
                    tabIndex={i === tabStop ? 0 : -1}
                    aria-pressed={active} aria-label={[range(period), countLabel(period.count), ...breakdown].join(' · ')}
                    onPointerEnter={() => setHovered(i)} onFocus={() => setHovered(i)}
                    onKeyDown={event => {
                      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                      event.preventDefault()
                      const adjacent = event.key === 'ArrowLeft' ? event.currentTarget.previousElementSibling : event.currentTarget.nextElementSibling
                      if (adjacent instanceof HTMLButtonElement) adjacent.focus()
                    }}
                    onClick={() => onSelect(active ? null : period)}>
                    {split ? <span className={styles.group} aria-hidden="true">
                      {series.map(key => {
                        const count = period.byCategory[key]
                        return <span key={key} className={styles.bar} data-category={key} style={{ height: `${100 * count / ceiling}%` }}>
                          {interval === 'month' && count > 0 && <span className={styles.value}>{count}</span>}
                        </span>
                      })}
                    </span> : <span className={styles.bar} style={{ height: `${100 * period.count / ceiling}%` }}>
                      {(interval !== 'day' || hovered === i || active) && <span className={styles.value}>{period.count}</span>}
                    </span>}
                    {showLabel && <span className={styles.label}>{axisLabel(period.start, interval)}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
        <div className={styles.footer}>
          <span>
            {!highlighted && (series.length > 1 ? labels.peakTotal : labels.peak) + ' · '}
            {range(detail)} · <b>{countLabel(detail.count)}</b>
          </span>
          <span>{selected ? labels.clear : labels.select}</span>
        </div>
      </>}
    </section>
  )
}
