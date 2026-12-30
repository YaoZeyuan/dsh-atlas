import { JsonLd } from '@/app/_components/page-frame'
import { getCatalog } from '@/lib/catalog'
import { absoluteUrl, authorName, authorUrl, siteAlternateName, siteName, siteRepository } from '@/lib/site'

export default async function HomePage() {
  const catalog = await getCatalog()
  const dates = catalog.notes.map(note => note.date).sort()
  const author = { '@type': 'Person', '@id': absoluteUrl('/#author'), name: authorName, url: authorUrl, sameAs: [authorUrl] }
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': absoluteUrl('/'),
        name: siteName,
        alternateName: siteAlternateName,
        url: absoluteUrl('/'),
        description: `${siteAlternateName} is a visual field guide to DeepSeek Harness skills, architecture, and decisions.`,
        inLanguage: ['en', 'zh-CN'],
        author,
        about: { '@type': 'SoftwareSourceCode', name: 'DeepSeek Harness', codeRepository: catalog.sourceRepository },
        sameAs: [siteRepository, catalog.sourceRepository],
        hasPart: [
          { '@type': 'CollectionPage', name: 'All Agent Notes', url: absoluteUrl('/notes') },
          { '@type': 'CollectionPage', name: 'Repository Skills', url: absoluteUrl('/skills') },
        ],
      },
      {
        '@type': 'Dataset',
        name: 'DeepSeek Harness Agent Notes',
        description: `${catalog.notes.length} bilingual English/Chinese decision records and ${catalog.skills.length} repository Skills, generated from ${catalog.sourceRepository} at revision ${catalog.sourceRevision}.`,
        url: absoluteUrl('/notes'),
        inLanguage: ['en', 'zh-CN'],
        license: 'https://opensource.org/licenses/MIT',
        isBasedOn: catalog.sourceRepository,
        creator: author,
        temporalCoverage: dates.length ? `${dates[0]}/${dates.at(-1)}` : undefined,
        distribution: { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: absoluteUrl('/data/catalog.json') },
        codeRepository: siteRepository,
      },
    ],
  }

  return <JsonLd data={structuredData} />
}
