import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { resolveLanguage } from './lib/language.ts'

test('language selection respects links, deliberate choices, then the ordered browser preferences', () => {
  assert.equal(resolveLanguage('en', 'zh', ['zh-CN']), 'en')
  assert.equal(resolveLanguage('zh', 'en', ['en']), 'zh')
  assert.equal(resolveLanguage(null, 'en', ['zh-TW']), 'en')
  assert.equal(resolveLanguage('unknown', null, ['ja', 'zh-Hans-CN', 'en-US']), 'zh')
  assert.equal(resolveLanguage(null, null, ['en-GB', 'zh-HK']), 'en')
  assert.equal(resolveLanguage(null, null, ['ZH-tw']), 'zh')
  assert.equal(resolveLanguage(null, null, ['it']), 'en')
})

test('both UI dictionaries have matching keys and template variables', () => {
  function inventory(locale) {
    const dictionary = JSON.parse(readFileSync(new URL('./locales/' + locale + '.json', import.meta.url)))
    delete dictionary.skillSummaries
    function visit(obj) {
      return Object.fromEntries(Object.entries(obj).map(([key, value]) => {
        if (typeof value !== 'string') return [key, visit(value)]
        assert.ok(value.trim(), key)
        return [key, (value.match(/{\w+}/g) ?? []).sort()]
      }))
    }
    return visit(dictionary)
  }
  assert.deepEqual(inventory('zh-cn'), inventory('en'))
})
