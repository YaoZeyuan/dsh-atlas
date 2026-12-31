import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { JsonLd, PageFrame } from '@/app/_components/page-frame'
import { RenderedMarkdown } from '@/app/_components/rendered-markdown'
import { getCatalog, getSkill, getSkillBody, skillHref } from '@/lib/catalog'
import { absoluteUrl, isPublicSite, metaDescription, siteName } from '@/lib/site'

import { SkillDocument } from '../skill-locale'

export const dynamicParams = false

interface SkillPageProps {
  params: Promise<{ name: string }>
}

export async function generateStaticParams() {
  const catalog = await getCatalog()
  return catalog.skills.map(skill => ({ name: skill.name }))
}

export async function generateMetadata({ params }: SkillPageProps): Promise<Metadata> {
  const { name } = await params
  const skill = await getSkill(name)
  if (!skill) return {}
  const description = metaDescription(skill.description)
  const pathname = skillHref(skill.name)
  return {
    title: `${skill.title} (${skill.name})`,
    description,
    keywords: ['DeepSeek Harness', 'agent skill', skill.name, skill.group, 'repeatable workflow'],
    alternates: isPublicSite ? { canonical: pathname } : undefined,
    openGraph: {
      type: 'article',
      title: `${skill.title} (${skill.name})`,
      description,
      siteName,
      url: isPublicSite ? pathname : undefined,
      tags: [skill.group, 'skill'],
    },
    twitter: { card: 'summary_large_image', title: `${skill.title} (${skill.name})`, description },
  }
}

export default async function SkillPage({ params }: SkillPageProps) {
  const { name } = await params
  const [catalog, skill] = await Promise.all([getCatalog(), getSkill(name)])
  if (!skill) notFound()
  const body = await getSkillBody(skill.bodyPath)

  const siblings = catalog.skills.filter(entry => entry.name !== skill.name)
  const sourceLink = `${catalog.sourceRepository}/blob/${catalog.sourceRevision}/${skill.sourcePath}`

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'HowTo',
        '@id': absoluteUrl(skillHref(skill.name)),
        name: skill.title,
        alternateName: skill.name,
        description: skill.description,
        inLanguage: 'en',
        step: skill.workflow.map((text, index) => ({ '@type': 'HowToStep', position: index + 1, name: text })),
        isPartOf: { '@type': 'WebSite', name: siteName, url: absoluteUrl('/') },
        about: { '@type': 'SoftwareSourceCode', name: 'DeepSeek Harness', codeRepository: catalog.sourceRepository },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: siteName, item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: 'Repository Skills', item: absoluteUrl('/skills') },
          { '@type': 'ListItem', position: 3, name: skill.title, item: absoluteUrl(skillHref(skill.name)) },
        ],
      },
    ],
  }

  return (
    <>
      <JsonLd data={structuredData} />
      <PageFrame active="skills" sourceRepository={catalog.sourceRepository} sourceBranch={catalog.sourceBranch} sourceRevision={catalog.sourceRevision} noteCount={catalog.notes.length}>
        <SkillDocument
          skill={{ name: skill.name, title: skill.title, description: skill.description }}
          siblings={siblings.map(({ name, title }) => ({ name, title, description: '', href: skillHref(name) }))}
          workflow={skill.workflow}
          group={skill.group}
          sourcePath={skill.sourcePath}
          sourceLink={sourceLink}
        >
          <RenderedMarkdown sourcePath={skill.sourcePath} sourceRepository={catalog.sourceRepository} sourceRevision={catalog.sourceRevision}>{body.content}</RenderedMarkdown>
        </SkillDocument>
      </PageFrame>
    </>
  )
}
