import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { collectSignals } from './pr-signals.mjs'

const git = promisify(execFile)
// First full Beijing day after #6524 reached master. Make incomplete shallow histories fail visibly.
export const since = '2026-10-20'
const policyMerge = '473b3d360c9c1be09b1d647feb078e6be012dee0'

function localDay(epoch) {
  return new Date((Number(epoch) + 8 * 3600) * 1000).toISOString().slice(0, 10)
}

/** Git subjects identify candidates. A number alone cannot identify a PR in a different repository. */
export function parseHistory(output) {
  const records = []
  const seen = new Set()
  let skipped = 0
  for (const entry of output.split('\x1e').slice(1)) {
    const [sha, timestamp, subject, message] = entry.split('\0')
    const date = localDay(timestamp)
    if (date < since) continue
    const merge = /^Merge pull request #(\d+) from /.exec(subject)
    const suffix = /\(#(\d+)\)\s*$/.exec(subject)
    const candidate = /-\s*#(\d+)\s*$/.exec(subject)
    const match = merge || suffix || candidate
    if (!match) { skipped++; continue }
    const number = Number(match[1])
    if (seen.has(number)) throw new Error('Ambiguous master history for PR #' + number)
    seen.add(number)
    const title = merge ? message.trim().split('\n')[0] || subject : subject.slice(0, match.index).trim()
    const kind = merge ? 'merge' : suffix ? 'suffix' : 'candidate'
    records.push({ number, date, sha, title, kind, status: 'unavailable', scores: null })
  }
  return { records, skipped }
}

export async function scanPullRequests(source, revision) {
  const args = ['-C', source, 'log', '--first-parent', '--format=%x1e%H%x00%ct%x00%s%x00%b', policyMerge + '..' + revision]
  let stdout
  try {
    const result = await git('git', args, { maxBuffer: 64 * 1024 * 1024 })
    stdout = result.stdout
  } catch (cause) {
    throw new Error('Cannot read master history back to #6524. Refresh the source with pnpm sync.', { cause })
  }
  const { records, skipped } = parseHistory(stdout)
  const signals = await collectSignals(source, revision, policyMerge, records)
  for (const row of records) {
    if (signals.has(row.sha)) row.signals = signals.get(row.sha)
  }
  const { stdout: epoch } = await git('git', ['-C', source, 'show', '-s', '--format=%ct', revision])
  return { sourceRevision: revision, since, through: localDay(epoch), skipped, records }
}
