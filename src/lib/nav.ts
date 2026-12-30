import { getEntry } from 'astro:content'
import { categoriesOf, getPosts, yearsOf } from './posts'
import { categoryPath, type Lang } from './site'

export interface Page {
  title: string
  href: string
}
export interface Section {
  title: string
  items: NavNode[]
}
export type NavNode = Page | Section

// Same order as the portfolio index.
const projects = [
  'yield-monitor-data-pipeline',
  'water-risk-assessment',
  'hydrology-mapping',
  'field-benchmarking',
  'phytosanitary-compliance-mapping',
  'sentinel2-land-cover-classification',
  'osrm-distance-matrices',
  'geonode-platform-deployment',
]

const labels = {
  es: { home: 'Inicio', about: 'Sobre mí', cases: 'Casos de Estudio', overview: 'Resumen', projects: 'Proyectos', blog: 'Blog', archive: 'Archivo', categories: 'Categorías' },
  en: { home: 'Home', about: 'About', cases: 'Case Studies', overview: 'Overview', projects: 'Projects', blog: 'Blog', archive: 'Archive', categories: 'Categories' },
}

export async function nav(lang: Lang): Promise<Section[]> {
  const t = labels[lang]
  const posts = await getPosts(lang)
  return [
    { title: t.home, items: [{ title: t.about, href: `/${lang}/` }] },
    {
      title: t.cases,
      items: [
        { title: t.overview, href: `/${lang}/portfolio/` },
        {
          title: t.projects,
          items: await Promise.all(
            projects.map(async (slug) => {
              const page = await getEntry('pages', `${lang}/portfolio/projects/${slug}`)
              return { title: page!.data.title, href: `/${lang}/portfolio/projects/${slug}/` }
            }),
          ),
        },
      ],
    },
    {
      title: t.blog,
      items: [
        { title: t.blog, href: `/${lang}/blog/` },
        { title: t.archive, items: yearsOf(posts).map((year) => ({ title: year, href: `/${lang}/blog/archive/${year}/` })) },
        { title: t.categories, items: categoriesOf(posts).map((title) => ({ title, href: categoryPath(lang, title) })) },
      ],
    },
  ]
}

export const flatten = (nodes: NavNode[]): Page[] => nodes.flatMap((node) => ('items' in node ? flatten(node.items) : node))

export const contains = (node: NavNode, path: string) => flatten([node]).some((page) => page.href === path)

/** Previous and next pages of the menu, except that the archive comes after the categories. */
export function neighbours(sections: Section[], path: string) {
  const isArchive = ({ href }: Page) => href.includes('/blog/archive/')
  const all = flatten(sections)
  const pages = [...all.filter((page) => !isArchive(page)), ...all.filter(isArchive)]
  const i = pages.findIndex((page) => page.href === path)
  return i < 0 ? {} : { prev: pages[i - 1], next: pages[i + 1] }
}
