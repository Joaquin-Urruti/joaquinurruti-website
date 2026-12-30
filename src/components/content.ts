import Admonition from './Admonition.astro'
import Button from './Button.astro'
import Card from './Card.astro'
import Cards from './Cards.astro'
import Icon from './Icon.astro'
import Img from './Img.astro'
import More from './More.astro'
import Pre from './Pre.astro'
import Table from './Table.astro'

/** Available in every MDX file without importing them. Lowercase keys replace Markdown elements. */
export const components = { Admonition, Button, Card, Cards, Icon, Img, More, img: Img, pre: Pre, table: Table }
