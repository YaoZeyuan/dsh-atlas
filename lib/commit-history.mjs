import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { categoryFor, localDay } from './pr-category.mjs'

const git = promisify(execFile)

/** Walk oldest mainline changes first so later merges cannot claim shared commits or direct pushes. */
function assignPullRequests(graph, revision, records) {
  const pulls = new Map(records.map(row => [row.sha, row.number]))
  const mainline = []
  for (let sha = revision; sha; ) {
    const commit = graph.get(sha)
    if (!commit) throw new Error('Incomplete first-parent history at ' + sha)
    mainline.push(sha)
    sha = commit.parents[0]
  }

  const visited = new Set()
  for (const head of mainline.reverse()) {
    const pending = [head]
    while (pending.length) {
      const sha = pending.pop()
      if (visited.has(sha)) continue
      const commit = graph.get(sha)
      if (!commit) throw new Error('Incomplete merge history at ' + sha)
      visited.add(sha)
      commit.pr = pulls.get(head)
      pending.push(...commit.parents)
    }
  }
}

/** Preserve the Git subject even on PR merges. Use commit time for display and ancestry for attribution. */
export function parseCommits(output, revision, records) {
  const graph = new Map()
  const fields = output.split('\0')
  for (let i = 0; i < fields.length - 1; i += 4) {
    const [sha, parents, timestamp, title] = fields.slice(i, i + 4)
    graph.set(sha, { sha, parents: parents ? parents.split(' ') : [], timestamp: Number(timestamp), title })
  }
  assignPullRequests(graph, revision, records)
  const commits = [...graph.values()]
    .sort((a, b) => a.timestamp - b.timestamp || a.sha.localeCompare(b.sha))
    .map(({ sha, parents, timestamp, title, pr }) => ({
      date: localDay(timestamp), sha, title, category: parents.length > 1 ? 'merge' : categoryFor(title),
      ...(pr !== undefined && { pr }),
    }))
  return { sourceRevision: revision, since: commits[0].date, through: commits.at(-1).date, records: commits }
}

/** Collect each reachable SHA once, with no commit bodies or author fields. */
export async function scanCommits(source, revision, records) {
  const args = ['-C', source, 'log', '--topo-order', '-z', '--format=%H%x00%P%x00%ct%x00%s', revision]
  const { stdout } = await git('git', args, { maxBuffer: 64 * 1024 * 1024 })
  return parseCommits(stdout, revision, records)
}
