# Contributing to benchcard

Thanks for helping. Small, focused pull requests are easiest to review.

## Setup

Requires Node.js 22 or newer for development (the published CLI supports Node 20).

```bash
git clone https://github.com/git-ishaan/benchcard.git
cd benchcard
npm install     # installs and builds
npm test        # builds, then runs the test suite
bash scripts/examples.sh   # runs every documented command
```

Run the CLI from source with `node dist/src/bin.js <file>` after `npm run build`.

## Project layout

```
src/parse/     one parser per benchmark tool → common Variant model
src/stats.ts   ratio and 95% confidence interval
src/format.ts  numbers, units and headline wording
src/report.ts  picks subject and baseline, builds the report
src/card.ts    the benchmark card layout
src/render.ts  generic share-card renderer (Satori + resvg)
src/cli.ts     flags and terminal output
action/        GitHub Action steps
test/          tests and fixtures
```

## Adding an input format

1. Add a real output file from the tool to `test/fixtures/` (remove hostnames, paths and anything personal).
2. Write `src/parse/<tool>.ts` with an `is<Tool>()` detector and a parser returning a `Dataset`. Convert times to **seconds** and keep raw samples when the tool exports them.
3. Register it in `src/parse/index.ts` (`FORMATS`, `detect`, `parseText`).
4. Add tests to `test/parse.test.ts`, an example to `scripts/examples.sh`, and document it in `README.md` and `docs/guide.md`.

## Rules

- Same input must always produce the same card. Seed anything random.
- Never add wording that claims more than the confidence interval supports.
- No network calls from the CLI.
- New dependencies need a reason in the pull request description.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (`feat: add jmh parser`).
- Record notable design decisions in `docs/decisions.md`.

## Reporting bugs

Open an issue with the command you ran, the full output, and (if you can share it) the results file.
