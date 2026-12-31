import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { categoryFor, localDay } from './pr-category.mjs'
import { collectSignals } from './pr-signals.mjs'

const git = promisify(execFile)

/** Git subjects identify candidates. A number alone cannot identify a PR in a different repository. */
export function parseHistory(output) {
  const records = []
  const seen = new Set()
  let skipped = 0
  const fields = output.split('\0')
  for (let i = 0; i < fields.length - 1; i += 4) {
    const [sha, timestamp, subject, message] = fields.slice(i, i + 4)
    const date = localDay(timestamp)
    const merge = /^Merge pull request #([1-9]\d*) from \S/.exec(subject)
    const suffix = /\(#([1-9]\d*)\)\s*$/.exec(subject)
    const candidate = /-\s+#([1-9]\d*)\s*$/.exec(subject)
    const match = merge || suffix || candidate
    if (!match) { skipped++; continue }
    const number = Number(match[1])
    const title = merge ? message.trim().split('\n')[0] || subject : subject.slice(0, match.index).trim()
    if (!title || !Number.isSafeInteger(number)) { skipped++; continue }
    if (seen.has(number)) throw new Error('Ambiguous master history for PR #' + number)
    seen.add(number)
    const kind = merge ? 'merge' : suffix ? 'suffix' : 'candidate'
    records.push({ number, date, sha, title, kind, category: categoryFor(title), status: 'unavailable', scores: null })
  }
  const since = records.reduce((first, row) => !first || row.date < first ? row.date : first, null)
  return { records, skipped, since }
}

export async function scanPullRequests(source, revision) {
  const { stdout: shallow } = await git('git', ['-C', source, 'rev-parse', '--is-shallow-repository'])
  if (shallow.trim() === 'true') {
    throw new Error('PR history requires a full commit history. Run pnpm sync or unshallow the source checkout.')
  }
  const args = ['-C', source, 'log', '--first-parent', '-z', '--format=%H%x00%ct%x00%s%x00%b', revision]
  const { stdout } = await git('git', args, { maxBuffer: 64 * 1024 * 1024 })
  const { records, skipped, since } = parseHistory(stdout)
  if (!since) throw new Error('No identifiable pull requests on the source first-parent history')
  const signals = await collectSignals(source, revision, records)
  for (const row of records) {
    if (signals.has(row.sha)) row.signals = signals.get(row.sha)
  }
  const { stdout: epoch } = await git('git', ['-C', source, 'show', '-s', '--format=%ct', revision])
  return { sourceRevision: revision, since, through: localDay(epoch), skipped, records }
}
