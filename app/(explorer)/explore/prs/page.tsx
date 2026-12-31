import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Metadata } from 'next'

import { PullRequests } from '@/app/_components/pull-requests'
import { getCatalog } from '@/lib/catalog'
import { isPublicSite } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Pull request history',
  description: 'Browse the public DeepSeek Harness history by category, month, week or day.',
  alternates: isPublicSite ? { canonical: '/explore/prs' } : undefined,
}

export default async function PullRequestPage() {
  const catalog = await getCatalog()
  const snapshot = JSON.parse(await readFile(path.join(process.cwd(), 'public/data/pull-requests.json'), 'utf8'))
  if (snapshot.sourceRevision !== catalog.sourceRevision) throw new Error('Mismatched Atlas snapshots')

  return <PullRequests snapshot={snapshot} repository={catalog.sourceRepository} />
}
