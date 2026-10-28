# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-10-28

### Added

- CLI that turns benchmark results into PNG and SVG share cards with an honest headline, 95% confidence interval, runs and machine.
- Parsers for hyperfine, vitest bench (v1–v4), tinybench, `go test -bench`, Rust criterion (directory and cargo-criterion JSON), pytest-benchmark and Benchmark.js, with automatic format detection.
- Card sizes `social`, `square` and `readme`; `dark` and `light` themes; `--accent`, `--transparent`, `--title`, `--raw-url`, `--no-mark`.
- `--baseline`, `--group`, `--labels` and combining several input files.
- `--markdown` table output and `--json` summary; `--plain`, `--quiet`, `--no-color` and `NO_COLOR`.
- GitHub Action that renders the card, writes the job summary, uploads an artifact and keeps one pull request comment up to date, with optional inline images.
- Library API (`renderCardTree`, `box`) for rendering other share cards.
