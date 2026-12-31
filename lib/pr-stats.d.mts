export { levels, stages } from './pr-usage.mjs'

export type PrRecord = {
  number: number
  sha: string
  date: string
  title: string
  category: 'feat' | 'fix' | 'refactor' | 'docs' | 'test' | 'other'
  signals?: { review?: string, coauthor?: string }
  kind: 'merge' | 'suffix' | 'candidate'
  status: 'unavailable' | 'missing' | 'partial' | 'complete'
  scores: (number | null)[] | null
}

export function attachUsage(records: PrRecord[], bodies: Map<number, string | null>): PrRecord[]
export function summarize(records: PrRecord[]): {
  total: number
  unavailable: number
  available: number
  missing: number
  partial: number
  complete: number
  compliance: number | null
  distribution: {
    stage: string
    n: number
    na: number
    mean: number | null
    median: number | null
    counts: number[]
  }[]
}
