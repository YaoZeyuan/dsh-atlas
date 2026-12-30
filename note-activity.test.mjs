import assert from 'node:assert/strict'
import test from 'node:test'

import { groupActivityByCategory, groupNoteActivity } from './lib/note-activity.ts'

test('monthly counts span the year boundary and retain empty months', () => {
  const notes = [{ date: '2024-02-12' }, { date: '2023-12-29' }, { date: '2023-12-31' }]
  assert.deepEqual(groupNoteActivity(notes, '2023-12-29', '2024-02-12', 'month'), [
    { start: '2023-12-29', end: '2023-12-31', count: 2 },
    { start: '2024-01-01', end: '2024-01-31', count: 0 },
    { start: '2024-02-01', end: '2024-02-12', count: 1 },
  ])
})

test('weeks run Monday through Sunday and clip to the catalog dates', () => {
  const notes = ['2024-12-29', '2024-12-30', '2025-01-05', '2025-01-06'].map(date => ({ date }))
  assert.deepEqual(groupNoteActivity(notes, '2024-12-27', '2025-01-07', 'week'), [
    { start: '2024-12-27', end: '2024-12-29', count: 1 },
    { start: '2024-12-30', end: '2025-01-05', count: 2 },
    { start: '2025-01-06', end: '2025-01-07', count: 1 },
  ])
})

test('daily counts include every note on leap day and fill gaps', () => {
  const notes = [{ date: '2024-02-29' }, { date: '2024-03-01' }, { date: '2024-02-29' }]
  assert.deepEqual(groupNoteActivity(notes, '2024-02-28', '2024-03-01', 'day'), [
    { start: '2024-02-28', end: '2024-02-28', count: 0 },
    { start: '2024-02-29', end: '2024-02-29', count: 2 },
    { start: '2024-03-01', end: '2024-03-01', count: 1 },
  ])
})

test('an empty filter result preserves the full catalog range', () => {
  assert.deepEqual(groupNoteActivity([], '2024-02-01', '2024-03-01', 'month'), [
    { start: '2024-02-01', end: '2024-02-29', count: 0 },
    { start: '2024-03-01', end: '2024-03-01', count: 0 },
  ])
})

const categories = ['bug-fix', 'feature', 'testing']
const notes = [
  { date: '2024-03-04', category: 'feature' },
  { date: '2024-02-29', category: 'bug-fix' },
  { date: '2024-03-01', category: 'bug-fix' },
  { date: '2024-02-29', category: 'feature' },
]

test('a week spanning two months combines category counts and resets on Monday', () => {
  assert.deepEqual(groupActivityByCategory(notes, '2024-02-29', '2024-03-04', 'week', categories), [
    { start: '2024-02-29', end: '2024-03-03', count: 3, byCategory: { 'bug-fix': 2, feature: 1, testing: 0 } },
    { start: '2024-03-04', end: '2024-03-04', count: 1, byCategory: { 'bug-fix': 0, feature: 1, testing: 0 } },
  ])
})

test('category counts sum to the timeline total for every period, including gaps', () => {
  for (const interval of ['month', 'week', 'day']) {
    const periods = groupActivityByCategory(notes, '2024-02-29', '2024-04-01', interval, categories)
    const totals = periods.map(({ byCategory, ...period }) => {
      assert.deepEqual(Object.keys(byCategory), categories)
      assert.equal(Object.values(byCategory).reduce((sum, count) => sum + count, 0), period.count)
      return period
    })
    assert.deepEqual(totals, groupNoteActivity(notes, '2024-02-29', '2024-04-01', interval))
  }
})

test('newest first reverses whole periods, including gaps, and preserves each category count', () => {
  const notes = [{ date: '2026-06-11', category: 'bug-fix' }, { date: '2026-08-08', category: 'feature' }]
  for (const interval of ['month', 'week', 'day']) {
    const args = [notes, '2026-06-11', '2026-08-08', interval, ['bug-fix', 'feature']]
    const ascending = groupActivityByCategory(...args)
    const descending = groupActivityByCategory(...args, true)
    assert.deepEqual(descending, [...ascending].reverse())
    assert.equal(descending[0].end, '2026-08-08')
    assert.equal(descending.at(-1).start, '2026-06-11')
  }
})

test('selecting no categories keeps empty periods without any series', () => {
  assert.deepEqual(groupActivityByCategory([], '2024-03-31', '2024-04-01', 'month', []), [
    { start: '2024-03-31', end: '2024-03-31', count: 0, byCategory: {} },
    { start: '2024-04-01', end: '2024-04-01', count: 0, byCategory: {} },
  ])
})
