'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { Breadcrumbs } from '@/app/_components/archive-locale'
import { skillCopy, useLocale } from '@/lib/locale'
import type { SkillMetadata } from '@/lib/types'

type SkillSummary = Pick<SkillMetadata, 'name' | 'title' | 'description'>
type SkillLink = SkillSummary & { href: string }

export function SkillsHeading({ total }: { total: number }) {
  const { t: { explorer } } = useLocale()
  return (
    <div className="shell index-head">
      <Breadcrumbs section="skills" />
      <h1>{explorer.skillTitle}</h1>
      <p className="index-lede">{explorer.skillDescription}</p>
      <div className="metrics"><span className="metric"><b>{total}</b> {explorer.skills}</span></div>
    </div>
  )
}

export function SkillCard({ skill, workflow }: { skill: SkillLink; workflow: string[] }) {
  const { lang, t: { explorer } } = useLocale()
  const { name, title, description, href } = skillCopy(skill, lang)
  const steps: Record<string, string> = explorer.workflow
  return (
    <article className="skill-card">
      <div className="skill-main">
        <div className="skill-id">{name}</div>
        <h2><Link href={href}>{title}</Link></h2>
        <p className="description">{description}</p>
        <div className="flow">{workflow.map((step, index) => <div className="flow-step" data-step={index + 1} key={step}>{steps[step] ?? step}</div>)}</div>
      </div>
      <Link className="disclose" href={href}>{explorer.readSkill}</Link>
    </article>
  )
}

export function SkillDocument({ skill, siblings, workflow, group, sourcePath, sourceLink, children }: {
  skill: SkillSummary
  siblings: SkillLink[]
  workflow: string[]
  group: string
  sourcePath: string
  sourceLink: string
  children: ReactNode
}) {
  const { lang, t: { archive, explorer } } = useLocale()
  const { name, title, description } = skillCopy(skill, lang)
  const groups: Record<string, string> = explorer.skillGroups
  const steps: Record<string, string> = explorer.workflow
  return (
    <article className="shell document">
      <Breadcrumbs section="skills" title={title} />
      <div className="note-meta"><span className="badge category">{groups[group] ?? group}</span><span className="skill-id">{name}</span></div>
      <h1>{title}</h1>
      <p className="document-summary">{description}</p>
      <div className="source-path"><a href={sourceLink} target="_blank" rel="noreferrer">{sourcePath}</a></div>
      <section className="document-body">
        <h2 className="language-rule">{archive.workflow}</h2>
        <ol className="workflow-steps">{workflow.map(step => <li key={step}>{steps[step] ?? step}</li>)}</ol>
      </section>
      <section className="document-body">
        <h2 className="language-rule">{archive.instructions}</h2>
        <div lang="en">{children}</div>
      </section>
      <section className="related">
        <h2>{archive.otherSkills}</h2>
        <ul>{siblings.map(entry => <li key={entry.name}><Link href={entry.href}>{skillCopy(entry, lang).title}</Link> <span className="related-date">{entry.name}</span></li>)}</ul>
      </section>
    </article>
  )
}
