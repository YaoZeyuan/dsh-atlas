import { useMemo, useState } from 'react'

import { groupNoteActivity, type Interval, type NotePeriod } from '@/lib/note-activity'
import type { Language } from '@/lib/types'
import styles from './note-activity.module.css'

interface ActivityProps {
  notes: readonly { date: string }[]
  firstDate: string
  lastDate: string
  language: Language
  category?: string
  interval: Interval
  onInterval: (interval: Interval) => void
  selected: NotePeriod | null
  onSelect: (period: NotePeriod | null) => void
}

const labels = {
  en: { month: 'Month', week: 'Week', day: 'Day' },
  zh: { month: '月', week: '周', day: '日' },
}
const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })

function axisLabel(start: string, interval: Interval, zh: boolean) {
  const month = Number(start.slice(5, 7))
  if (interval !== 'month') return `${month}/${Number(start.slice(8))}`
  const name = zh ? `${month}月` : monthName.format(new Date(start))
  return month === 1 ? `${name} ’${start.slice(2, 4)}` : name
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

export function NoteActivity({ notes, firstDate, lastDate, language, category, interval, onInterval, selected, onSelect }: ActivityProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const periods = useMemo(() => groupNoteActivity(notes, firstDate, lastDate, interval), [notes, firstDate, lastDate, interval])
  const peak = periods.reduce((a, b) => a.count >= b.count ? a : b)
  const ticks = chartTicks(peak.count)
  const ceiling = ticks[ticks.length - 1]
  const detail = (hovered !== null && periods[hovered]) || selected || peak
  const zh = language === 'zh'
  const countLabel = (n: number) => zh ? `${n} 条笔记` : `${n} ${n === 1 ? 'note' : 'notes'}`
  const labelEvery = interval === 'day' ? 14 : interval === 'week' ? 2 : 1
  const tabStop = hovered ?? Math.max(0, periods.findIndex(p => p.start === selected?.start))

  return (
    <section className={`shell ${styles.activity}`} data-category={category} lang={language} aria-labelledby="activity-title">
      <header className={styles.header}>
        <h3 id="activity-title">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
            <rect x="1" y="9" width="4" height="8" rx="1" />
            <rect x="7" y="1" width="4" height="16" rx="1" />
            <rect x="13" y="5" width="4" height="12" rx="1" />
          </svg>
          {zh ? '笔记数量趋势' : 'Note activity'}
        </h3>
        <span className={styles.summary}>{category && `${category} · `}{countLabel(notes.length)} · {firstDate} – {lastDate}</span>
        <div className={`segmented ${styles.switcher}`} role="group" aria-label={zh ? '统计周期' : 'Time interval'}>
          {(['month', 'week', 'day'] as const).map(unit => (
            <button key={unit} type="button" className={unit === interval ? 'active' : ''} aria-pressed={unit === interval}
              onClick={() => { if (unit !== interval) { setHovered(null); onInterval(unit) } }}>
              {labels[language][unit]}
            </button>
          ))}
        </div>
      </header>
      {!notes.length ? <p className={styles.empty}>{zh ? '没有符合筛选条件的笔记' : 'No matching notes'}</p> : <>
        <div className={styles.chart} data-interval={interval}>
          <div className={styles.scale} aria-hidden="true">
            {ticks.map(tick => <span key={tick}>{tick}</span>)}
          </div>
          <div key={interval} className={styles.scroll}>
            <div className={styles.plot} role="group" aria-label={zh ? '按时间筛选笔记' : 'Filter notes by date'}
              onPointerLeave={() => setHovered(null)} onBlur={() => setHovered(null)}>
              <div className={styles.grid} aria-hidden="true">
                {ticks.map(tick => <i key={tick} />)}
              </div>
              {periods.map((period, i) => {
                const active = selected?.start === period.start
                const showLabel = i % labelEvery === 0 && (interval !== 'day' || i === 0 || periods.length - i > 4)
                return (
                  <button key={period.start} type="button" className={styles.column}
                    tabIndex={i === tabStop ? 0 : -1}
                    aria-pressed={active} aria-label={`${range(period)} · ${countLabel(period.count)}`}
                    onPointerEnter={() => setHovered(i)} onFocus={() => setHovered(i)}
                    onKeyDown={event => {
                      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                      event.preventDefault()
                      const adjacent = event.key === 'ArrowLeft' ? event.currentTarget.previousElementSibling : event.currentTarget.nextElementSibling
                      if (adjacent instanceof HTMLButtonElement) adjacent.focus()
                    }}
                    onClick={() => onSelect(active ? null : period)}>
                    <span className={styles.bar} style={{ height: `${100 * period.count / ceiling}%` }}>
                      {(interval !== 'day' || hovered === i || active) && <span className={styles.value}>{period.count}</span>}
                    </span>
                    {showLabel && <span className={styles.label}>{axisLabel(period.start, interval, zh)}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
        <div className={styles.footer}>
          <span>
            {hovered === null && !selected && (zh ? '峰值 · ' : 'Peak · ')}
            {range(detail)} · <b>{countLabel(detail.count)}</b>
          </span>
          <span>{selected
            ? (zh ? '再次点击选中的柱子可清除日期筛选' : 'Select the same bar to clear the date filter')
            : (zh ? '点击柱子，查看对应时段的笔记' : 'Select a bar to filter the timeline')}</span>
        </div>
      </>}
    </section>
  )
}
