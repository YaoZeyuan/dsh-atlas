import assert from 'node:assert/strict'
import test from 'node:test'

import { levels, parseUsage, stages } from './lib/pr-usage.mjs'

// DSH dsh-pr-description example for #6013, specification v0.1.2.
const example = `## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: pair](https://img.shields.io/badge/䷼%20AI--DECLARATION-pair-ffedd5?labelColor=ffedd5)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): \`pair\`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | pair 人工引导 | 40% | The author identified two process-specific values that do not belong in the system prompt and pointed to the custom model route; the Agent traced the root cause. |
| design 方案设计 | assist 人工主导 | 20% | The author supplied the design structure: runtime context, frozen legacy sections for old sessions, and a separate package; the Agent filled in the projection matching. |
| testing 验收测试 | pair 人工引导 | 40% | The author required two scenarios: restoring an old session after upgrade, and changing ports after upgrade; the Agent wrote the cases and snapshots. |
| implementation 技术实现 | pair 人工引导 | 35% | The Agent wrote the code and the Agent Note; the author required one revert and specified 3 approaches, such as getOrigin() instead of an origin property. |
| review 评审处理 | pair 人工引导 | 40% | The author decided each bot comment, such as no upgrade guide and keeping a devDependency; the Agent fixed and replied. |`
const complete = { status: 'complete', scores: [40, 20, 40, 35, 40] }
const partial = { status: 'partial', scores: null }
const missing = { status: 'missing', scores: null }

test('returns only the five ordered scores from the DSH example', () => {
  assert.deepEqual(stages, ['breakdown', 'design', 'testing', 'implementation', 'review'])
  assert.deepEqual(levels, ['hint', 'assist', 'pair', 'copilot', 'auto'])
  assert.deepEqual(parseUsage(example), complete)
  const body = '## Testing\n\nDone.\n\n' + example + '\n\n## More\n\n| other |'
  assert.deepEqual(parseUsage(body.replaceAll('\n', '\r\n')), complete)
  assert.deepEqual(parseUsage(example.replace('bot comment', 'bot comment A\\|B')), complete)
})

test('a declared n/a differs from a zero and never raises the badge level', () => {
  const initial = example.replace(/\| review .+$/, '| review 评审处理 | n/a 暂不适用 | — | 尚无已处理的评审意见。 |')
  const body = initial.replace('assist 人工主导 | 20%', 'hint 人工独立 | 0%')
  assert.deepEqual(parseUsage(body), { status: 'complete', scores: [40, 0, 40, 35, null] })
  assert.deepEqual(parseUsage(body.replace('—', '0%')), partial)
  assert.deepEqual(parseUsage(body.replace('尚无已处理的评审意见。', '')), partial)
  assert.deepEqual(parseUsage(body.replace(/(?:hint 人工独立|pair 人工引导) \| \d+%/g, 'n/a 暂不适用 | —')), partial)
})

test('checks both ends of every level and the highest applicable badge', () => {
  for (const [label, low, high, color] of [
    ['hint 人工独立', 0, 10, 'ecfccb'],
    ['assist 人工主导', 15, 25, 'fef9c3'],
    ['pair 人工引导', 30, 50, 'ffedd5'],
    ['copilot 人工把关', 55, 85, 'fee2e2'],
    ['auto 模型自主', 90, 100, 'ede9fe'],
  ]) {
    const level = label.split(' ')[0]
    const body = example.replace(/(?:pair 人工引导|assist 人工主导) \| \d+%/g, `${label} | ${low}%`)
      .replaceAll('pair', level).replaceAll('ffedd5', color)
    assert.deepEqual(parseUsage(body.replace(`${low}%`, `${high}%`)), {
      status: 'complete', scores: [high, low, low, low, low],
    })
  }
})

test('ignores examples in code blocks, comments, quotes and other headings', () => {
  const samples = [
    '````markdown\n```\n' + example + '\n````',
    '~~~markdown\n' + example + '\n~~~',
    '<!--\n' + example + '\n-->',
    example.replace(/^/gm, '> '),
    example.replace(/^/gm, '    '),
    example.replace('## AI Usage', '### AI Usage'),
    example.replace('## AI Usage', '## Human and Agent Roles'),
  ]
  for (const body of [null, '', 'No AI Usage section', ...samples]) assert.deepEqual(parseUsage(body), missing)
  for (const sample of samples.slice(0, 5)) assert.deepEqual(parseUsage(sample + '\n\n' + example), complete)
  assert.deepEqual(parseUsage('## AI Usage\n\n' + samples[1]), partial)
})

test('rejects incomplete, duplicate, out-of-order and misplaced rows without returning any scores', () => {
  const review = example.split('\n').at(-1)
  for (const body of [
    '## AI Usage',
    example + '\n' + example,
    example + '\n' + review,
    example.replace(review, ''),
    example.replace(review, '## Other\n' + review),
    example.replace('testing 验收测试', 'design 方案设计'),
    example.replace(/(\| design .+)\n(\| testing .+)/, '$2\n$1'),
    example.replace('阶段', '其他'),
    example.replace('|:--|:--|--:|:--|', ''),
    example.replace('35%', '?%'),
    example.replace('35%', '34%'),
    example.replace('35%', '55%'),
    example.replace('35%', '105%'),
    example.replace('人工引导', '模型自主'),
    example.replace('assist 人工主导', '待填级别'),
    ...['', '待填说明', '—', 'TBD', '<!-- private text -->'].map(text => example.replace(/The author identified[^|]+/, text)),
  ]) assert.deepEqual(parseUsage(body), partial)
})

test('a declaration must agree with the table, badge URL and version', () => {
  for (const body of [
    example.replace('<!-- ai-declaration:start -->', ''),
    example.replace('<!-- ai-declaration:end -->', ''),
    example.replace('AI-DECLARATION: pair', 'AI-DECLARATION: auto'),
    example.replace('DECLARATION-pair', 'DECLARATION-auto'),
    example.replace('0.1.2', '0.1.0'),
    example.replace('`pair`', '`auto`'),
    example.replace('pair 人工引导 | 35%', 'auto 模型自主 | 100%'),
    example.replace(/^\[!\[.+$/m, '<!-- $& -->'),
  ]) assert.deepEqual(parseUsage(body), partial)
})
