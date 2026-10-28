import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contrast, renderBenchCard } from "../src/card.js";
import { formatMeasurement, formatTime, formatSpread } from "../src/format.js";
import { renderMarkdown } from "../src/markdown.js";
import type { Dataset } from "../src/model.js";
import { parseInput } from "../src/parse/index.js";
import { buildReport } from "../src/report.js";
import { fixture, PNG_SIGNATURE, pngSize } from "./helpers.js";

const fakeMachine = () => ({ cpu: "Test CPU", cores: 4, memoryGB: 8, os: "TestOS 1" });
const report = (file: string) => buildReport(parseInput(fixture(file)), { detectMachine: fakeMachine });

describe("renderBenchCard", () => {
  it("renders an exact-size social PNG and an accessible SVG", async () => {
    const card = await renderBenchCard(report("hyperfine-two.json"), { size: "social", theme: "dark" });
    assert.deepEqual(card.png.subarray(0, 8), PNG_SIGNATURE);
    assert.deepEqual(pngSize(card.png), { width: 1200, height: 630 });
    assert.match(card.svg, /^<svg[^>]*role="img"/);
    assert.match(card.svg, /<title id="card-title">new is 40× faster than old<\/title>/);
    // The method (runs and machine) is always part of the card.
    assert.match(card.svg, /<desc id="card-desc">[^<]*50 runs each[^<]*Test CPU/);
  });

  it("square is 1080×1080; readme sizes to content at 2× density", async () => {
    const square = await renderBenchCard(report("hyperfine-two.json"), { size: "square", theme: "light" });
    assert.deepEqual(pngSize(square.png), { width: 1080, height: 1080 });
    const readme = await renderBenchCard(report("hyperfine-set.json"), { size: "readme", theme: "dark", transparent: true });
    const size = pngSize(readme.png);
    assert.equal(size.width, 2400);
    assert.ok(size.height > 600 && size.height < 1600, `height ${size.height}`);
    assert.equal(readme.hiddenRows, 0);
  });

  it("drops rows that don't fit, but always keeps the headline pair", async () => {
    const many: Dataset = {
      tool: "test",
      variants: Array.from({ length: 8 }, (_, i) => ({ name: `v${i}`, mean: (i + 1) * 1e-3, stddev: 1e-5, runs: 20 })),
    };
    const r = buildReport(many, { baseline: "v7", detectMachine: fakeMachine });
    const card = await renderBenchCard(r, { size: "social", theme: "dark" });
    assert.equal(card.hiddenRows, 4);
    assert.match(card.svg, /v0: [^<]*v7: [^<]*\(baseline\)/);
  });

  it("is deterministic", async () => {
    const a = await renderBenchCard(report("go-bench.txt"), { size: "social", theme: "dark" });
    const b = await renderBenchCard(report("go-bench.txt"), { size: "social", theme: "dark" });
    assert.equal(a.svg, b.svg);
  });

  it("validates the accent and warns about low contrast", async () => {
    await assert.rejects(renderBenchCard(report("hyperfine-two.json"), { size: "social", theme: "dark", accent: "green" }), /hex color/);
    const card = await renderBenchCard(report("hyperfine-two.json"), { size: "social", theme: "dark", accent: "#222" });
    assert.match(card.warnings[0] ?? "", /low contrast/);
    assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < 0.01);
  });
});

describe("renderMarkdown", () => {
  it("uses exactly the numbers shown on the card", () => {
    const r = report("hyperfine-set.json");
    const md = renderMarkdown(r, { image: "benchcard.png" });
    assert.match(md, /^\*\*ripgrep is 1\.7× faster than git grep\*\* \(95% CI/);
    assert.match(md, /!\[ripgrep is 1\.7× faster than git grep\]\(benchcard\.png\)/);
    for (const row of r.rows) {
      const v = row.variant;
      assert.ok(md.includes(`| ${formatTime(v.mean)} | ${formatSpread(v.mean, v.stddev)} `), `row for ${v.name}`);
      assert.ok(formatMeasurement(v.mean, v.stddev).startsWith(formatTime(v.mean)));
    }
    assert.match(md, /\| git grep \(baseline\) \|/);
    assert.match(md, /made with \[benchcard\]/);
    assert.doesNotMatch(renderMarkdown(r, { mark: false }), /made with/);
  });
});
