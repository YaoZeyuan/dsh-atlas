import { useEffect, useId, useRef, useState } from 'react'

import styles from './multi-filter.module.css'

interface MultiFilterProps {
  kind: 'status' | 'lifecycle'
  selected: ReadonlySet<string>
  onChange: (next: Set<string>) => void
}

const filters = {
  status: {
    group: 'Status',
    all: 'All statuses',
    options: { implemented: 'Implemented', rejected: 'Rejected', proposed: 'Proposed' },
  },
  lifecycle: {
    group: 'Lifecycle',
    all: 'All lifecycles',
    options: { implemented: 'Active implemented', archived: 'Archived', proposed: 'Proposed', rejected: 'Rejected' },
  },
}

export function MultiFilter({ kind, selected, onChange }: MultiFilterProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const { group, all, options } = filters[kind]
  const items = Object.entries(options)
  const chosen = items.filter(([value]) => selected.has(value)).map(([, label]) => label)
  const title = chosen.length ? `${group} · ${chosen.join(', ')}` : all

  useEffect(() => {
    if (!open) return
    function dismissOutside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('focusin', dismissOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('focusin', dismissOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function toggle(value: string) {
    const next = new Set(selected)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    onChange(next)
  }

  return (
    <div className={styles.root} ref={root} data-kind={kind}>
      <button className={styles.trigger} type="button" ref={trigger} title={title} aria-label={title}
        aria-controls={open ? panelId : undefined} aria-expanded={open} data-active={chosen.length > 0}
        onClick={() => setOpen(!open)}>
        <span className={styles.text}>{chosen.length > 1 ? group : chosen[0] ?? all}</span>
        {chosen.length > 1 && <span className={styles.count}>{chosen.length}</span>}
        <svg className={styles.arrow} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && <div className={styles.panel} id={panelId} role="group" aria-label={group}>
        <div className={styles.header}>
          <span>{group} · Multi-select</span>
          <button type="button" aria-disabled={!chosen.length} onClick={() => chosen.length && onChange(new Set())}>
            Reset
          </button>
        </div>
        {items.map(([value, label]) => (
          <label key={value} className={styles.option}>
            <span className={styles.dot} data-value={value} aria-hidden="true" />
            {label}
            <input type="checkbox" checked={selected.has(value)} onChange={() => toggle(value)} />
          </label>
        ))}
      </div>}
    </div>
  )
}
