#!/bin/bash
# Usage: verify/lighthouse.sh <root> <label>. Runs sequentially so scores are not skewed by load.
set -e
cd "$(dirname "$0")/.."
mkdir -p "verify/out/$2"
python3 -m http.server 8899 --bind 127.0.0.1 -d "$1" >/dev/null 2>&1 &
trap "kill $!" EXIT
sleep 1
for p in es/ es/portfolio/projects/water-risk-assessment/ es/blog/; do
  out="verify/out/$2/lh-$(echo "$p" | tr / _).json"
  npx -y lighthouse@13 "http://127.0.0.1:8899/$p" --quiet --chrome-flags="--headless=new" --blocked-url-patterns="*googletagmanager*" --blocked-url-patterns="*google-analytics*" --output=json --output-path="$out"
  node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(process.argv[2],Object.values(r.categories).map(c=>c.id+" "+Math.round(c.score*100)).join(" | "),"| KB",Math.round(r.audits["total-byte-weight"].numericValue/1024))' "$out" "$p"
done
