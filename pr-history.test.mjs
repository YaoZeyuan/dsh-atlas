import assert from 'node:assert/strict'
import test from 'node:test'

import { parseHistory } from './lib/pr-history.mjs'

function entry(subject, message = '', time = '2026-10-19T16:00:00Z') {
  return '\x1e' + ['a'.repeat(40), Date.parse(time) / 1000, subject, message].join('\0')
}

test('uses the first full Beijing day and matches subject formats independently of PR order', () => {
  const result = parseHistory([
    entry('Merge pull request #7777 from team/branch', '\nfix: title\n\nPrivate review history'),
    entry('feat: 接入 (#6200)'),
    entry('fix: Windows paths- #7098'),
    entry('docs: mentions #867, not a pull request', 'Fixes #7733'),
    entry('early (#5678)', '', '2026-10-19T15:59:59Z'),
  ].join('\n'))
  assert.equal(result.skipped, 1)
  assert.deepEqual(result.records.map(row => [row.number, row.kind, row.title]), [
    [7777, 'merge', 'fix: title'], [6200, 'suffix', 'feat: 接入'], [7098, 'candidate', 'fix: Windows paths'],
  ])
  for (const row of result.records) {
    assert.equal(row.date, '2026-10-20')
    assert.equal(row.status, 'unavailable')
    assert.equal(row.scores, null)
  }
})

test('does not silently double count a repeated PR number', () => {
  assert.throws(() => parseHistory(entry('a (#12)') + entry('b (#12)')), /Ambiguous/)
})
