# DeepSeek Harness Atlas

**Live: [dsh-atlas.yaozeyuan.online](https://dsh-atlas.yaozeyuan.online)**

A development timeline and roadmap for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), reconstructed from its Skills, bilingual Agent Notes and Git history.

The Atlas follows upstream `master`, records the exact source commit behind every generated snapshot, and turns the decision corpus into an interactive view for learning how the harness evolved.

## What you can explore

- A chronological Git-tree-style timeline with one node per Agent Note.
- An optional monthly, weekly, or daily chart with combined totals or side-by-side bars by category.
- Implemented and archived decisions in green, rejected proposals in red, and active proposals in amber.
- Multi-select filters for architecture, bug fixes, features, process, simplification, and testing.
- **Oldest first** and **Newest first** apply to both the chart and list. Notes and PRs share the setting while navigating the explorer, starting with the oldest records.
- A reading position kept in the browser, offered back on your next visit as a dismissible "Continue reading" bar.
- A path through the Notes you opened, with back and forward controls that name the Note they return to.
- English and Chinese across Notes, Skills and PRs, with individual Note overrides.
- Focus mode that expands one Note across the tree, then zooms out on scroll or a click in the surrounding Timeline region.
- Internal Agent Note links that navigate to and repeatedly highlight the destination node.
- Eleven repository Skills with their purpose, workflow, source, and full instructions.
- A standalone page per Note and per Skill, reachable from the ↗ permalink on any card.
- A dot-matrix sea behind the page, with a whale that dives when you scroll down and climbs when you scroll up.

## Routes

| Route | Contents |
| --- | --- |
| `/`, `/explore/notes` | Interactive Notes timeline, filters, chart and focus mode |
| `/explore/skills` | Search and filter Skills and expand workflows |
| `/explore/prs` | Compare PR entries and commits by type, title, number, SHA, month, week or day |
| `/notes` | Every Agent Note, oldest first, grouped by month |
| `/notes/<lifecycle>/<class>/<date>-<topic>` | One Note, both languages, with adjacent and related Notes |
| `/skills` | All repository Skills |
| `/skills/<name>` | One Skill: workflow steps and full instructions |

The explorer views share a Next.js layout. Each has a separate URL. Existing links to the home page still open the timeline.
The standalone indexes and detail pages remain readable without JavaScript.

## Architecture

The site is a statically prerendered Next.js application. The explorer's initial page receives only the
Skill catalog and Note metadata; the Timeline renders in batches, and each bilingual Note body is
fetched from its own static JSON file only when expanded. The standalone Note and Skill routes take
the opposite approach: they render Markdown on the server so the full text ships in the HTML, and
cross-Note references in that Markdown become real links between Atlas pages.

Generated data is committed under `public/data/` so a Vercel build does not depend on a sibling
DeepSeek Harness checkout:

```text
public/data/catalog.json
public/data/notes/<lifecycle>/<class>/<date>-<topic>.json
public/data/pull-requests.json
```

Every catalog snapshot stores the tracked branch and exact upstream commit. Source links in the UI
point to that immutable revision rather than a moving branch head.

### Background

`app/_components/ocean-current.tsx` fills the viewport with one grid of dots, animated by two crossing
swells. A whale silhouette is rasterised once into a mask; each frame, every dot is inverse-transformed
into the whale's local frame and drawn slightly heavier when it lands inside. The whale is therefore made
of the same sea rather than layered on top of it. Scroll velocity drives its depth and turns it nose-down
or nose-up, and its body undulates perpendicular to whichever way it is swimming. It honours
`prefers-reduced-motion` by rendering a single static frame.

## Search engine optimisation

- Per-route `title`, `description`, `canonical`, Open Graph, and Twitter metadata, with a shared title template.
- JSON-LD: `WebSite` and `Dataset` on the home page, `CollectionPage` on the indexes, `TechArticle` per
  Note, `HowTo` per Skill, and a `BreadcrumbList` on every nested page.
- `sitemap.xml` lists every Note, Skill, and paginated index page with per-Note `lastModified` dates;
  `robots.txt` advertises it.
- Both languages ship in the HTML of a Note page, marked with `lang` attributes.
- `llms.txt` indexes the corpus for assistants: the entry points, every Skill, the machine-readable
  catalog, and the sitemap. It links the indexes rather than re-listing 1266 Note URLs.
- The `DSH Atlas` shorthand is stated in the `<title>`, the description, `WebSite.alternateName`, and
  visible prose. The brand mark renders it as `DSH / Atlas`, which is not the string anyone searches
  for, so the alias has to be written out somewhere a crawler reads.

## Local development

Requirements: Node.js 24 and pnpm 11.

