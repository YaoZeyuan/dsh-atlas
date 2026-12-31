import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const git = promisify(execFile)
const coauthor = /^Co-authored-by:[ \t]+(?:DeepSeek Harness|Claude(?: Code)?|(?:OpenAI )?Codex|(?:GitHub )?Copilot)(?:\[bot\])?[ \t]+<[^<>\s]+@[^<>\s]+>[ \t]*$/im
const botFix = /\b(?:address|fix|resolve) (?:the )?(?:@?ds-review-bot\b|bot (?:comments?|feedback|findings?)(?=$|[.:,+]| \+))/
const chineseFix = /(?:处理|修复|回应)\s*@?ds-review-bot\s*(?:意见|反馈|建议|评论)/
const codexFix = /\b(?:address|fix|resolve) (?:the )?codex review(?: (?:comments?|feedback|findings?|suggestions?|nits?|round \d+))?(?:[.:,]| of | — |$)/
const codexTag = /\(codex review(?: round \d+| follow-up)?\)$/
const codexFindings = /\b(?:fix|address|resolve)\b.*\b(?:comments?|findings?|feedback|suggestions?) from (?:the )?(?:\w+ )?codex review\b/

function mentionsReview(message) {
  return message.toLowerCase().split('\n').some(line => {
    if (/^merge (?:pull request|branch|remote-tracking branch) /.test(line)) return false
    return botFix.test(line) || chineseFix.test(line) || codexFix.test(line) || codexFindings.test(line) || codexTag.test(line)
  })
}

/** Assign each commit to its first mainline change, including direct pushes without a PR number. */
export function attributeSignals(output, revision, records) {
  const graph = new Map()
  const fields = output.split('\0')
  for (let i = 0; i < fields.length - 1; i += 3) {
    const [sha, parents, message] = fields.slice(i, i + 3)
    graph.set(sha, { parents: parents ? parents.split(' ') : [], review: mentionsReview(message), coauthor: coauthor.test(message) })
  }

  const mainline = []
  for (let sha = revision; sha; ) {
    const commit = graph.get(sha)
    if (!commit) throw new Error('Cannot follow the first parent to the root commit')
    mainline.push(sha)
    sha = commit.parents[0]
  }

  for (const merge of mainline.reverse()) {
    const pending = [merge]
    while (pending.length) {
      const commit = graph.get(pending.pop())
      if (!commit || commit.owner) continue
      commit.owner = merge
      pending.push(...commit.parents)
    }
  }

  const included = new Set(records.map(record => record.sha))
  const results = new Map()
  // The log is in reverse topological order, so the first evidence for each category wins.
  for (const [sha, { owner, review, coauthor }] of graph) {
    if (!included.has(owner) || (!review && !coauthor)) continue
    const evidence = results.get(owner) ?? {}
    if (review) evidence.review ??= sha
    if (coauthor) evidence.coauthor ??= sha
    results.set(owner, evidence)
  }
  return results
}

/** Return only the full SHAs for explicit review fixes and co-author trailers. */
export async function collectSignals(source, revision, records) {
  const { stdout } = await git('git', [
    '-C', source, 'log', '--topo-order', '--reverse', '-z', '--format=%H%x00%P%x00%B', revision,
  ], { maxBuffer: 64 * 1024 * 1024 })
  return attributeSignals(stdout, revision, records)
}
