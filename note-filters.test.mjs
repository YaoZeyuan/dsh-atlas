import assert from 'node:assert/strict'
import test from 'node:test'

import { filterNotes } from './lib/note-filters.ts'

const archived = {
  category: 'bug-fix', status: 'implemented', lifecycle: 'archived',
  title: { en: 'Sync retry', zh: '重试' }, summary: { en: 'Timeout', zh: '同步超时' },
}
const active = { ...archived, lifecycle: 'implemented', category: 'feature' }
const proposal = { ...archived, status: 'proposed', lifecycle: 'proposed' }
const rejected = {
  category: 'bug-fix', status: 'rejected', lifecycle: 'rejected',
  title: { en: 'Login', zh: '登录' }, summary: { en: 'Expired token', zh: '令牌过期' },
}
const notes = [archived, active, proposal, rejected]
const filters = {
  search: '',
  categories: new Set(['bug-fix', 'feature']),
  statuses: new Set(['implemented', 'rejected']),
  lifecycles: new Set(['archived', 'proposed', 'rejected']),
}

test('selections match any value within a menu and must satisfy both menus', () => {
  assert.deepEqual(filterNotes(notes, filters), [archived, rejected])
})

test('clearing one menu keeps the other menu applied', () => {
  assert.deepEqual(filterNotes(notes, { ...filters, statuses: new Set() }), [archived, proposal, rejected])
  assert.deepEqual(filterNotes(notes, { ...filters, lifecycles: new Set() }), [archived, active, rejected])
})

test('implemented status includes archived notes while implemented lifecycle excludes them', () => {
  const implemented = { ...filters, statuses: new Set(['implemented']), lifecycles: new Set() }
  assert.deepEqual(filterNotes(notes, implemented), [archived, active])
  assert.deepEqual(filterNotes(notes, { ...implemented, lifecycles: new Set(['implemented']) }), [active])
})

test('bilingual search intersects categories and menu selections', () => {
  const options = { ...filters, categories: new Set(['bug-fix']), lifecycles: new Set() }
  for (const search of ['  SYNC  ', '重试', 'timeout', '同步超时']) {
    assert.deepEqual(filterNotes(notes, { ...options, search }), [archived])
  }
  assert.deepEqual(filterNotes(notes, { ...options, search: 'missing' }), [])
  assert.deepEqual(filterNotes(notes, { ...options, categories: new Set() }), [])
})
