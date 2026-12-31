type MergeRecord = { number: number, sha: string }
export function matchBodies(records: MergeRecord[], entries: unknown): Map<number, string | null>
