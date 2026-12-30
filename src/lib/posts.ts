import { getCollection, type CollectionEntry } from 'astro:content'
import { categoryPath, postPath, type Lang } from './site'

type Post = CollectionEntry<'posts'>

/** Two pages with the same address would silently overwrite each other. */
function assertUnique(paths: string[]) {
  const repeated = paths.find((path, i) => paths.indexOf(path) !== i)
  if (repeated) throw new Error(`Two posts or categories share the address ${repeated}`)
}

/** Posts of one language, newest first. */
export async function getPosts(lang: Lang) {
  const posts = await getCollection('posts', ({ id }) => id.startsWith(`${lang}/`))
  assertUnique(posts.map(({ data }) => postPath(lang, data.slug)))
  assertUnique(categoriesOf(posts).map((name) => categoryPath(lang, name)))
  return posts.sort((a, b) => +b.data.date - +a.data.date)
}

export const yearOf = ({ data }: Post) => `${data.date.getUTCFullYear()}`

export const yearsOf = (posts: Post[]) => [...new Set(posts.map(yearOf))]

export const categoriesOf = (posts: Post[]) =>
  [...new Set(posts.flatMap(({ data }) => data.categories))].sort((a, b) => a.localeCompare(b))

/**
 * Path of a category in the other language. A post and its translation list their categories in the same order,
 * so they pair up by position. Any disagreement between posts leaves the category without a translation.
 */
export async function translateCategory(lang: Lang, category: string, other: Lang) {
  const translated = new Map((await getPosts(other)).map(({ id, data }) => [id.slice(2), data.categories]))
  const pairs = (await getPosts(lang)).flatMap(({ id, data }) => {
    const names = translated.get(id.slice(2))
    return names?.length === data.categories.length ? data.categories.map((name, i) => [name, names[i]]) : []
  })
  const match = pairs.find(([name]) => name === category)?.[1]
  const agreed = match && pairs.every(([name, name2]) => (name === category) === (name2 === match))
  return agreed ? categoryPath(other, match) : undefined
}
