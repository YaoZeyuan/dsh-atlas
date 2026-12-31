import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { categoryFor } from './lib/pr-category.mjs'
import { parseHistory, scanPullRequests } from './lib/pr-history.mjs'

function entry(subject, message = '', time = '2026-10-19T16:00:00Z') {
  return ['a'.repeat(40), Date.parse(time) / 1000, subject, message, ''].join('\0')
}

test('keeps earlier PRs and groups by the Beijing day of each mainline commit', () => {
  const result = parseHistory([
    entry('Merge pull request #7777 from team/branch', '\nfix: title\n\nPrivate review history'),
    entry('feat: 接入 (#6200)'),
    entry('fix: Windows paths- #7098'),
    entry('docs: mentions #867, not a pull request', 'Fixes #7733'),
    entry('Merge pull request #1 from deepseek-ai/document-tsconfig-paths-plugin', 'Document why', '2026-06-11T10:00:00Z'),
    entry('early (#5678)', '', '2026-10-19T15:59:59Z'),
  ].join(''))
  assert.equal(result.skipped, 1)
  assert.equal(result.since, '2026-06-11')
  assert.deepEqual(result.records.map(row => [row.number, row.kind, row.title, row.category]), [
    [7777, 'merge', 'fix: title', 'fix'], [6200, 'suffix', 'feat: 接入', 'feat'],
    [7098, 'candidate', 'fix: Windows paths', 'fix'], [1, 'merge', 'Document why', 'other'],
    [5678, 'suffix', 'early', 'other'],
  ])
  assert.equal(result.records[0].date, '2026-10-20')
  assert.equal(result.records.at(-1).date, '2026-10-19')
  for (const row of result.records) {
    assert.deepEqual(Object.keys(row).sort(), ['category', 'date', 'kind', 'number', 'sha', 'title'])
  }
})

test('requires a conventional prefix and accepts scopes, breaking changes and mixed case', () => {
  for (const category of ['feat', 'fix', 'refactor', 'docs', 'test']) {
    assert.equal(categoryFor(category + ': title'), category)
    assert.equal(categoryFor(category.toUpperCase() + '(api)!: title'), category)
  }
  for (const title of ['tests: setup', 'Revert "feat: extension"', 'Fix docs', 'fixup: title', 'chore: fix']) {
    assert.equal(categoryFor(title), 'other')
  }
})

test('skips direct pushes, body references and invalid numbers and preserves a merge without a title', () => {
  const { records, skipped } = parseHistory([
    entry('Direct push', '\x1eMerge pull request #101 from team/branch'),
    entry('Fixes #123'), entry('issue-#23'), entry('Bad (#0)'), entry('(#1)'),
    entry('Bad (#9007199254740993)'), entry('Merge pull request #521 from team/topic'),
  ].join(''))
  assert.equal(skipped, 6)
  assert.equal(records.length, 1)
  assert.equal(records[0].title, 'Merge pull request #521 from team/topic')
  assert.equal(records[0].category, 'other')
})

test('does not silently double count a repeated PR number', () => {
  assert.throws(() => parseHistory(entry('a (#12)') + entry('b (#12)')), /Ambiguous/)
})

test('a shallow checkout cannot silently shorten the PR timeline', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-pr-history-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim()
  git('init', '-q')
  for (const title of ['Direct commit', 'docs: entry (#1)', 'fix: second entry (#2)']) {
    git('-c', 'user.name=Atlas', '-c', 'user.email=atlas@example.org', 'commit', '-qm', title, '--allow-empty', '--no-gpg-sign')
  }
  const revision = git('rev-parse', 'HEAD')
  const full = await scanPullRequests(dir, revision)
  assert.deepEqual(full.records.map(row => row.number), [1, 2])
  assert.equal(full.records[0].category, 'docs')
  assert.equal(full.skipped, 1)
  git('clone', '-q', '--no-local', '--depth=1', '.', 'shallow')
  await assert.rejects(scanPullRequests(join(dir, 'shallow'), revision), /unshallow/)
})
