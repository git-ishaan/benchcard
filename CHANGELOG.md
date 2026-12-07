# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Card styles with `--style`: `bars` (default), `minimal`, `compare` (before → after), `terminal` and `gradient` (text color picked for contrast).
- Embed formats: `--badge` (SVG badge + shields.io endpoint JSON, `--badge-label`), `--text` (plain-text card, ASCII with `--plain`), `--html` (self-contained snippet with inline responsive SVG and a data table).
- `--inject <file>` and `--inject-id <id>` to keep a marked section of a README up to date; idempotent, so it's safe in CI.
- GitHub Action input `style`.
- 18 more card styles: charts (`interval`, `dots`, `strip`, `waffle`, `race`, `podium`, `scoreboard`, `table`, `matrix`, `gauge`) and looks (`receipt`, `blueprint`, `brutal`, `crt`, `split`, `editorial`, `pixel`, `glass`). 23 in total.
- Every style has its own palette, typeface and background, and its own default theme when `--theme` isn't given; `--accent` replaces the style's accent. `minimal`, `compare`, `terminal` and `gradient` (now a mesh-gradient poster) got new looks; `bars` is unchanged. `glass` is real frosted glass: the orbs behind it are redrawn blurred inside the panel.
- Bundled fonts: Space Grotesk, Instrument Serif and Silkscreen, next to Inter and JetBrains Mono.

### Fixed

- `compare` printed an empty box for "≈ same" on unclear results (the bundled fonts have no ≈); cards now say "no clear diff".

## [0.1.0] - 2026-10-28

### Added

- CLI that turns benchmark results into PNG and SVG share cards with an honest headline, 95% confidence interval, runs and machine.
- Parsers for hyperfine, vitest bench (v1–v4), tinybench, `go test -bench`, Rust criterion (directory and cargo-criterion JSON), pytest-benchmark and Benchmark.js, with automatic format detection.
- Card sizes `social`, `square` and `readme`; `dark` and `light` themes; `--accent`, `--transparent`, `--title`, `--raw-url`, `--no-mark`.
- `--baseline`, `--group`, `--labels` and combining several input files.
- `--markdown` table output and `--json` summary; `--plain`, `--quiet`, `--no-color` and `NO_COLOR`.
- GitHub Action that renders the card, writes the job summary, uploads an artifact and keeps one pull request comment up to date, with optional inline images.
- Library API (`renderCardTree`, `box`) for rendering other share cards.
