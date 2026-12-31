'use client'

import Link from 'next/link'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { groupNoteActivity, type NotePeriod } from '@/lib/note-activity'
import { matchBodies } from '@/lib/pr-bodies.mjs'
import { attachUsage, levels, summarize, type PrRecord } from '@/lib/pr-stats.mjs'
import styles from './pull-requests.module.css'

interface Snapshot {
  sourceRevision: string
  since: string
  through: string
  skipped: number
  records: PrRecord[]
}

const types = ['feat', 'fix', 'refactor', 'test', 'docs', 'perf', 'other']
const stageNames = {
  en: ['Breakdown', 'Design', 'Testing', 'Implementation', 'Review'],
  zh: ['问题拆解', '方案设计', '验收测试', '技术实现', '评审处理'],
}
const ranges = ['0–10%', '15–25%', '30–50%', '55–85%', '90–100%']
const rowLimit = 15
const num = (n: number) => n.toLocaleString('en-US')
const percent = (n: number | null) => n === null ? '—' : n + '%'

function category(row: PrRecord) {
  const prefix = /^([a-z]+)(?:\(.+?\))?!?:/i.exec(row.title)?.[1].toLowerCase()
  return prefix && types.includes(prefix) ? prefix : 'other'
}

function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener)
  window.addEventListener('atlas:view', listener)
  return () => {
    window.removeEventListener('popstate', listener)
    window.removeEventListener('atlas:view', listener)
  }
}

function changeLanguage(chinese: boolean) {
  const url = new URL(window.location.href)
  if (chinese) url.searchParams.set('lang', 'zh')
  else url.searchParams.delete('lang')
  window.history.replaceState(null, '', url)
  window.dispatchEvent(new Event('atlas:view'))
}

function inPeriod(row: PrRecord, period: NotePeriod | null) {
  return !period || (row.date >= period.start && row.date <= period.end)
}

