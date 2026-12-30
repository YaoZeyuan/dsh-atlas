import assert from 'node:assert/strict'
import test from 'node:test'

import { groupNoteActivity } from './lib/note-activity.ts'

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
