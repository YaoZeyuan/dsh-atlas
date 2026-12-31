import assert from 'node:assert/strict'
import test from 'node:test'

import { attachUsage, levels, stages, summarize } from './lib/pr-stats.mjs'

const unavailable = { number: 1, sha: 'a'.repeat(40), date: '2026-10-20', title: 'Entry', kind: 'merge', category: 'other', status: 'unavailable', scores: null }
const complete = scores => ({ status: 'complete', scores })

test('matched null counts as a missing declaration, while absent records keep their scores', () => {
  const records = [
    unavailable,
    { ...unavailable, number: 2 },
    { ...unavailable, number: 3, ...complete([10, 30, null, 60, 0]) },
  ]
  const bodies = new Map([[1, null], [2, '## AI Usage\nPrivate text'], [4, 'Extra text']])
  const result = attachUsage(records, bodies)
  assert.deepEqual(result, [
    { ...records[0], status: 'missing' },
    { ...records[1], status: 'partial' },
    records[2],
  ])
  assert.equal(records[0].status, 'unavailable')
  assert.equal(records[1].status, 'unavailable')
})

test('unknown compliance stays distinct from zero compliant submissions', () => {
  for (const sample of [[], [unavailable]]) {
    const summary = summarize(sample)
    assert.equal(summary.compliance, null)
    assert.deepEqual(summary.distribution, stages.map(stage => ({
      stage, n: 0, na: 0, mean: null, median: null, counts: [0, 0, 0, 0, 0],
    })))
  }
  assert.equal(summarize([{ status: 'missing' }]).compliance, 0)
})

test('compliance excludes unavailable bodies and distributions exclude incomplete tables and n/a', () => {
  const { distribution, ...overall } = summarize([
    unavailable, { status: 'missing' }, { status: 'partial' },
    complete([0, 10, 25, 50, null]),
    complete([15, 25, 50, 85, null]),
    complete([30, 50, 85, 100, null]),
    complete([55, 85, 100, null, null]),
    complete([90, 100, null, null, null]),
  ])
  assert.deepEqual(overall, { total: 8, unavailable: 1, available: 7, missing: 1, partial: 1, complete: 5, compliance: 71.4 })
  assert.deepEqual(levels, ['hint', 'assist', 'pair', 'copilot', 'auto'])
  assert.deepEqual(distribution, [
    { stage: 'breakdown', n: 5, na: 0, mean: 38, median: 30, counts: [1, 1, 1, 1, 1] },
    { stage: 'design', n: 5, na: 0, mean: 54, median: 50, counts: [1, 1, 1, 1, 1] },
    { stage: 'testing', n: 4, na: 1, mean: 65, median: 67.5, counts: [0, 1, 1, 1, 1] },
    { stage: 'implementation', n: 3, na: 2, mean: 78.3, median: 85, counts: [0, 0, 1, 1, 1] },
    { stage: 'review', n: 0, na: 5, mean: null, median: null, counts: [0, 0, 0, 0, 0] },
  ])
})