export function PullRequests({ snapshot, repository, sample }: {
  snapshot: Snapshot
  repository: string
  sample: (number | null)[] | null
}) {
  const zh = useSyncExternalStore(subscribe, () => new URLSearchParams(window.location.search).get('lang') === 'zh', () => false)
  const t = (en: string, cn: string) => zh ? cn : en
  const labels = stageNames[zh ? 'zh' : 'en']
  const statusNames = {
    complete: t('Complete', '完整声明'), partial: t('Incomplete', '格式不完整'),
    missing: t('No section', '无声明章节'), unavailable: t('Unavailable', '未取得正文'),
  }
  const [imported, setImported] = useState<{ records: PrRecord[], matched: number } | null>(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [interval, setInterval] = useState<'week' | 'month'>('week')
  const [metric, setMetric] = useState<'' | 'review' | 'coauthor'>('')
  const [period, select] = useState<NotePeriod | null>(null)
  const [type, setType] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [evidence, setEvidence] = useState<'' | 'review' | 'coauthor'>('')
  const [limit, setLimit] = useState(rowLimit)
  const fileInput = useRef<HTMLInputElement>(null)
  const records = imported?.records ?? snapshot.records
  const filtered = useMemo(() => type ? records.filter(row => category(row) === type) : records, [records, type])
  const periods = useMemo(() => groupNoteActivity(
    metric ? filtered.filter(row => row.signals?.[metric]) : filtered, snapshot.since, snapshot.through, interval),
    [filtered, metric, snapshot.since, snapshot.through, interval])
  const high = Math.max(1, ...periods.map(item => item.count))
  const dated = useMemo(() => records.filter(row => inPeriod(row, period)), [records, period])
  const current = useMemo(() => filtered.filter(row => inPeriod(row, period)), [filtered, period])
  const totals = useMemo(() => summarize(current), [current])
  const review = current.filter(row => row.signals?.review).length
  const coauthor = current.filter(row => row.signals?.coauthor).length
  const rows = current.filter(row => (!evidence || row.signals?.[evidence]) && (!status || status === row.status) &&
    ('#' + row.number + ' ' + row.title + ' ' + row.sha).toLowerCase().includes(query.trim().toLowerCase()))
  const candidates = current.filter(row => row.kind === 'candidate').length
  const span = (period?.start ?? snapshot.since) + ' – ' + (period?.end ?? snapshot.through)
  const typeNames = zh ? ['新功能', '修复', '重构', '测试', '文档', '性能', '其他'] : ['Features', 'Fixes', 'Refactors', 'Tests', 'Docs', 'Performance', 'Other']
  const resetList = () => { setLimit(rowLimit); setQuery(''); setStatus(''); setEvidence('') }

  async function importFile(file: File) {
    setBusy(true)
    setError(false)
    try {
      const bodies = matchBodies(snapshot.records, JSON.parse(await file.text()))
      if (!bodies.size) throw new Error('No matches')
      setImported({ records: attachUsage(snapshot.records, bodies), matched: bodies.size })
      resetList()
      select(null)
      setType('')
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  function exportSummary() {
    const report = { sourceRevision: snapshot.sourceRevision, span, type: type || 'all', candidates, review, coauthor, levels, ...totals }
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'dsh-pr-summary-' + snapshot.through + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section className={`shell ${styles.root}`} lang={zh ? 'zh-CN' : 'en'}>
      <header className={styles.hero}>
        <div>
          <div className="eyebrow">DSH / {t('Development activity', '开发活动')}</div>
          <h1>{t('Pull requests & AI usage', 'PR 活动与 AI 参与度')}</h1>
          <div className={styles.sub}>{span} · UTC+8 · master
            {type && ' · ' + type}
            {(period || type) && <button className={styles.link} onClick={() => { select(null); setType(''); resetList() }}>{t('Clear filters', '清除筛选')}</button>}
          </div>
          <p className={styles.intro}>{t('Counts come from Git merge history. The public mirror does not include the original PR descriptions.',
            '合入记录来自公开 Git 历史。原始 PR 正文和评审对话未随镜像公开。')}</p>
        </div>
        <div className={styles.actions}>
          <button onClick={() => changeLanguage(!zh)}>{t('中文', 'EN')}</button>
          <button onClick={exportSummary}>{t('Export summary', '导出统计')}</button>
          <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={event => {
            const file = event.target.files?.[0]
            if (file) void importFile(file)
            event.target.value = ''
          }} />
        </div>
      </header>
      {error && <p role="alert" className={styles.error}>{t('Import failed. Check the JSON fields, merge SHAs and repository. The previous data is unchanged.', '未能导入，请核对 JSON 字段、合并 SHA 和仓库。已保留原数据。')}</p>}
      {imported && <p role="status" className={styles.notice}>{t('Local file · matched PRs', '本地文件 · 匹配记录')} {num(imported.matched)}
        <button className={styles.link} onClick={() => { setImported(null); setError(false); resetList() }}>{t('Restore site data', '恢复网站数据')}</button></p>}
      <div className={styles.metrics}>
        {[
          [t('PR references', 'PR 记录'), num(totals.total), t('Uncertain titles', '非常规标题') + ' · ' + candidates],
          [t('Features', '新功能'), num(current.filter(row => category(row) === 'feat').length), t('Titles with feat prefix', '按 feat 标题前缀统计')],
          [t('Bot review mentions', '提及机器人评审'), num(review), t('PRs with explicit mentions', '仅计明确提及的 PR')],
          [t('AI co-author credits', 'AI 工具共同署名'), num(coauthor), t('By Co-authored-by trailer', '按共同署名字段统计')],
        ].map(([label, value, note]) => <div key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>)}
      </div>

      <div className={styles.grid}>
        <section className={styles.panel}>
          <div className={styles.heading}>
            <h2>{t('Mainline activity', '主线合入趋势')}</h2>
            <select className={styles.metric} aria-label={t('Chart metric', '图表指标')} value={metric}
              onChange={event => { setMetric(event.target.value as typeof metric); select(null); resetList() }}>
              <option value="">{t('All PRs', '全部 PR')}</option>
              <option value="review">{t('Bot review mentions', '机器人评审')}</option>
              <option value="coauthor">{t('AI co-author credits', 'AI 工具共同署名')}</option>
            </select>
            <div className="segmented">
              {(['week', 'month'] as const).map(unit => <button key={unit} aria-pressed={interval === unit} className={interval === unit ? 'active' : ''}
                onClick={() => { setInterval(unit); select(null); resetList() }}>{unit === 'week' ? t('Week', '按周') : t('Month', '按月')}</button>)}
            </div>
          </div>
          <div className={styles.scroll}>
            <div className={styles.bars} style={{ minWidth: periods.length * 49 }}>
              {periods.map(item => {
                const chosen = item.start === period?.start
                const title = item.start + ' – ' + item.end + ' · ' + item.count + ' PRs'
                return <button key={item.start} title={title} aria-label={title} aria-pressed={chosen} disabled={!item.count}
                  data-dim={!!period && !chosen} onClick={() => { select(chosen ? null : item); resetList(); if (!chosen) setEvidence(metric) }}>
                  <span className={styles.bar} style={{ height: item.count / high * 100 + '%' }}><b>{item.count}</b></span>
                  <span className={styles.tick}>{interval === 'week' ? item.start.slice(5).replace('-', '/') : item.start.slice(0, 7)}</span>
                </button>
              })}
            </div>
          </div>
          <p className={styles.sub}>{t('Select a bar to filter. Weeks begin on Monday. Edge periods may be partial.', '点击柱形筛选，再次点击取消。周一为每周起点，首尾可能不满一周或一月。')}</p>
        </section>
        <section className={styles.panel}>
          <div className={styles.heading}><h2>{t('Change types', '改动类型')}</h2><small>{t('By title prefix', '按标题前缀')}</small></div>
          <div className={styles.types}>{types.map((key, i) => {
            const count = dated.filter(row => category(row) === key).length
            return <button key={key} aria-pressed={type === key} disabled={!count && type !== key}
              onClick={() => { setType(key === type ? '' : key); resetList() }}>
              <span>{typeNames[i]}</span><i><span style={{ width: 100 * count / Math.max(dated.length, 1) + '%' }} /></i><b>{num(count)}</b>
            </button>
          })}</div>
        </section>
      </div>

      <section className={styles.panel}>
        <div className={styles.heading}>
          <h2>{t('Public evidence', '公开协作线索')}</h2>
          <a className={styles.link} href="#records">{t('Browse commits ↓', '查看记录 ↓')}</a>
        </div>
        <p className={styles.sub}>{t(
          'An explicit bot review or tool credit counts once per PR per category. A review bot may use rules alone. Silence in Git tells us nothing about AI use.',
          '同一 PR 在每类线索中只计一次。评审机器人可能只运行规则，提交里没有署名也不能说明没有使用 AI。')}</p>
        <div className={styles.evidence}>
          {(['review', 'coauthor'] as const).map(key => {
            const matches = current.filter(row => row.signals?.[key])
            return <article key={key}>
              <div className={styles.heading}>
                <h3>{key === 'review' ? t('Review bot', '机器人评审') : t('AI tool credited', 'AI 工具共同署名')} · {matches.length}</h3>
                {!!matches.length && <a href="#records" className={styles.link} onClick={() => { resetList(); setEvidence(key) }}>{t('View all', '查看全部')}</a>}
              </div>
              {matches.slice(0, 3).map(row => <a className={styles.proof} key={row.number}
                href={repository + '/commit/' + row.signals?.[key]} target="_blank" rel="noreferrer">
                <b>#{row.number}</b><span>{row.title}</span><code>{row.signals?.[key]?.slice(0, 8)} ↗</code>
              </a>)}
              {!matches.length && <p className={styles.sub}>{t('No matching commit messages.', '该范围未匹配到相关提交。')}</p>}
            </article>
          })}
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.heading}>
          <h2>{t('AI usage by stage', '分阶段 AI 参与度')}</h2>
          <div className={styles.actions}>
            {sample && !totals.complete && <Link className={styles.link} href="/skills/dsh-pr-description">{t('Scoring guide ↗', '评分规范 ↗')}</Link>}
            <button disabled={busy} onClick={() => fileInput.current?.click()}>{t('Import local JSON', '导入本地 JSON')}</button>
          </div>
        </div>
        <div className={styles.summary}>
          <span>{t('Descriptions', '正文覆盖')} <b>{num(totals.available)} / {num(totals.total)}</b></span>
          <span>{t('Format compliance', '格式合规率')} <b>{percent(totals.compliance)}</b></span>
          {totals.available > 0 && (['complete', 'partial', 'missing'] as const).map(key => <span key={key}>{statusNames[key]} <b>{totals[key]}</b></span>)}
        </div>
        {totals.complete > 0 ? <>
          <div className={styles.tableWrap}>
            <table>
              <caption>{t('PR counts by declared level · percentages describe participation in decisions and work.', '各档显示 PR 数量，百分比是对工作和决策参与度的估分。')}</caption>
              <thead><tr>
                <th>{t('Stage', '阶段')}</th>
                {levels.map((level, index) => <th key={level}>{level}<small>{ranges[index]}</small></th>)}
                <th>n/a</th><th>n</th><th>{t('Mean', '均值')}</th><th>{t('Median', '中位数')}</th>
              </tr></thead>
              <tbody>{totals.distribution.map((stage, i) => <tr key={stage.stage}>
                <th scope="row">{labels[i]}</th>
                {stage.counts.map((count, j) => <td key={j} style={{ background: 'rgb(23 105 223 / ' + (count / Math.max(1, stage.n) * 0.48) + ')' }}>{count}</td>)}
                <td>{stage.na}</td><td>{stage.n}</td><td>{percent(stage.mean)}</td><td>{percent(stage.median)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </> : <div className={styles.explain}>
          <div>
            <h3>{totals.available ? t('No complete disclosures', '暂时没有完整声明') : t('No PR descriptions available', '尚未取得 PR 正文')}</h3>
            <p>{t('The public mirror carries commits. Five-stage scores require the original AI Usage tables. Neither branch names nor bot comments can fill them in.',
              '公开镜像提供了提交记录。计算五阶段分布需要 PR 正文中的 AI Usage 表格，无法从分支名或机器人意见推算。')}</p>
          </div>
          {sample && <div className={styles.sample}>
            <small>{t('Guide example #6013 · excluded from statistics', '规范示例 #6013 · 不计入统计')}</small>
            <div>{sample.map((score, i) => <span key={labels[i]}>{labels[i]}<strong>{percent(score)}</strong></span>)}</div>
          </div>}
        </div>}
        <details>
          <summary>{t('Counting rules and local import', '统计口径与本地导入说明')}</summary>
          <p>{t('Format compliance is the share of retrieved descriptions with a complete v0.1.2 declaration, matching badge and five valid rows. Empty bodies count as missing. Only complete declarations contribute to stage distributions. Each stage excludes n/a and counts a declared 0%.',
            '格式合规率以取得的正文为分母，分子要求 v0.1.2 声明、最高等级徽章和有决策说明的五行分档均符合模板。空正文计为缺失。分布只包含完整声明，各阶段排除 n/a，保留真实的 0%。')}</p>
          <p>{t('A GitHub REST export or gh JSON array needs number, mergedAt, mergeCommit.oid and body. The PR number and full SHA must both match. Local data stays in this tab and vanishes on reload.',
            '可导入 GitHub REST 导出或含 number、mergedAt、mergeCommit.oid 和 body 的 gh JSON 数组。编号与合并 SHA 必须同时匹配。文件仅在浏览器内解析，刷新后清除。')}</p>
        </details>
      </section>

      <section id="records" className={styles.panel}>
        <div className={styles.heading}>
          <h2>{t('PR index', 'PR 索引')} <small>{num(rows.length)} / {num(totals.total)}</small></h2>
          <div className={styles.actions}>
            <input type="search" className="control" value={query} aria-label={t('Search PRs', '搜索 PR')} placeholder={t('Number, title or SHA', '编号、标题或 SHA')}
              onChange={event => { setQuery(event.target.value); setLimit(rowLimit) }} />
            <select className="control" aria-label={t('Evidence', '协作线索')} value={evidence} onChange={event => { setEvidence(event.target.value as typeof evidence); setLimit(rowLimit) }}>
              <option value="">{t('All records', '全部记录')}</option><option value="review">{t('Bot review', '机器人评审')}</option>
              <option value="coauthor">{t('AI co-author', 'AI 共同署名')}</option>
            </select>
            <select className="control" aria-label={t('Disclosure', '声明状态')} value={status} onChange={event => { setStatus(event.target.value); setLimit(rowLimit) }}>
              <option value="">{t('All statuses', '全部声明状态')}</option>
              {Object.entries(statusNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </div>
        </div>
        <p className={styles.sub}>{t('First-parent commits on master, by commit date. Links open the exact revision. A * marks a tentative title match. Unmatched commits in snapshot',
          '按 master 第一父链的提交日期统计，链接指向对应提交。* 表示非常规标题中的疑似编号。全量快照未识别的提交数')} · {snapshot.skipped}</p>
        <ul className={styles.list}>
          {rows.slice(0, limit).map(row => <li key={row.sha}>
            <time>{row.date}</time>
            <a href={repository + '/commit/' + row.sha} target="_blank" rel="noreferrer">
              <b>#{row.number}{row.kind === 'candidate' && '*'}</b> {row.title}
            </a>
            <div>{row.signals?.review && <a href={repository + '/commit/' + row.signals.review} target="_blank" rel="noreferrer">{t('Bot review ↗', '机器人评审 ↗')}</a>}
              {row.signals?.coauthor && <a href={repository + '/commit/' + row.signals.coauthor} target="_blank" rel="noreferrer">{t('AI credit ↗', 'AI 署名 ↗')}</a>}
              <span>{row.scores ? row.scores.map(percent).join(' · ') : statusNames[row.status]}</span>
            </div>
          </li>)}
        </ul>
        {!rows.length && <p>{t('No matching references.', '没有符合筛选条件的记录。')}</p>}
        {rows.length > limit && <button className={styles.link} onClick={() => setLimit(limit + rowLimit)}>{t('Show more', '显示更多')} ↓</button>}
      </section>
    </section>
  )
}
