// Keep raw descriptions in memory, out of generated site assets.
function collector(records) {
  const expected = new Map()
  for (const { number, sha } of records) {
    if (!Number.isSafeInteger(number) || number < 1 || !/^[0-9a-f]{40}$/.test(sha)) {
      throw new Error('Expected a PR number and full merge commit SHA')
    }
    if (expected.has(number) && expected.get(number) !== sha) {
      throw new Error(`Conflicting merge commits for PR #${number}`)
    }
    expected.set(number, sha)
  }

  let seen = false
  const bodies = new Map()
  return {
    add(entries) {
      if (!Array.isArray(entries)) throw new Error('Expected a JSON array of pull requests')
      for (const pr of entries) {
        seen = true
        if (!expected.has(pr?.number)) continue
        if (pr.__typename === 'Discussion' || /\/discussions\//.test(pr.html_url ?? pr.url)) continue
        const mergedAt = pr.merged_at ?? pr.mergedAt
        const sha = pr.merge_commit_sha ?? pr.mergeCommit?.oid
        if (typeof mergedAt !== 'string' || !Number.isFinite(Date.parse(mergedAt)) || sha !== expected.get(pr.number)) continue
        if (!Object.hasOwn(pr, 'body')) continue
        if (pr.body !== null && typeof pr.body !== 'string') {
          throw new Error(`Invalid body for PR #${pr.number}`)
        }
        if (bodies.has(pr.number) && bodies.get(pr.number) !== pr.body) {
          throw new Error(`Conflicting bodies for PR #${pr.number}`)
        }
        bodies.set(pr.number, pr.body)
      }
    },
    finish() {
      if (seen && !bodies.size) {
        throw new Error('No matching merged PRs with bodies. Check repository, numbers, merge SHAs and export fields.')
      }
      return bodies
    },
  }
}

/** Match a REST or gh PR export, including pages from gh api --paginate --slurp. */
export function matchBodies(records, entries) {
  const result = collector(records)
  result.add(Array.isArray(entries) ? entries.flat() : entries)
  return result.finish()
}
