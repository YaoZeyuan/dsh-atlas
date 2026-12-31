import assert from 'node:assert/strict'
import test from 'node:test'

import { attributeSignals } from './lib/pr-signals.mjs'

const anchor = '0'.repeat(40)
const early = '1'.repeat(40)
const shared = '2'.repeat(40)
const first = '3'.repeat(40)
const side = '4'.repeat(40)
const last = '5'.repeat(40)

function entry(sha, parents, message) {
  return [sha, parents.join(' '), message, ''].join('\0')
}

function evidence(message) {
  return attributeSignals(entry(first, [], message), first, [{ sha: first }]).get(first)
}

test('a shared branch is counted once and an unreported earlier merge keeps its own evidence', () => {
  const output = [
    entry(anchor, [], 'Initial commit'),
    entry(early, [anchor], 'fix bot comments'),
    entry(shared, [early], '处理 ds-review-bot 意见'),
    entry(first, [early, shared], 'address ds-review-bot findings'),
    entry(side, [shared], 'Co-authored-by: Codex <bot@example.org>'),
    entry(last, [first, side], 'Merge pull request #12 from team/topic'),
  ].join('')
  const signals = attributeSignals(output, last, [{ sha: last }, { sha: first }])
  assert.deepEqual(signals, new Map([
    [first, { review: shared }],
    [last, { coauthor: side }],
  ]))
})

test('the earliest evidence from each category survives when a PR has several matching commits', () => {
  const output = [
    entry(anchor, [], 'Initial commit'),
    entry(shared, [anchor], 'fix(ptc): address the ds-review-bot warning'),
    entry(side, [shared], 'fix: address bot comments\n\nCo-authored-by: Claude Code <bot@example.org>'),
    entry(first, [anchor, side], 'Co-authored-by: Copilot <other@example.org>'),
  ].join('')
  assert.deepEqual(attributeSignals(output, first, [{ sha: first }]).get(first), {
    review: shared, coauthor: side,
  })
})

test('squash messages and explicit Codex review fixes return only commit IDs', () => {
  assert.deepEqual(evidence('feat: update (#123)\n\n* fix bot comments + timestamp\nCo-Authored-By: DeepSeek Harness <bot@example.org>'),
    { review: first, coauthor: first })
  assert.deepEqual(evidence('Fix schema-DSL findings from the second Codex review'), { review: first })
  assert.deepEqual(evidence('fix(web): address Codex review comments'), { review: first })
  assert.deepEqual(evidence('fix(subagent): address codex review round 3'), { review: first })
  assert.deepEqual(evidence('fix(tools): address Codex review of arg validation (PR 1)'), { review: first })
  assert.deepEqual(evidence('Correct the teardown order (Codex review round 2)'), { review: first })
  assert.deepEqual(evidence('Co-authored-by: GitHub Copilot <bot@example.org>'), { coauthor: first })
})

test('ordinary reviews, product integrations, CI identities and branch names provide no evidence', () => {
  assert.equal(evidence([
    'Merge pull request #17 from team/codex/stack-review-6285',
    'Merge branch \'fix/ds-review-bot\' into feature',
    'fix: address review comments',
    'fix: address dsh-ci-bot feedback',
    'feat: expose the Codex review panel',
    'fix bot comments rendering when offline',
    'fix: support ds-review-bot integration',
    'Co-authored-by: dsh-ci-bot <bot@example.org>',
    'Co-authored-by: Claude Eng <human@example.org>',
  ].join('\n')), undefined)
})

test('the first-parent chain must reach a real root', () => {
  const output = entry(last, [first, anchor], 'fix bot comments')
  assert.throws(() => attributeSignals(output, last, [{ sha: last }]), /first parent/)
})
