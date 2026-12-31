import { ceilings, levels, parseUsage, stages } from './pr-usage.mjs'

export { levels, stages }

/** Keep unmatched observations and publish only the PR index and derived scores. */
export function attachUsage(records, bodies) {
  return records.map(record => {
    const { number, sha, date, title, kind, category } = record
    const { status, scores } = bodies.has(number) ? parseUsage(bodies.get(number)) : { status: record.status ?? 'unavailable', scores: record.scores ?? null }
    return { number, sha, date, title, kind, category, status, scores }
  })
}

function stageDistribution(complete, stage, index) {
  const scores = complete.map(record => record.scores[index]).filter(score => score !== null).sort((a, b) => a - b)
  const n = scores.length
  const counts = levels.map(() => 0)
  for (const score of scores) counts[ceilings.findIndex(max => score <= max)]++

  const sum = scores.reduce((total, score) => total + score, 0)
  const mean = n ? Math.round(sum * 10 / n) / 10 : null
  const median = n ? (scores[Math.floor((n - 1) / 2)] + scores[Math.floor(n / 2)]) / 2 : null
  return { stage, n, na: complete.length - n, mean, median, counts }
}

/** Compliance uses available bodies. Stage statistics use applicable scores in complete declarations. */
export function summarize(records) {
  const total = records.length
  const unavailable = records.filter(record => record.status === 'unavailable').length
  const available = total - unavailable
  const missing = records.filter(record => record.status === 'missing').length
  const partial = records.filter(record => record.status === 'partial').length
  const complete = records.filter(record => record.status === 'complete')
  return {
    total, unavailable, available, missing, partial, complete: complete.length,
    compliance: available ? Math.round(complete.length * 1000 / available) / 10 : null,
    distribution: stages.map((stage, index) => stageDistribution(complete, stage, index)),
  }
}
