import type { Metadata } from 'next'

import { JsonLd } from '@/app/_components/page-frame'
import { absoluteUrl, isPublicSite, siteName } from '@/lib/site'

const title = 'Skills explorer'
const description = 'Search DeepSeek Harness Skills by name or workflow, filter by group, and read the full instructions.'

export const metadata: Metadata = {
  title,
  description,
  alternates: isPublicSite ? { canonical: '/explore/skills' } : undefined,
  openGraph: { type: 'website', title, description, siteName, url: isPublicSite ? '/explore/skills' : undefined },
  twitter: { card: 'summary_large_image', title, description },
}

export default function SkillsExplorerPage() {
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: absoluteUrl('/explore/skills'),
    isPartOf: { '@id': absoluteUrl('/') },
  }} />
}
