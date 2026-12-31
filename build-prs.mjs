import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

import { matchBodies } from './lib/pr-bodies.mjs'
import { scanCommits } from './lib/commit-history.mjs'
import { categories } from './lib/pr-category.mjs'
import { scanPullRequests } from './lib/pr-history.mjs'
import { attachUsage, summarize } from './lib/pr-stats.mjs'

const { values } = parseArgs({ options: {
  source: { type: 'string', default: '../deepseek-harness' },
  input: { type: 'string' },
  write: { type: 'boolean' },
} })
if (values.input && values.write) throw new Error('Local PR exports cannot be written to the public index')
const revision = execFileSync('git', ['-C', values.source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const snapshot = await scanPullRequests(values.source, revision)
const commits = await scanCommits(values.source, revision, snapshot.records)
if (values.input) {
  const bodies = matchBodies(snapshot.records, JSON.parse((await readFile(values.input, 'utf8')).replace(/^\uFEFF/, '')))
  if (!bodies.size) throw new Error('No matching merged pull requests in the specified source')
  snapshot.records = attachUsage(snapshot.records, bodies)
}

if (values.write) {
  const data = new URL('./public/data/', import.meta.url)
  const catalog = JSON.parse(await readFile(new URL('catalog.json', data), 'utf8'))
  if (revision !== catalog.sourceRevision) throw new Error('PR history and catalog must use the same revision')
  await writeFile(new URL('pull-requests.json', data), JSON.stringify(snapshot) + '\n')
  await writeFile(new URL('commits.json', data), JSON.stringify(commits) + '\n')
}
const { records, ...metadata } = snapshot
console.log(JSON.stringify({
  ...metadata,
  categories: Object.fromEntries(categories.map(category => [category, records.filter(row => row.category === category).length])),
  candidates: records.filter(row => row.kind === 'candidate').length,
  commits: commits.records.length,
  merges: commits.records.filter(row => row.category === 'merge').length,
  ...(values.input ? summarize(records) : { total: records.length }),
}, null, 2))
