# benchcard

**Turn real benchmark results into an honest, shareable card — headline speedup, confidence interval, runs and machine included.**

<p align="center">
  <img src="docs/images/hero.png" width="720" alt="Card reading: builder is 9.6× faster than plus, 95% CI 9.6–9.7×, measured with go test -bench, 6 runs each, on an Apple M4 Pro running macOS">
</p>

```bash
benchcard results.json
```

That's it: benchcard reads the results file your benchmark tool already writes and produces `benchcard.png` and `benchcard.svg`.

## What it gives you

- **A headline the data supports.** "40× faster", "3% faster" or "No clear difference" — chosen by a 95% confidence interval, never by hope.
- **The method on every card.** Tool, number of runs, and the machine (CPU, cores, memory, OS, runtime) are always in the footer.
- **Six benchmark tools, zero config.** hyperfine, vitest bench, tinybench, `go test -bench`, Rust criterion and pytest-benchmark, plus Benchmark.js. Format is detected automatically.
- **23 card styles, each with its own look.** From a Swiss poster and a magazine page to a neo-brutalist sticker, a till receipt, a terracotta race track, an arcade screen and honest charts (`interval`, `dots`, `strip`, `waffle`, `matrix`, `gauge`). Each at social (1200×630), square (1080×1080) or README size (every result, 2× sharp), in its own light or dark theme.
- **Embed it anywhere.** A README badge, a plain-text card for code comments and commits, an HTML snippet for docs sites, a Markdown table, and `--inject` to keep a README section up to date.
- **Pull request cards.** A GitHub Action that comments the card on every PR.

## Quick start

```bash
npm install -g benchcard-cli     # installs the `benchcard` command; or run once: npx benchcard-cli results.json
```

