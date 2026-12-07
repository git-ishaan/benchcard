# Decisions

One line each: decision — reason — date.

- Default baseline is the runner-up, not the slowest or the first listed — "fastest vs slowest" exaggerates comparison sets; runner-up is the most conservative honest default — 2026-10-28
- Headline says "No clear difference" whenever the 95% interval includes 1.0, with no override — the PRD requires wording the data supports — 2026-10-28
- Bootstrap (seeded, ≤ 2,000 resamples) with raw samples; log-normal delta-method interval otherwise, labelled "approx." — exact when possible, honest when not, deterministic output — 2026-10-28
- Refuse inputs where any result ran once — one measurement has no spread, so no interval can be computed — 2026-10-28
- Ratios below 1.1× are shown as a percentage ("3% faster") — "1.0× faster" reads as no change — 2026-10-28
- Machine info: hardware recorded in the input wins; otherwise detect this computer and say so in the terminal — mixing input and local hardware would describe a machine that doesn't exist — 2026-10-28
- Satori + resvg-js, fonts bundled from @fontsource (Inter, JetBrains Mono, WOFF) — no browser, text as paths so the SVG renders identically everywhere — 2026-10-28
- Social and square PNGs at 1×, readme at 2× — platforms expect exact 1200×630 / 1080×1080; README images are viewed on high-density screens — 2026-10-28
- vitest 5 not supported — v5 replaced the bench API and the `--outputJson` flag; support it once its export format is stable and documented — 2026-10-28
- hyperfine and criterion fixtures are written from their documented formats; vitest 4, tinybench 6, Go, pytest-benchmark and Benchmark.js fixtures are real runs — hyperfine/cargo could not run on the dev machine; CI checks real hyperfine output on every push — 2026-10-28
- Tests use the Node test runner on compiled output, no test framework — fewer dependencies; works on all supported OSes — 2026-10-28
- GitHub Action is a composite action calling the CLI, with REST calls via fetch — no extra dependencies and the Action always matches the CLI — 2026-10-28
- Images in PR comments are optional (publish-image commits to an orphan branch) — GitHub has no API to attach images to comments; table + artifact link works without write access to contents — 2026-10-28
- New card styles live in src/card-styles-more.ts and use only the bundled Inter and JetBrains Mono — no new font dependencies; charts are drawn as boxes or inline SVG with labels laid over them, since text inside an SVG image has no font — 2026-12-07
- Chart styles follow the dataviz rules: log scale for ratios, time axes from zero (strip says when it doesn't), podium heights are ranks not data, matrix cells are ratios of means — 2026-12-07
- Added @fontsource/space-grotesk, @fontsource/instrument-serif and @fontsource/silkscreen (owner approved) — with only Inter and JetBrains Mono every style looked alike; a display grotesk, a serif and a pixel face give the styles distinct voices. Latin .woff files only (satori needs woff) — 2026-12-07
- Each style picks its own theme when --theme isn't given (STYLE_THEMES); the CLI no longer defaults to dark — a light editorial or brutal card is the point of those styles. bars stays dark so existing default output is unchanged — 2026-12-07
- npm package is benchcard-cli: npm refused "benchcard" as too similar to "benchmark"; the command and repo stay benchcard — 2026-12-07
