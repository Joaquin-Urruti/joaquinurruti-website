# joaquinurruti.com

Sitio personal bilingüe (español e inglés) generado con [Hugo](https://gohugo.io), con el CSS y JS compilados de Material for MkDocs 9.7.6 (licencia en `LICENSE-mkdocs-material`).

## Comandos

```bash
brew install hugo              # el workflow usa 0.173.2
hugo server -M --buildDrafts   # vista previa en http://localhost:1313/es/
./build.sh                     # sitio completo en public/
./build.sh --buildDrafts       # incluye borradores
cd public && python3 -m http.server   # probar el resultado de build.sh
```

Analytics solo se incluye si existe `HUGO_GOOGLE_ANALYTICS_KEY` (en el entorno o en `.env`).

## Publicación

`.github/workflows/ci.yml` compila el sitio en cada pull request y, al hacer push a `main`, lo publica en la rama `gh-pages`. La clave de Analytics sale del secreto `GOOGLE_ANALYTICS_KEY` del repositorio: si falta en alguna página, no se publica.

Para cambiar la versión de Hugo hay que actualizar `HUGO_VERSION` y `HUGO_SHA256` en ese archivo. La suma está en `hugo_<versión>_checksums.txt`, en la página de cada versión de Hugo.

## Dónde está cada cosa

- `content/{es,en}/`: páginas, proyectos y posts. Cada archivo tiene su par en el otro idioma.
- `assets/`: imágenes originales. Se enlazan como `/assets/...` y al compilar se generan las versiones WebP en varios tamaños.
- `static/`: archivos que se copian sin cambios (favicon, logo, fuentes, `robots.txt`).
- `static/stylesheets/`: colores y estilos propios (`extra.css`, `hero.css`, `site.css`).
- `layouts/`: plantillas. `hugo.yaml`: idiomas y menú. `i18n/`: textos de la interfaz.

## Sintaxis propia

```markdown
> [!note] Recuadro
> Tipos: note, info, abstract, warning.

> [!note]- Recuadro plegable
> Texto

{{< button "https://..." >}}Texto del botón{{< /button >}}
{{< icon "material/coffee" >}}
```

Los iconos disponibles son los SVG de `assets/icons/`. Los enlaces internos rotos y las imágenes faltantes hacen fallar el build.

## Al agregar contenido

- Un proyecto nuevo se suma a la grilla en `portfolio/_index.md` y, si va en el menú, a `hugo.yaml`.
- El primer post de un año nuevo necesita `blog/archive/AAAA/_index.md` en ambos idiomas.
- El listado del blog no tiene paginación.
