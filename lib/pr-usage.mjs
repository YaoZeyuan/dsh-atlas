export const stages = ['breakdown', 'design', 'testing', 'implementation', 'review']
export const levels = ['hint', 'assist', 'pair', 'copilot', 'auto']

const stageNames = ['问题拆解', '方案设计', '验收测试', '技术实现', '评审处理']
const levelNames = ['人工独立', '人工主导', '人工引导', '人工把关', '模型自主']
export const ceilings = [10, 25, 50, 85, 100]
const colors = ['ecfccb', 'fef9c3', 'ffedd5', 'fee2e2', 'ede9fe']
const start = '<!-- ai-declaration:start -->'
const end = '<!-- ai-declaration:end -->'

// Keep the two standalone declaration markers. Examples in fences or comments are not submissions.
function markdownLines(body) {
  let fence
  let inComment = false
  return body.split(/\r\n?|\n/).map(line => {
    const delimiter = /^ {0,3}(```+|~~~+)(.*)$/.exec(line)
    if (fence) {
      if (delimiter?.[1].startsWith(fence) && !delimiter[2].trim()) fence = undefined
      return ''
    }
    if (!inComment && delimiter) {
      fence = delimiter[1]
      return ''
    }
    if (/^(?: {4}|\t)/.test(line) && !inComment) return ''
    if (!inComment && [start, end].includes(line.trim())) return line.trim()

    let text = ''
    for (const part of line.split(/(<!--|-->)/)) {
      if (part === '<!--') inComment = true
      else if (part === '-->') inComment = false
      else if (!inComment) text += part
    }
    return text.trim()
  })
}

function cells(line) {
  if (!line?.startsWith('|') || !line.endsWith('|')) return []
  return line.slice(1, -1).split(/(?<!\\)\|/).map(cell => cell.trim())
}

function scoreRow(line, index) {
  const row = cells(line)
  const [stage, level, value, decision] = row
  if (row.length !== 4 || stage !== `${stages[index]} ${stageNames[index]}`) return
  if (!/\p{L}/u.test(decision) || /待填|^(?:todo|tbd|n\/a|<description>)$/i.test(decision)) return
  if (level === 'n/a 暂不适用' && value === '—') return null
  if (!/^(?:0|[1-9]\d?|100)%$/.test(value)) return
  const score = Number(value.slice(0, -1))
  const rank = ceilings.findIndex(max => score <= max)
  if (score % 5 === 0 && level === `${levels[rank]} ${levelNames[rank]}`) return score
}

function matchesDeclaration(lines, rank) {
  const level = levels[rank]
  const color = colors[rank]
  const url = `https://img.shields.io/badge/䷼%20AI--DECLARATION-${level}-${color}?labelColor=${color}`
  const [open, badge, declaration, close] = lines
  return lines.length === 4 && open === start && close === end &&
    badge === `[![AI-DECLARATION: ${level}](${url})](https://ai-declaration.md)` &&
    declaration === '**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `' + level + '`'
}

/** Return only complete stage scores. A null entry means the stage was declared inapplicable. */
export function parseUsage(body) {
  const lines = markdownLines(body ?? '')
  const headings = lines.flatMap((line, i) => /^##\s+AI\s+Usage(?:\s+#+)?$/.test(line) ? [i] : [])
  if (!headings.length) return { status: 'missing', scores: null }
  const partial = { status: 'partial', scores: null }
  if (headings.length !== 1) return partial

  const section = lines.slice(headings[0] + 1)
  const next = section.findIndex(line => /^#{1,2}(?:\s|$)/.test(line))
  if (next !== -1) section.length = next
  const table = section.findIndex(line => line.startsWith('|'))
  if (table < 0 || cells(section[table]).join('|') !== '阶段|级别|AI 参与度|决策记录') return partial
  const divider = cells(section[table + 1])
  if (divider.length !== 4 || !divider.every(cell => /^:?-+:?$/.test(cell))) return partial
  const scores = stages.map((_, i) => scoreRow(section[table + 2 + i], i))
  if (scores.includes(undefined)) return partial
  const rest = section.slice(table + 2 + stages.length)
  if (rest.some(line => line.startsWith('|') || line === start || line === end || line.includes('AI-DECLARATION:') || line.startsWith('**AI declaration**'))) return partial

  const applicable = scores.filter(score => score !== null)
  if (!applicable.length) return partial
  const highest = Math.max(...applicable)
  const rank = ceilings.findIndex(max => highest <= max)
  if (!matchesDeclaration(section.slice(0, table).filter(Boolean), rank)) return partial
  return { status: 'complete', scores }
}
