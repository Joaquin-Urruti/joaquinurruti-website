export const langs = ['es', 'en'] as const
export type Lang = (typeof langs)[number]

export const siteName = 'Joaquín Urruti'

export const linkedin = 'https://www.linkedin.com/in/jurruti/'

export const social = [
  { icon: 'fontawesome/solid/building', href: 'https://joaquinurruti.com', title: 'joaquinurruti.com' },
  { icon: 'fontawesome/brands/github', href: 'https://github.com/Joaquin-Urruti', title: 'github.com' },
  { icon: 'fontawesome/brands/youtube', href: 'https://youtube.com/@joaquinurruti', title: 'youtube.com' },
  { icon: 'fontawesome/brands/linkedin', href: linkedin, title: 'www.linkedin.com' },
]

const es = {
  locale: 'es_AR',
  skip: 'Saltar a contenido',
  header: 'Cabecera',
  tabs: 'Pestañas',
  navigation: 'Navegación',
  footer: 'Pie',
  toc: 'Tabla de contenidos',
  previous: 'Anterior',
  next: 'Siguiente',
  toLight: 'Cambiar a modo claro',
  toDark: 'Cambiar a modo oscuro',
  selectLanguage: 'Seleccionar idioma',
  search: 'Búsqueda',
  searchClear: 'Limpiar',
  searchPlaceholder: 'Teclee para comenzar búsqueda',
  searchNone: 'No se encontraron documentos',
  searchError: 'La búsqueda no está disponible',
  searchOne: '1 documento encontrado',
  searchOther: '# documentos encontrados',
  searchMoreOne: '1 más en esta página',
  searchMoreOther: '# más en esta página',
  copy: 'Copiar al portapapeles',
  copied: 'Copiado al portapapeles',
  backToIndex: 'Regresar al índice',
  metadata: 'Metadata',
  in: 'en',
  readTime: 'minutos de lectura',
  continueReading: 'Seguir leyendo',
  rights: 'Todos los derechos reservados.',
  authorBio: 'Ingeniero Agrónomo, MSc. GIS',
  siteDescription: 'joaquinurruti.com es una empresa de GIS, análisis de datos geoespaciales y no geoespaciales, e inteligencia artificial fundada por Joaquín Urruti para ayudar a las empresas a integrar IA y datos en sus operaciones y flujos de trabajo de toma de decisiones.',
}

export const ui: Record<Lang, typeof es> = {
  es,
  en: {
    locale: 'en_US',
    skip: 'Skip to content',
    header: 'Header',
    tabs: 'Tabs',
    navigation: 'Navigation',
    footer: 'Footer',
    toc: 'Table of contents',
    previous: 'Previous',
    next: 'Next',
    toLight: 'Switch to light mode',
    toDark: 'Switch to dark mode',
    selectLanguage: 'Select language',
    search: 'Search',
    searchClear: 'Clear',
    searchPlaceholder: 'Type to start searching',
    searchNone: 'No matching documents',
    searchError: 'Search is not available',
    searchOne: '1 matching document',
    searchOther: '# matching documents',
    searchMoreOne: '1 more on this page',
    searchMoreOther: '# more on this page',
    copy: 'Copy to clipboard',
    copied: 'Copied to clipboard',
    backToIndex: 'Back to index',
    metadata: 'Metadata',
    in: 'in',
    readTime: 'min read',
    continueReading: 'Continue reading',
    rights: 'All rights reserved.',
    authorBio: 'Agronomic Engineer MSc. in GIS',
    siteDescription: 'joaquinurruti.com is a GIS, both geospatial and non-geospatial data, analytics, and artificial intelligence company founded by Joaquín Urruti to help businesses integrate AI and data into their operations and decision making workflows.',
  },
}

export const langNames: Record<Lang, string> = { en: 'English', es: 'Español' }

export const langOf = (url: URL) => (url.pathname.startsWith('/en/') ? 'en' : 'es') as Lang

export const postPath = (lang: Lang, slug: string) => `/${lang}/blog/${slug}/`

export const categoryPath = (lang: Lang, category: string) =>
  `/${lang}/blog/category/${category.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu)!.join('-')}/`

export const formatDate = (lang: Lang, date: Date) =>
  date.toLocaleDateString(lang, { dateStyle: 'long', timeZone: 'UTC' })

/** Same estimate as the original blog: 265 words per minute plus 12 seconds per image. */
export function readMinutes(body: string) {
  const text = body.replace(/^(import|<\/?[A-Z]).*$/gm, '').replace(/\]\([^)]*\)/g, ']')
  return Math.ceil(text.split(/[^\p{L}\p{N}_]+/u).length / 265 + (body.match(/^!\[/gm)?.length ?? 0) / 5)
}