1. Benchmark two or more things and export the results. With [hyperfine](https://github.com/sharkdp/hyperfine):

   ```bash
   hyperfine --warmup 3 --runs 50 --export-json results.json -n old 'node old.js' -n new 'node new.js'
   ```

2. Make the card:

   ```bash
   benchcard results.json
   ```

   ```
   benchcard · reading results.json (hyperfine, 2 results, 50 runs each)

     new  12.4 ms ± 0.33
     old  498 ms ± 5.2  baseline

     Headline  40× faster  (95% CI 39.9–40.5×)
               new is 40× faster than old
     Machine   Apple M4 Pro · 14 cores · 24 GB · macOS 27.0.1
               detected on this computer; pass --machine "…" if the benchmark ran elsewhere

     wrote benchcard.png (1200×630) · benchcard.svg
   ```

3. Post `benchcard.png`. Want it in your README instead?

   ```bash
   benchcard results.json --size readme --markdown
   ```

The [usage guide](docs/guide.md) has every flag, every input format and troubleshooting.

## Examples

Every image below was made by benchcard from real benchmark runs in [`test/fixtures`](test/fixtures).

**Several results, compared against a chosen baseline** (`--size readme --baseline "Array#includes"`):

<img src="docs/images/lookup-readme.png" width="720" alt="Card reading: in operator is 28× faster than Array#includes, with five results shown as bars">

**A close call stays a close call.** Without `--baseline`, the fastest result is compared with the runner-up, so you can't accidentally oversell:

<img src="docs/images/close-call.png" width="720" alt="Card reading: in operator is 3% faster than Map#has, approx. 95% CI 1.025–1.029×">

**Light theme, square, custom accent** (`--theme light --size square --accent "#2563eb"`):

<img src="docs/images/square-light.png" width="420" alt="Square light card reading: test_pickle is 2.7× faster than test_json">

## Card styles

Pick one with `--style`. All styles work with every size, both themes and `--accent`. These were made from the same real `go test -bench` run:

| `bars` (default) | `minimal` |
|---|---|
| <img src="docs/images/style-bars.png" width="400" alt="bars style: 9.6× faster with one bar per result"> | <img src="docs/images/style-minimal.png" width="400" alt="minimal style: a very large 9.6× faster headline"> |
| **`compare`**: before → after, big numbers | **`terminal`**: a terminal window for dev-tool launches |
| <img src="docs/images/style-compare.png" width="400" alt="compare style: plus 5.48 µs before, builder 569 ns after"> | <img src="docs/images/style-terminal.png" width="400" alt="terminal style: results inside a terminal window"> |
| **`gradient`**: bold, made for feeds | **`gradient --accent "#2563eb"`** |
| <img src="docs/images/style-gradient.png" width="400" alt="gradient style in green"> | <img src="docs/images/style-gradient-blue.png" width="400" alt="gradient style in blue, 28× faster key lookup"> |

`compare` shows only the headline pair; use `bars` when every result matters.

**Charts**

| `interval` | `dots` |
|---|---|
| <img src="docs/images/style-interval.png" width="400" alt="interval style: forest plot of the speedup with its 95% interval on a log scale"> | <img src="docs/images/style-dots.png" width="400" alt="dots style: dot and whisker: each mean with ±1 sd on a time axis"> |
| `strip` | `waffle` |
| <img src="docs/images/style-strip.png" width="400" alt="strip style: every raw measurement as a dot, with the mean"> | <img src="docs/images/style-waffle.png" width="400" alt="waffle style: 100 squares are plus's time; 10 filled squares are builder's share"> |
| `race` | `podium` |
| <img src="docs/images/style-race.png" width="400" alt="race style: lanes on a track, builder at the finish line"> | <img src="docs/images/style-podium.png" width="400" alt="podium style: the fastest results on a podium"> |
| `scoreboard` | `table` |
| <img src="docs/images/style-scoreboard.png" width="400" alt="scoreboard style: four stat tiles: speedup, interval, fastest, baseline"> | <img src="docs/images/style-table.png" width="400" alt="table style: ranked results table"> |
| `matrix` | `gauge` |
| <img src="docs/images/style-matrix.png" width="400" alt="matrix style: every result against every other as a ratio grid"> | <img src="docs/images/style-gauge.png" width="400" alt="gauge style: a dial on a log scale pointing at 9.6×"> |

**Looks**

| `receipt` | `blueprint` |
|---|---|
| <img src="docs/images/style-receipt.png" width="400" alt="receipt style: a till receipt with the speedup as the total"> | <img src="docs/images/style-blueprint.png" width="400" alt="blueprint style: an engineering drawing on blue grid paper"> |
| `brutal` | `crt` |
| <img src="docs/images/style-brutal.png" width="400" alt="brutal style: poster stock, heavy rules and one accent block"> | <img src="docs/images/style-crt.png" width="400" alt="crt style: a green phosphor screen with scanlines"> |
| `split` | `editorial` |
| <img src="docs/images/style-split.png" width="400" alt="split style: two halves: plus 5.48 µs and builder 569 ns, 9.6× on the seam"> | <img src="docs/images/style-editorial.png" width="400" alt="editorial style: a Swiss layout with one enormous 9.6×"> |
| `pixel` | `glass` |
| <img src="docs/images/style-pixel.png" width="400" alt="pixel style: bars built from square blocks"> | <img src="docs/images/style-glass.png" width="400" alt="glass style: a frosted panel over soft color fields"> |

Every style keeps the method (tool, runs, machine) on the card. Details for each are in the [guide](docs/guide.md#card-styles).

## Embed it anywhere

Every format below is written next to the image and uses exactly the same numbers.

**README badge**: `--badge` writes `benchcard.badge.svg` plus a [shields.io endpoint](https://shields.io/badges/endpoint-badge) JSON:

<img src="docs/images/badge-go.svg" alt="benchmark: 9.6× faster"> <img src="docs/images/badge-lookup.svg" alt="lookup: 28× faster"> <img src="docs/images/badge-unclear.svg" alt="refactor: no clear difference">

```markdown
![benchmark](docs/benchcard.badge.svg)
```

Green when faster, amber when slower, gray when there's no clear difference. Change the left side with `--badge-label`. (The gray badge is made from the sample file `test/fixtures/hyperfine-same.json`.)

**Text card**: `--text` writes `benchcard.txt` for code comments, commit messages, PR descriptions and terminals (`--plain` makes it ASCII):

```
┌─ String building in Go ──────────────────────────────────────┐
│ builder is 9.6× faster than plus (95% CI 9.6–9.7×)           │
│                                                              │
│ builder  ██▌                       569 ns ± 0.66             │
│ plus     ████████████████████████  5.48 µs ± 0.038  baseline │
│                                                              │
│ go test -bench · 6 runs each                                 │
│ Apple M4 Pro · macOS                                         │
└────────────────────────────────────────────────── benchcard ─┘
```

**Keep a README section up to date**: put two markers where the card should go, then run `--inject` (locally or in CI):

```markdown
## Performance

<!-- benchcard:start -->
<!-- benchcard:end -->
```

```bash
benchcard results.json --size readme -o docs/bench.png --inject README.md
```

benchcard replaces only what's between the markers with the image and table, with the image path relative to the README. Several cards in one file: `<!-- benchcard:start id=search -->` and `--inject-id search`. Re-running with the same data leaves the file unchanged.

**HTML snippet**: `--html` writes a self-contained `<figure>` with the card as inline, responsive SVG, a caption, and the data as a real `<table>`. No scripts, no external requests: paste it into a docs site or blog post.

**Markdown and JSON**: `--markdown` writes headline + image + table; `--json` prints every number for your own tooling.

## Supported inputs

| Tool | How to export | Raw samples used? |
|------|---------------|-------------------|
| [hyperfine](https://github.com/sharkdp/hyperfine) | `hyperfine --export-json r.json 'a' 'b'` | yes (bootstrap interval) |
| [vitest bench](https://vitest.dev/guide/features.html#benchmarking) (v1–v4) | `vitest bench --run --outputJson r.json` | summary statistics |
| [tinybench](https://github.com/tinylibs/tinybench) | save `bench.tasks` as JSON (see the [guide](docs/guide.md#tinybench)) | summary statistics |
| Go | `go test -bench . -count 10 > bench.txt` | yes, one per `-count` run |
| Rust [criterion](https://github.com/bheisler/criterion.rs) | `cargo bench`, then pass `target/criterion` | yes |
| Rust [cargo-criterion](https://github.com/bheisler/cargo-criterion) | `cargo criterion --message-format=json > r.jsonl` | yes |
| [pytest-benchmark](https://github.com/ionelmc/pytest-benchmark) | `pytest --benchmark-json=r.json --benchmark-save-data` | yes, with `--benchmark-save-data` |
| [Benchmark.js](https://benchmarkjs.com/) | save the `cycle` lines (`String(event.target)`) to a file | summary statistics |

Inputs with several groups (vitest `describe` blocks, Go sub-benchmarks, criterion groups, pytest-benchmark groups) use the first group with two or more results; pick another with `--group`. Several files can be combined: `benchcard base.json head.json --labels base,head`.

## Privacy

benchcard runs entirely on your machine. It makes **no network requests** and collects no telemetry. Machine details come from the results file when the tool records them, otherwise from the computer you run benchcard on — `--machine "…"` replaces them. The GitHub Action talks only to the GitHub API of the repository it runs in.

## Configuration

Everything is a flag; there is no config file. The ones you'll use most:

| Flag | What it does |
|------|--------------|
| `-o, --out <path>` | Output file (default `benchcard.png`; the `.svg` is written next to it) |
| `--style <style>` | Card style (default `bars`); 23 styles, see [Card styles](#card-styles) |
| `--size social\|square\|readme` | Card size (default `social`) |
| `--theme dark\|light`, `--accent <hex>`, `--transparent` | Look |
| `--baseline <name>` | What to compare against (default: the second fastest) |
| `--group <name>`, `--labels a,b` | Pick a group; rename results |
| `--machine <text>` | Replace the machine line (for example when the benchmark ran in CI) |
| `--badge`, `--text`, `--html`, `--markdown` | Also write a badge, a text card, an HTML snippet, a Markdown table |
| `--inject <file>` | Update the section between `benchcard:start` / `benchcard:end` markers |
| `--json` | Print a JSON summary |

Run `benchcard --help` or read the [guide](docs/guide.md) for the rest.

## GitHub Action

```yaml
permissions:
  pull-requests: write   # post the comment
  contents: write        # only for publish-image
steps:
  - uses: actions/checkout@v4
  - run: hyperfine --export-json bench.json 'old-cmd' 'new-cmd'
  - uses: git-ishaan/benchcard@main
    with:
      results: bench.json
      style: compare        # any card style
      publish-image: true   # show the image inline in the comment
```

The action writes the table to the job summary, uploads the card files as an artifact and keeps **one** comment per pull request up to date. All inputs are in the [guide](docs/guide.md#github-action) and a working example is in [`.github/workflows/benchmark.yml`](.github/workflows/benchmark.yml).

## How it works

1. **Parse.** Each tool's output is read into the same shape: name, mean, standard deviation, number of runs and, when available, every raw sample.
2. **Compare.** The ratio of means comes with a 95% confidence interval: a seeded bootstrap when raw samples exist, otherwise a log-normal interval from each mean's standard error (labelled "approx.").
3. **Word it honestly.** If the interval includes 1.0, the headline is "No clear difference" and there is no flag to change it. Otherwise ≥ 10× rounds to whole numbers, 1.1–10× to one decimal, and smaller gains are shown as a percentage.
4. **Render.** The card is laid out with [Satori](https://github.com/vercel/satori) and rasterised with [resvg](https://github.com/yisibl/resvg-js). Text is converted to paths, so the SVG looks the same everywhere, and it carries a `<title>` and `<desc>` for screen readers. The same input always produces the same card.

## Compared with alternatives

| | benchcard | Screenshot of the terminal | Hand-made image (Figma, Keynote) | hyperfine `--export-markdown` |
|---|---|---|---|---|
| Ready to post as an image | ✅ | ⚠️ hard to read | ✅ | ❌ table only |
| Runs, spread and machine shown | ✅ always | ⚠️ sometimes | ❌ usually missing | ⚠️ no machine |
| Refuses unsupported claims | ✅ | ❌ | ❌ | ❌ |
| Time to make | seconds | seconds | minutes to hours | seconds |

Dashboards such as [github-action-benchmark](https://github.com/benchmark-action/github-action-benchmark) track performance over time; benchcard is for one honest, shareable comparison and pairs well with them.

## Contributing

Bug reports and pull requests are welcome — new input parsers are the easiest place to start. See [CONTRIBUTING.md](CONTRIBUTING.md). Please report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
