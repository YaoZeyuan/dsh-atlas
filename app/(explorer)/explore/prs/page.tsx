import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Metadata } from 'next'

import { PullRequests } from '@/app/_components/pull-requests'
import { getCatalog, getSkillBody } from '@/lib/catalog'
import { parseUsage } from '@/lib/pr-usage.mjs'
import { isPublicSite } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Pull requests and AI contributions',
  description: 'Explore DeepSeek Harness master history, PR description coverage and reported AI involvement in five stages.',
  alternates: isPublicSite ? { canonical: '/explore/prs' } : undefined,
}

export default async function PullRequestPage() {
  const catalog = await getCatalog()
  const snapshot = JSON.parse(await readFile(path.join(process.cwd(), 'public/data/pull-requests.json'), 'utf8'))
  if (snapshot.sourceRevision !== catalog.sourceRevision) throw new Error('Mismatched Atlas snapshots')

  // The retrospective worked example predates the policy. Keep it outside the observations.
  const skill = catalog.skills.find(item => item.name === 'dsh-pr-description')
  const text = skill ? (await getSkillBody(skill.bodyPath)).content : ''
  const example = /records of #6013:\s*```markdown\s*([\s\S]*?)```/.exec(text)
  const sample = example ? parseUsage(example[1]).scores : null

  return <PullRequests snapshot={snapshot} repository={catalog.sourceRepository} sample={sample} />
}
