#!/usr/bin/env bash
# Runs every example command from README.md and docs/guide.md against the test fixtures.
# CI runs this so the documented commands can't silently break.
set -euo pipefail
cd "$(dirname "$0")/.."

out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
benchcard() { node dist/src/bin.js "$@"; }
f=test/fixtures

benchcard --help > /dev/null
benchcard --version
benchcard $f/hyperfine-two.json -o "$out/benchcard.png"
benchcard $f/hyperfine-two.json --size readme --theme light --transparent --markdown -o "$out/readme.png"
benchcard $f/hyperfine-two.json --size square --accent "#f97316" -o "$out/square.png"
benchcard $f/hyperfine-two.json --title "Cold start" --raw-url https://example.com/raw.json --no-mark -o "$out/titled.png"
benchcard $f/hyperfine-set.json --baseline grep -o "$out/set.png"
benchcard $f/hyperfine-set.json --size readme -o "$out/set-all.png"
benchcard $f/hyperfine-same.json -o "$out/same.png"
benchcard $f/vitest.json --group "string build" -o "$out/vitest.png"
benchcard $f/tinybench.json -o "$out/tinybench.png"
benchcard $f/go-bench.txt -o "$out/go.png"
benchcard $f/criterion -o "$out/criterion.png"
benchcard $f/criterion --group parse -o "$out/criterion-parse.png"
benchcard $f/cargo-criterion.jsonl -o "$out/cargo.png"
benchcard $f/pytest-benchmark.json -o "$out/pytest.png"
benchcard $f/benchmarkjs.txt -o "$out/bjs.png"
benchcard $f/hyperfine-two.json $f/hyperfine-same.json --labels old,new,a,b --size readme -o "$out/merged.png"
benchcard - --json -o "$out/stdin.png" < $f/hyperfine-two.json > "$out/summary.json"
benchcard $f/hyperfine-two.json --machine "GitHub Actions · ubuntu-24.04 · 4 cores" --plain -o "$out/plain.png"

# Card styles
for style in bars minimal compare terminal gradient interval dots strip waffle race podium scoreboard table matrix gauge receipt blueprint brutal crt split editorial pixel glass; do
  benchcard $f/go-bench.txt --style "$style" -o "$out/style-$style.png"
done
benchcard $f/tinybench-lookup.json --style gradient --accent "#2563eb" --baseline "Array#includes" -o "$out/gradient-blue.png"

# Embed formats
benchcard $f/hyperfine-two.json --badge --badge-label "cold start" -o "$out/embed.png"
benchcard $f/hyperfine-two.json --text -o "$out/embed.png"
benchcard $f/hyperfine-two.json --text --plain -o "$out/embed-ascii.png"
benchcard $f/hyperfine-two.json --html -o "$out/embed.png"
printf '# Demo\n\n<!-- benchcard:start -->\n<!-- benchcard:end -->\n\n<!-- benchcard:start id=lookup -->\n<!-- benchcard:end -->\n' > "$out/README.md"
benchcard $f/hyperfine-two.json --size readme -o "$out/cards/cold.png" --inject "$out/README.md"
benchcard $f/tinybench-lookup.json --size readme -o "$out/cards/lookup.png" --inject "$out/README.md" --inject-id lookup
grep -q "cards/cold.png" "$out/README.md" && grep -q "cards/lookup.png" "$out/README.md"

# Errors must exit with code 2.
set +e
benchcard $f/hyperfine-one-run.json -o "$out/x.png" 2> /dev/null
[ $? -eq 2 ] || { echo "expected exit code 2 for single-run input"; exit 1; }
benchcard $f/pytest-benchmark.json --group sort -o "$out/x.png" 2> /dev/null
[ $? -eq 2 ] || { echo "expected exit code 2 for a group with one result"; exit 1; }
set -e

echo "examples ok"
