export type Interval = 'month' | 'week' | 'day'

export interface NotePeriod {
  start: string
  end: string
  count: number
}

/** Note dates are calendar dates, independent of the reader's time zone. */
export function groupNoteActivity(
  notes: readonly { date: string }[],
  firstDate: string,
  lastDate: string,
  interval: Interval,
): NotePeriod[] {
  const daily = new Map<string, number>()
  for (const { date } of notes) daily.set(date, (daily.get(date) ?? 0) + 1)

  // Keep the full catalog range (including empty periods) across filter changes.
  const periods: NotePeriod[] = []
  const cursor = new Date(firstDate)
  let start = firstDate
  let count = 0
  for (let date = firstDate; date <= lastDate;) {
    count += daily.get(date) ?? 0
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    const next = cursor.toISOString().slice(0, 10)
    const boundary = interval === 'day' ||
      (interval === 'week' ? cursor.getUTCDay() === 1 : cursor.getUTCDate() === 1)
    if (boundary || date === lastDate) {
      periods.push({ start, end: date, count })
      start = next
      count = 0
    }
    date = next
  }
  return periods
}
