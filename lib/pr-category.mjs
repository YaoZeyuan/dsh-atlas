export const categories = ['feat', 'fix', 'refactor', 'docs', 'test', 'other']

/** Classify the conventional prefix only, without inferring intent from the rest of a title. */
export function categoryFor(title) {
  const prefix = /^([a-z]+)(?:\([^)]+\))?!?:/i.exec(title)?.[1].toLowerCase()
  return categories.includes(prefix) ? prefix : 'other'
}

/** Convert a Git committer timestamp in seconds to its UTC+8 calendar day. */
export function localDay(epoch) {
  return new Date((Number(epoch) + 8 * 3600) * 1000).toISOString().slice(0, 10)
}
