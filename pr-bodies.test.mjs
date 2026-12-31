import assert from 'node:assert/strict'
import test from 'node:test'

import { matchBodies } from './lib/pr-bodies.mjs'

const records = [
  { number: 2, sha: 'b'.repeat(40), date: '2026-10-22' },
  { number: 1, sha: 'a'.repeat(40), date: '2026-10-20' },
]
const mergedAt = '2026-10-19T16:00:00Z'
const pr = { number: 1, merged_at: mergedAt, merge_commit_sha: records[1].sha, body: 'one' }
const gh = { number: 2, mergedAt: '2026-10-22T00:00:00Z', mergeCommit: { oid: records[0].sha }, body: null }


test('REST and gh exports preserve null and empty bodies and ignore missing fields', () => {
  assert.deepEqual(matchBodies(records, [[pr], [pr, gh]]), new Map([[1, 'one'], [2, null]]))
  const missing = { ...gh }
  delete missing.body
  assert.deepEqual(matchBodies(records, [missing, { ...pr, body: '' }]), new Map([[1, '']]))
  assert.deepEqual(matchBodies(records, []), new Map())
  assert.throws(() => matchBodies(records, [missing]), /No matching/)
  assert.throws(() => matchBodies(records, { data: [pr] }), /array/)
})

test('a number alone, Discussion, unmerged PR or abbreviated SHA cannot establish a match', () => {
  for (const candidate of [
    { number: 1, body: 'one' },
    { ...pr, url: 'https://github.com/example/repo/discussions/1' },
    { ...pr, number: 2 },
    { ...pr, merged_at: null },
    { ...pr, merge_commit_sha: pr.merge_commit_sha.slice(0, 10) },
  ]) {
    assert.throws(() => matchBodies(records, [candidate]), /No matching/)
  }
  assert.throws(() => matchBodies([{ number: 1, sha: 'a' }], [pr]), /full merge/)
})

test('conflicting records or duplicate PR bodies never silently overwrite one another', () => {
  assert.throws(() => matchBodies([...records, { ...records[0], number: 1 }], [pr]), /Conflicting merge/)
  assert.throws(() => matchBodies(records, [[pr], [{ ...pr, body: null }]]), /Conflicting bodies/)
})
