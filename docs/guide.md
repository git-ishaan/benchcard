# benchcard usage guide

Everything you need to go from benchmark results to a card you can post. Read top to bottom the first time; after that, jump to a section.

- [1. Install](#1-install)
- [2. Quick start](#2-quick-start)
- [3. Commands and flags](#3-commands-and-flags)
- [Card styles](#card-styles)
- [Embed formats](#embed-formats)
- [4. Supported inputs](#4-supported-inputs)
- [5. How the headline is chosen](#5-how-the-headline-is-chosen)
- [6. GitHub Action](#github-action)
- [7. Troubleshooting](#7-troubleshooting)
- [8. FAQ](#8-faq)

## 1. Install

**Requirements:** Node.js 20 or newer. Nothing else: no browser, no native build tools, no network access.

```bash
npm install -g benchcard-cli   # installs the `benchcard` command
benchcard --version
```

Or run it once without installing: `npx benchcard-cli <file>`. (The npm package is `benchcard-cli` because npm treats `benchcard` as too close to `benchmark`; the command is still `benchcard`.)

**From source** (for contributors):

```bash
git clone https://github.com/git-ishaan/benchcard.git
cd benchcard
npm install          # also builds dist/
npm link             # makes the benchcard command available
```

## 2. Quick start

You need a results file with **at least two results, each measured at least twice**. hyperfine is the quickest way to get one for any command:

```bash
hyperfine --warmup 3 --export-json results.json -n old 'node old.js' -n new 'node new.js'
benchcard results.json
```

You now have `benchcard.png` (1200×630, ready for X, LinkedIn, Bluesky or Mastodon) and `benchcard.svg`. Using a different tool? Find it in [section 4](#4-supported-inputs).

Three variations you'll want soon:

```bash
benchcard results.json --size readme --markdown          # wide card + Markdown table for a README
benchcard results.json --theme light --accent "#2563eb"  # light theme with your brand color
benchcard results.json --baseline old                    # say exactly what you compare against
```

## 3. Commands and flags

```
benchcard <results...> [options]
```

`<results>` is a results file, a `target/criterion` directory, or `-` to read stdin. Give several to combine them into one comparison.

### Card

| Flag | Default | What it does |
|------|---------|--------------|
| `-o, --out <path>` | `benchcard.png` | Output file. The `.svg` (and `.md` with `--markdown`) is written next to it with the same name. Folders are created if needed. |
| `--style <style>` | `bars` | one of 23 styles (see [Card styles](#card-styles)) |
| `--size <size>` | `social` | `social` 1200×630 · `square` 1080×1080 · `readme` 1200 wide, height fits every result, PNG at 2× density |
| `--theme <theme>` | the style's own | `dark` or `light` |
| `--accent <hex>` | green | Accent color for the headline number and the winning bar, e.g. `#f97316`. benchcard warns when contrast is below 3:1. |
| `--transparent` | off | No background. Use with the theme that matches where the image will be shown. |
| `--title <text>` | group or "a vs b" | Small title above the headline |
| `--raw-url <url>` | none | Adds "raw results: <url>" to the footer so readers can check the numbers |
| `--no-mark` | mark shown | Removes the small "benchcard" mark. The method footer (tool, runs, machine) always stays. |

### Data

| Flag | What it does |
|------|--------------|
| `--baseline <name>` | Result to compare against. Default: the second fastest, so the headline is "fastest vs runner-up" and never exaggerates. If you pick the fastest as baseline, the headline compares the runner-up with it (and says "slower"). Case-insensitive. |
| `--group <name>` | Pick one group when the input has several. Full name or any unique part of it. Ungrouped Go benchmarks are `--group "top level"`. |
| `--labels <a,b,...>` | Rename results in input order. The count must match. Handy when combining files whose results have the same name. |
| `--format <name>` | Skip auto-detection: `hyperfine`, `vitest`, `tinybench`, `go`, `criterion`, `cargo-criterion`, `pytest-benchmark`, `benchmarkjs` |
| `--machine <text>` | Replace the machine line, e.g. `--machine "GitHub Actions · ubuntu-24.04 · 4 cores"` |

### Output

| Flag | What it does |
|------|--------------|
| `--markdown` | Also write a Markdown file: headline, image link and a table with the same numbers as the card |
| `--badge` | Also write a README badge (`.badge.svg`) and a shields.io endpoint file (`.badge.json`) |
| `--badge-label <text>` | Left side of the badge (default `benchmark`) |
| `--text` | Also write a plain-text card (`.txt`) for code comments, commits and PRs. ASCII with `--plain`. Printed to the terminal too. |
| `--html` | Also write a self-contained HTML snippet (`.html`): inline responsive SVG, caption and data table |
| `--inject <file>` | Replace the content between `<!-- benchcard:start -->` and `<!-- benchcard:end -->` in a Markdown file |
| `--inject-id <id>` | Target `<!-- benchcard:start id=<id> -->` instead, to keep several cards in one file |
| `--json` | Print a JSON summary (headline, interval, every result in seconds, machine, written files) instead of text |
| `-q, --quiet` | Print errors only |
| `--plain` | ASCII only, no color (for logs and screen readers) |
| `--no-color` | No color. The `NO_COLOR` environment variable works too. |
| `-h, --help` · `-v, --version` | Help and version |

**Exit codes:** `0` the card was written · `2` a usage or input problem (the message says what to fix).

### Examples

```bash
# Combine a base run and a head run into one before/after card
benchcard base.json head.json --labels base,head --baseline base

# Five libraries, every result visible
benchcard compare.json --size readme

# Read from stdin and use the JSON summary in a script
cat results.json | benchcard - --json -o card.png | jq -r .headline.sentence

# The benchmark ran in CI but you render the card locally
benchcard results.json --machine "GitHub Actions · ubuntu-24.04 · 4 vCPU"
```

## Card styles

Each style has its own look: palette, typeface and background. Without `--theme`, a style uses the theme it looks best in (shown below); `--theme dark|light` switches to its other variant. `--accent` replaces the style's own accent color.

| Style | Default theme | Look | What's on it |
|-------|---------------|------|--------------|
| `bars` (default) | dark | Black with a green glow | Headline, interval, one bar per result |
| `minimal` | light | Swiss poster, Space Grotesk, orange | One enormous figure and the interval |
| `compare` | light | White and blue cards | Baseline and result side by side as big numbers, then the verdict. Other results are counted, not drawn. |
| `terminal` | dark | A code window on a violet-to-orange wallpaper | The results inside a terminal window, mono type |
| `gradient` | n/a | A dark mesh gradient (pink, amber, violet, blue), or shades of `--accent` when given | A huge white headline, the results on a white card |
| **Charts** | | | |
| `interval` | light | A figure from a paper: Instrument Serif, ink on off-white | Speedup of every result over the baseline with its 95% interval, on a log scale with a 1× line |
| `dots` | light | A notebook chart on a grid, orange marks | Each mean as a dot with a ±1 sd whisker on a time axis from zero |
| `strip` | dark | Night data art, glowing cyan and pink dots | Every raw measurement as a dot plus the mean; a ±1 sd band when the tool exported no samples. The axis does not start at zero. |
| `waffle` | light | Candy coral squares on peach | 100 squares are the slower result's time; the filled ones are the faster result's share |
| `race` | light | A terracotta running track | How far each result gets in the time the fastest finishes |
| `podium` | dark | Gold, silver and bronze on indigo with confetti | The three fastest (block heights are ranks; the numbers are the data) |
| `scoreboard` | light | Bento tiles, the speedup on solid blue | Speedup, interval, fastest and baseline |
| `table` | light | A doc page with violet pills | A ranked table with mean, standard deviation and the ratio to the baseline |
| `matrix` | dark | A violet heat map | How many times faster each result is than every other (ratio of means) |
| `gauge` | dark | A car dial on carbon, orange needle | Log-scale dial with the interval as a band and the speedup as the needle |
| **Looks** | | | |
| `receipt` | light | A till receipt on a blue desk with a red MEASURED stamp | Results as line items, the speedup as the total, a barcode |
| `blueprint` | dark | Blue grid paper, monochrome (ignores `--accent`) | Outlined bars, a dimension line for the gap, a title block for the method |
| `brutal` | light | Neo-brutalism: hot pink, black outlines, hard shadows, a yellow block and a mint sticker | Headline block and boxed bars |
| `crt` | dark (always) | An amber phosphor screen with scanlines; `--accent` sets the phosphor | Segment bars and a blinking-cursor headline |
| `split` | light | Cream and tomato halves | Baseline and result as two halves, the speedup on the seam |
| `editorial` | light | A magazine page: cream, Instrument Serif, a rust rule | One enormous figure beside a ruled list of results |
| `pixel` | dark | Arcade night: Silkscreen pixel type on a magenta grid | Bars built from square blocks |
| `glass` | dark | Frosted glass: glossy orbs behind a panel that shows them blurred | Headline and bars on the glass panel |

Every style works with every `--size` and keeps the method (tool, runs, machine). Examples are in the [README](../README.md#card-styles).

```bash
benchcard results.json --style compare
benchcard results.json --style editorial --theme dark
benchcard results.json --style brutal --accent "#7dd3fc" --size square
```

## Embed formats

All formats use the same numbers as the card and are written next to it (same name, different extension). Combine as many as you like: `benchcard r.json --badge --text --html --markdown`.

### Badge (`--badge`)

`benchcard.badge.svg` is a small "benchmark | 40× faster" badge: green when faster (your `--accent`), amber when slower, gray when there's no clear difference.

```markdown
![benchmark](docs/benchcard.badge.svg)
```

`benchcard.badge.json` is a [shields.io endpoint](https://shields.io/badges/endpoint-badge) file. Commit it (or publish it anywhere public) and use shields' styling:

```markdown
![benchmark](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/<you>/<repo>/main/docs/benchcard.badge.json)
```

### Text card (`--text`)

`benchcard.txt` is a boxed plain-text card. It's also printed after the summary, so you can copy it straight from the terminal. Use it in:

- **Code comments**, next to the optimised function: `sed 's/^/\/\/ /' benchcard.txt` prefixes every line with `// `.
- **Commit messages**: `git commit -m "perf: faster parser" -m "$(cat benchcard.txt)"`.
- **PR descriptions and issues**: paste inside a fenced code block.

Add `--plain` for ASCII only (`+`, `-`, `|`, `#`) when the target doesn't handle Unicode.

### HTML snippet (`--html`)

`benchcard.html` is a `<figure>` you can paste into any page: the card as inline SVG that scales to its container, a caption with the headline sentence, and a `<details>` table with every number. It has no scripts and makes no requests. Element ids are prefixed with the output name, so several snippets can share a page.

### Keep a README section up to date (`--inject`)

Add markers where the card should go:

```markdown
<!-- benchcard:start -->
<!-- benchcard:end -->
```

```bash
benchcard results.json --size readme -o docs/bench.png --inject README.md
```

Only the text between the markers is replaced: headline, image (path relative to the README) and table. Running again with the same results leaves the file untouched, so it's safe in CI. For several cards in one file, name the blocks:

```markdown
<!-- benchcard:start id=parse -->
<!-- benchcard:end -->
<!-- benchcard:start id=search -->
<!-- benchcard:end -->
```

```bash
benchcard parse.json  -o docs/parse.png  --inject README.md --inject-id parse
benchcard search.json -o docs/search.png --inject README.md --inject-id search
```

### Markdown and JSON

`--markdown` writes `benchcard.md` (headline, image, table). `--json` prints every number in seconds plus the written file paths, for your own scripts.

## 4. Supported inputs

The format is detected from the content, so file names don't matter.

### hyperfine

```bash
hyperfine --warmup 3 --export-json results.json 'cmd-a' 'cmd-b'
benchcard results.json
```

Use `-n name 'command'` to give results short names. Raw times are used, so the interval is a bootstrap.

### vitest bench

```bash
vitest bench --run --outputJson results.json
benchcard results.json --group "my describe block"
```

Works with vitest 1 to 4. Each `describe` block is a group. vitest exports summary statistics, so the interval is labelled "approx.". vitest 5 replaced the benchmark API and is not supported yet.

### tinybench

tinybench has no export flag. Save the tasks after `await bench.run()`:

```js
import { writeFileSync } from "node:fs";
writeFileSync("results.json", JSON.stringify(bench.tasks.map((t) => ({ name: t.name, result: t.result }))));
```

Works with tinybench 2 and newer (v3+ stores stats under `result.latency`). The Node version is read from the result.

### Go

```bash
go test -bench . -count 10 > bench.txt
benchcard bench.txt
```

Use `-count` of at least 2 (10 is better): each repetition is one sample. Sub-benchmarks (`b.Run("name", ...)`) of one benchmark form a group; top-level benchmarks form the group `top level`. The CPU and OS are read from the output.

### Rust criterion

```bash
cargo bench
benchcard target/criterion --group my_group
```

Pass the directory. Each `benchmark_group` is a group. With [cargo-criterion](https://github.com/bheisler/cargo-criterion), the JSON message stream works too:

```bash
cargo criterion --message-format=json > results.jsonl
benchcard results.jsonl
```

### pytest-benchmark

```bash
pytest --benchmark-json=results.json --benchmark-save-data
benchcard results.json --group serialize
```

`--benchmark-save-data` keeps every round, which gives a bootstrap interval; without it, summary statistics are used. Set groups with `benchmark.group = "..."` or `@pytest.mark.benchmark(group="...")`. CPU, OS and Python version are read from the file.

### Benchmark.js

Write the `cycle` lines to a file:

```js
suite.on("cycle", (event) => console.log(String(event.target))).run();
```

```bash
node bench.js > results.txt
benchcard results.txt
```

Lines look like `RegExp#test x 43,946,428 ops/sec ±1.13% (94 runs sampled)`. The standard deviation is recovered from the margin of error, so the interval is "approx.".

## 5. How the headline is chosen

1. Results are sorted fastest first.
2. The **subject** is the fastest result and the **baseline** is `--baseline` or the runner-up.
3. benchcard computes `baseline mean ÷ subject mean` with a 95% confidence interval:
   - **Bootstrap** (up to 2,000 seeded resamples; fewer for very large sample sets) when both results have raw samples.
   - **Approx.** when only mean, standard deviation and run count exist: a log-normal interval from each mean's standard error.
4. If the interval includes 1.0 → **"No clear difference"**. There's no flag to override this; if you disagree, collect more runs.
5. Otherwise the wording follows the size of the effect: ≥ 10× → `40×`, 1.1–10× → `3.1×`, below that → `4%`. The interval gets extra decimals when needed so it never reads "40–40×".

benchcard refuses to make a card when any result ran only once: one measurement can't support a claim.

## GitHub Action

Renders the card in your workflow, writes the table to the job summary, uploads the files as an artifact, and keeps **one** up-to-date comment on the pull request.

```yaml
name: Benchmark
on: pull_request

permissions:
  pull-requests: write   # post the comment
  contents: write        # only needed for publish-image

jobs:
  bench:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: sudo apt-get install -y hyperfine
      - run: hyperfine --warmup 3 --export-json bench.json 'old-cmd' 'new-cmd'
      - uses: git-ishaan/benchcard@main
        with:
          results: bench.json
          publish-image: true
```

| Input | Default | What it does |
|-------|---------|--------------|
| `results` | required | Results file(s), space separated, or a criterion directory |
| `labels`, `baseline`, `group`, `title` | empty | Same as the CLI flags |
| `style`, `size`, `theme`, `accent` | `bars`, `readme`, the style's own, the style's own | Same as the CLI flags |
| `machine` | detected on the runner | Same as `--machine` |
| `comment` | `true` | Post or update one comment on the pull request |
| `publish-image` | `false` | Commit the PNG to `image-branch` so the comment shows it inline. Without it the comment has the table and a link to the artifact. |
| `image-branch` | `benchcard-cards` | Branch for published images. Created on first use with no shared history. |
| `output-dir` | `benchcard-output` | Where the card files are written |
| `artifact-name` | `benchcard` | Name of the uploaded artifact. Change it if you use the action twice in one workflow. |
| `github-token` | `github.token` | Token for comments and images |

Outputs: `headline` (sentence), `clear` (`true`/`false`), `ratio`, `png`, `markdown`. Example: fail a PR on a clear slowdown:

```yaml
      - uses: git-ishaan/benchcard@main
        id: card
        with:
          results: bench.json
          baseline: base
      - if: steps.card.outputs.clear == 'true' && steps.card.outputs.ratio < 1
        run: echo "Slower than base" && exit 1
```

Pull requests from forks get a read-only token, so the comment step fails there. Use the job summary or a `pull_request_target` workflow that only reads uploaded artifacts.

## 7. Troubleshooting

| Message | Cause and fix |
|---------|---------------|
| `Could not recognise the format of <file>` | The file isn't one of the supported outputs. Check you exported JSON (hyperfine `--export-json`, vitest `--outputJson`), or force the parser with `--format`. |
| `Not enough runs to make an honest claim: "x" ran only once` | Measure each result at least twice: `hyperfine --runs 10`, `go test -count 10`. |
| `A card compares at least two results, but the input only has "x"` | The chosen group has one result. Pick another `--group`, or pass two files (`base.json head.json`). |
| `No group named "x". Groups in this input: ...` | Copy one of the listed names, or any unique part of it. |
| `Two results are both named "x"` | You combined files with the same result names. Add `--labels base,head`. |
| `--labels has 1 name(s) but the input has 2 result(s)` | Give one label per result, in input order. |
| `No <!-- benchcard:start --> marker in README.md` | Add the two marker lines where the card should go (the message prints them). With `--inject-id x`, the start marker must be `<!-- benchcard:start id=x -->`. |
| `--inject-id needs --inject <file>` | Pass the file too: `--inject README.md --inject-id x`. |
| `--accent must be a hex color` | Use `#rgb` or `#rrggbb`, quoted in the shell: `--accent "#f97316"`. |
| `warning: Accent ... has low contrast` | The card still renders, but the headline may be hard to read. Pick a lighter accent for dark, darker for light. |
| Machine line shows your laptop, but the benchmark ran in CI | Pass `--machine "..."`. benchcard can only detect the computer it runs on unless the tool records hardware. |
| Action: `GitHub API ... failed: 403` | Add `permissions: pull-requests: write` (and `contents: write` for `publish-image`) to the workflow. |

## 8. FAQ

**Why isn't my 2% improvement called "faster"?** Because the 95% interval includes no change. Run more iterations to narrow it; if the improvement is real, the headline will say so.

**Why compare with the runner-up instead of the slowest?** "Fastest vs slowest" makes any comparison look dramatic. Pick the slowest yourself with `--baseline` if that's the comparison you mean; the card will say exactly what was compared.

**Can I hide the runs or the machine?** No. They're what makes the card trustworthy. You can remove the small "benchcard" mark with `--no-mark`.

**Does benchcard upload anything?** No. The CLI makes no network requests. The Action calls only the GitHub API of your repository.

**Is the card the same every time?** Yes. The bootstrap is seeded, so the same input produces the same SVG and PNG.

**Can I use the renderer in my own tool?** Yes: `import { renderCardTree, box } from "benchcard"` renders any layout tree to an accessible SVG and PNG.