```sh
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) or [the timeline filtered to bug fixes with Chinese content](http://localhost:3000/?category=bug-fix&lang=zh#activity).

Select **Show chart** to open the collapsed chart. **Combined** shows the sum of the selected categories.
**Grouped** puts their bars side by side. Select a period to filter the timeline, then select it again to clear the date range.
The status and lifecycle menus each allow multiple selections. A record must match one selection in each
active menu. **Reset** clears only that menu.

The **Development activity** chart counts each bilingual Agent Note pair once, using the date in its filename. The chart keeps the full catalog date range, including periods with zero matches. The Notes URL preserves the category selection, language, and chart interval.

The top-right language switch applies across the site. An explicit `?lang=zh` or `?lang=en` overrides a saved choice for the current view. On first visit, Atlas selects the first supported language in the browser's preferences and falls back to English. The static HTML is English before hydration. The two UI dictionaries live in `locales/zh-cn.json` and `locales/en.json`. Chinese Skill summaries supplement the upstream English catalog. Untranslated content, PR titles and the original Skill instructions remain in the source language.

The committed snapshot is enough for development and production builds. To refresh it, run
`pnpm sync`. This fetches the full public `master` commit history in `.cache/deepseek-harness`, regenerates `public/data/`, and checks the result against the fetched commit.

## PR and commit history

[`/explore/prs`](http://localhost:3000/explore/prs) scans the public first-parent history of `master` for merge messages and numbered subjects. It marks tentative matches with an asterisk and skips unrecognised subjects. Dates use the mainline commit time in UTC+8. The title prefix determines one category per entry (`feat`, `fix`, `refactor`, `docs`, `test` or `other`). Combined and grouped views share the Notes chart. Links open Git commits because the public mirror lacks the original PR descriptions.

Switch to **Commit** to load `/data/commits.json` on demand. This view counts each reachable SHA once by its own commit time in UTC+8. Multi-parent commits form the merge category. All others use their individual subject prefix. A commit is associated with the first mainline change to introduce it. Direct pushes can have no matching PR, and squashed changes only retain commits visible in the public history. Search for an exact number such as `#10282` in either view to compare a single PR with its commits.

The CLI optionally analyses a local JSON export you are authorised to read. Keep the file outside the site. Each entry needs `number`, `mergedAt`, `mergeCommit.oid` and `body`. Atlas matches merged PRs by number and full merge commit SHA.

```sh
pnpm prs
pnpm prs --input ../dsh-prs.json
```

`pnpm prs` reads `../deepseek-harness` by default. Use `--source` to change the checkout. The CLI prints a summary. Use `pnpm prs --write` to refresh the public Git-only index at the catalog revision. The command refuses to combine local PR bodies with `--write`. Both `pnpm sync` and `pnpm data:build` regenerate the public index from Git alone.

For local imports the CLI divides complete declarations by matched descriptions, including empty ones. Stage distributions exclude incomplete declarations and `n/a` scores. These self-reports cannot establish code volume or time saved. The dashboard uses Git records alone.

## Standalone HTML pages

This repository also owns the generator for the two self-contained explorer pages
(`skills.html` and `timeline.html`):

```sh
pnpm explorer:html -- /path/to/deepseek-harness
```

It writes both single-file, offline-ready pages (every note and skill body embedded) into that
checkout's `.agents/explorer/` directory. The pages are generated on demand and are not tracked in
the upstream DeepSeek Harness repository, so keep them out of any commit there. The generator
canonicalises references to the unavailable legacy repository
(`deepseek-ai/deepseek-harness-sdk` → `deepseek-ai/deepseek-harness`), so if a copy is ever tracked
it still passes the harness repository's `verify-public-repository-links` gate.

## Data integrity

The scanner treats a Note as a bilingual English/Chinese pair under a canonical lifecycle and class path.
It prints all excluded Markdown candidates and all compatible but non-canonical headers instead of
silently dropping them.

Reconciliation fails on any:

- missing, extra, or duplicate Note;
- missing language counterpart;
- catalog or body hash mismatch;
- stale or extra generated body file;
- generated revision that differs from the scanned upstream commit.

`public/data/` is generated, so a rebase or merge that touches it is resolved by regenerating rather
than by hand. `catalog.json` is a single line of JSON, so hand-resolving leaves conflict markers
inside that line and the build fails much later with a bare `SyntaxError: Unexpected token '<'` that
says nothing about the cause. `pnpm build` therefore runs `check-data.mjs` first and names the
offending file. To resolve a conflict on generated data:

```sh
git checkout --theirs public/data   # either side will do; it is about to be overwritten
pnpm data:build && pnpm data:check
git add public/data
git rebase --continue
```

The sync bot commits to `main` on its own, so this recurs whenever local work also regenerates the
data. `pnpm data:build` reuses the existing `.cache/deepseek-harness` checkout; `pnpm sync` is the
slower form that also fetches upstream `master` first.

Run the checks independently with:

```sh
pnpm test
pnpm data:check
pnpm lint
pnpm build
```

## Automated refresh

[`sync-harness.yml`](.github/workflows/sync-harness.yml) schedules an upstream `master` check every 15 minutes, at minutes 03, 18, 33 and 48 UTC. GitHub may delay scheduled runs. A `repository_dispatch` event of type `dsh-updated` requests the same check. Both skip the upstream clone when the revision is unchanged. A manual run or a change to the workflow or Git scanner on `main` forces regeneration. Runs are serialised. Only changes under `public/data/` trigger dependency installation, tests, a production build and a bot commit to `main`.

The bot builds both indexes from the same public revision as the Notes and Skills catalog. A PR entry includes the number, title, date, mainline SHA, category and identification method. One PR may cover several kinds of work. The separate commit index includes dates, titles, SHAs, categories and any associated PR numbers.

On a fork, enable the scheduled workflow under GitHub Actions and allow it to write to the default
branch if you want automatic refreshes. With Git deployments connected, Vercel rebuilds the site
when new data commits land.

## Deployment

The site is deployed on Vercel as the project `dsh-atlas`. Pushes to `main` go to production.
Other branches get preview URLs.

The root layout loads [Vercel Web Analytics](https://vercel.com/docs/analytics/quickstart) when
`VERCEL_ENV` is `production`. Enable Web Analytics in the Vercel project before deploying.
Local builds and preview deployments skip tracking.

Vercel provides `VERCEL_PROJECT_PRODUCTION_URL`, which the app uses for canonical metadata, Open Graph
URLs, `robots.txt`, and `sitemap.xml`. On other hosts, set the public origin at build time.

```sh
NEXT_PUBLIC_SITE_URL=https://atlas.example.com pnpm build
```

The production build also generates the Open Graph image and the favicon.
