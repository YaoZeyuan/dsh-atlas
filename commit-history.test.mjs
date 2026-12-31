import assert from 'node:assert/strict'
import test from 'node:test'

import { parseCommits } from './lib/commit-history.mjs'

function entry(sha, parents, time, title) {
  return [sha, parents, Date.parse(time + 'Z') / 1000, title, ''].join('\0')
}

test('shared commits follow their first mainline PR despite clock skew and branch reuse', () => {
  const output = [
    entry('second', 'first side', '2026-10-20T12:00', 'Merge pull request #2 from team/later'),
    entry('side', 'shared', '2026-10-20T10:00', 'fix(ui): adjust layout'),
    entry('first', 'direct shared', '2026-10-20T16:00', 'feat: merge into mainline'),
    entry('shared', 'root', '2026-10-19T15:59', 'Feat(ui): add panel'),
    entry('direct', 'root', '2026-10-19T16:00', 'docs: describe the API'),
    entry('root', '', '2026-10-19T18:00', 'Initial commit'),
  ].join('')
  const history = parseCommits(output, 'second', [
    { sha: 'second', number: 2, title: 'New PR title' }, { sha: 'first', number: 1 },
  ])
  assert.equal(history.sourceRevision, 'second')
  assert.equal(history.since, '2026-10-19')
  assert.equal(history.through, '2026-10-21')
  assert.deepEqual(history.records, [
    { date: '2026-10-19', sha: 'shared', title: 'Feat(ui): add panel', category: 'feat', pr: 1 },
    { date: '2026-10-20', sha: 'direct', title: 'docs: describe the API', category: 'docs' },
    { date: '2026-10-20', sha: 'root', title: 'Initial commit', category: 'other' },
    { date: '2026-10-20', sha: 'side', title: 'fix(ui): adjust layout', category: 'fix', pr: 2 },
    { date: '2026-10-20', sha: 'second', title: 'Merge pull request #2 from team/later', category: 'merge', pr: 2 },
    { date: '2026-10-21', sha: 'first', title: 'feat: merge into mainline', category: 'merge', pr: 1 },
  ])
})

test('only parent count determines merges and equal timestamps sort by SHA', () => {
  const output = [
    entry('d', 'a b c', '2026-07-07T10:00', 'fix: combine three branches'),
    entry('c', 'a', '2026-07-07T10:00', 'Merge pull request #77 from side/topic'),
    entry('b', 'a', '2026-07-07T10:00', 'test: add cases'),
    entry('a', '', '2026-07-07T10:00', 'refactor: move library (#1)'),
  ].join('')
  const { records } = parseCommits(output, 'd', [{ sha: 'a', number: 1 }])
  assert.deepEqual(records.map(row => [row.sha, row.category, row.pr]), [
    ['a', 'refactor', 1], ['b', 'test', undefined], ['c', 'other', undefined], ['d', 'merge', undefined],
  ])
})

test('truncated ancestry cannot silently change PR attribution', () => {
  const head = entry('head', 'first side', '2026-06-11T23:00', 'Merge branches')
  assert.throws(() => parseCommits(head, 'head', []), /first-parent history/)
  const root = entry('first', '', '2026-06-10T23:00', 'Initial commit')
  assert.throws(() => parseCommits(head + root, 'head', []), /merge history/)
})
