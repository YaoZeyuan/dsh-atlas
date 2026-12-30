export type Interval = 'month' | 'week' | 'day'

export interface NotePeriod {
  start: string
  end: string
  count: number
}

export interface CategoryPeriod extends NotePeriod {
  byCategory: Record<string, number>
}

/** Note dates are calendar dates, independent of the reader's time zone. */
function indexPeriods<T extends NotePeriod>(
  firstDate: string,
  lastDate: string,
  interval: Interval,
  create: (period: NotePeriod) => T,
) {
  // Keep the full catalog range (including empty periods) across filter changes.
  const periods: T[] = []
  const byDate = new Map<string, T>()
  const cursor = new Date(firstDate)
  let period: T | undefined
  for (let date = firstDate; date <= lastDate;) {
    const boundary = interval === 'day' ||
      (interval === 'week' ? cursor.getUTCDay() === 1 : cursor.getUTCDate() === 1)
    if (!period || boundary) {
      period = create({ start: date, end: date, count: 0 })
      periods.push(period)
    }
    period.end = date
    byDate.set(date, period)
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    date = cursor.toISOString().slice(0, 10)
  }
  return { periods, byDate }
}

export function groupNoteActivity(
  notes: readonly { date: string }[],
  firstDate: string,
  lastDate: string,
  interval: Interval,
): NotePeriod[] {
  const { periods, byDate } = indexPeriods(firstDate, lastDate, interval, period => period)
  for (const { date } of notes) {
    const period = byDate.get(date)
    if (period) period.count++
  }
  return periods
}

export function groupActivityByCategory(
  notes: readonly { date: string; category: string }[],
  firstDate: string,
  lastDate: string,
  interval: Interval,
  categories: readonly string[],
  newestFirst = false,
): CategoryPeriod[] {
  const zeros = Object.fromEntries(categories.map(category => [category, 0]))
  const { periods, byDate } = indexPeriods(firstDate, lastDate, interval, period => ({
    ...period, byCategory: { ...zeros },
  }))
  for (const { date, category } of notes) {
    const period = byDate.get(date)
    if (!period || !Object.hasOwn(period.byCategory, category)) continue
    period.count++
    period.byCategory[category]++
  }
  // Reverse complete periods so week boundaries and date filters stay chronological.
  return newestFirst ? periods.reverse() : periods
}
