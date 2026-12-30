#!/bin/bash
# Builds the site in public/. Extra arguments are passed to Hugo: ./build.sh --buildDrafts

set -euo pipefail
cd "$(dirname "$0")"

# .env is parsed, never executed: only HUGO_* assignments are taken from it
if [ -f .env ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        if [[ "$line" =~ ^(export[[:space:]]+)?(HUGO_[A-Z0-9_]+)=(.*)$ ]]; then
            name="${BASH_REMATCH[2]}"
            value="${BASH_REMATCH[3]%$'\r'}"
            if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then
                value="${BASH_REMATCH[1]}"
            fi
            export "$name=$value"
        fi
    done < .env
fi

# Start clean so pages from a previous build, such as drafts, never stay behind
rm -rf public
hugo "$@" --destination public

for sitemap in public/sitemap.xml public/{en,es}/sitemap.xml; do
    gzip -nc "$sitemap" > "$sitemap.gz"
done

# GitHub Pages only serves the 404 page of the root
cp public/es/404.html public/404.html
cp public/es/404.html public/en/404.html

echo "Build complete! Site is in ./public/"
