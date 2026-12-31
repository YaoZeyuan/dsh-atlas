export const stages: ['breakdown', 'design', 'testing', 'implementation', 'review']
export const levels: ['hint', 'assist', 'pair', 'copilot', 'auto']
export const ceilings: number[]
export function parseUsage(body: string | null):
  | { status: 'missing' | 'partial', scores: null }
  | { status: 'complete', scores: (number | null)[] }
