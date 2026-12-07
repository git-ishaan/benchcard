import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderBadge } from "../src/badge.js";
import { renderBenchCard, STYLE_NAMES } from "../src/card.js";
import { renderHtml } from "../src/html.js";
import { injectIntoText } from "../src/inject.js";
import type { Dataset } from "../src/model.js";
import { parseInput } from "../src/parse/index.js";
import { buildReport } from "../src/report.js";
import { renderText } from "../src/text.js";
import { fixture, pngSize } from "./helpers.js";

const fakeMachine = () => ({ cpu: "Test CPU", cores: 4, memoryGB: 8, os: "TestOS 1" });
const report = (file: string, opts = {}) => buildReport(parseInput(fixture(file)), { detectMachine: fakeMachine, ...opts });

describe("card styles", () => {
  it("every style renders at every fixed size with exact dimensions", async () => {
    for (const style of STYLE_NAMES) {
      const social = await renderBenchCard(report("hyperfine-two.json"), { size: "social", theme: "dark", style });
      assert.deepEqual(pngSize(social.png), { width: 1200, height: 630 }, style);
      const square = await renderBenchCard(report("hyperfine-two.json"), { size: "square", theme: "light", style });
      assert.deepEqual(pngSize(square.png), { width: 1080, height: 1080 }, style);
      const readme = await renderBenchCard(report("hyperfine-set.json"), { size: "readme", theme: "dark", style });
      assert.equal(pngSize(readme.png).width, 2400, style);
      assert.match(social.svg, /<title id="card-title">new is 40× faster than old<\/title>/, style);
      const unclear = await renderBenchCard(report("hyperfine-same.json"), { size: "social", theme: "light", style });
      assert.deepEqual(pngSize(unclear.png), { width: 1200, height: 630 }, style);
      assert.match(unclear.svg, /<title id="card-title">No clear difference/, style);
    }
  });

  it("uses each style's own theme unless --theme is given, and --accent replaces its accent", async () => {
    const own = await renderBenchCard(report("hyperfine-two.json"), { size: "social", style: "editorial" });
    assert.match(own.svg, /#f1ebe0/i, "editorial defaults to its light cream paper");
    const dark = await renderBenchCard(report("hyperfine-two.json"), { size: "social", style: "editorial", theme: "dark" });
    assert.match(dark.svg, /#151311/i);
    const bars = await renderBenchCard(report("hyperfine-two.json"), { size: "social", style: "bars" });
    assert.match(bars.svg, /#09090b/i, "bars stays dark by default");
    const accented = await renderBenchCard(report("hyperfine-two.json"), { size: "social", style: "brutal", accent: "#7dd3fc" });
    assert.match(accented.svg, /#7dd3fc/i);
  });

  it("offers more than twenty styles", () => {
    assert.ok(STYLE_NAMES.length >= 20, String(STYLE_NAMES.length));
  });

  it("compare shows only the headline pair and reports the rest as hidden", async () => {
    const card = await renderBenchCard(report("hyperfine-set.json"), { size: "readme", theme: "dark", style: "compare" });
    assert.equal(card.hiddenRows, 3);
  });

  it("gradient picks readable text for the accent and is deterministic", async () => {
    const a = await renderBenchCard(report("go-bench.txt"), { size: "social", theme: "dark", style: "gradient", accent: "#2563eb" });
    const b = await renderBenchCard(report("go-bench.txt"), { size: "social", theme: "dark", style: "gradient", accent: "#2563eb" });
    assert.deepEqual(a.warnings, []);
    assert.equal(a.svg, b.svg);
  });

  it("rejects unknown styles", async () => {
    await assert.rejects(renderBenchCard(report("hyperfine-two.json"), { size: "social", theme: "dark", style: "neon" as never }), /Unknown --style/);
  });

  it("uses a custom id prefix so several cards can share a page", async () => {
    const card = await renderBenchCard(report("hyperfine-two.json"), { size: "social", theme: "dark", idPrefix: "cold" });
    assert.match(card.svg, /aria-labelledby="cold-title cold-desc"/);
  });
});

describe("badge", () => {
  it("shows the headline in the accent color with a shields.io endpoint", async () => {
    const b = await renderBadge(report("hyperfine-two.json"));
    assert.match(b.svg, /^<svg[^>]*width="\d+"[^>]*height="20"/);
    assert.match(b.svg, /<title id="badge-title">benchmark: 40× faster<\/title>/);
    assert.deepEqual(b.endpoint, { schemaVersion: 1, label: "benchmark", message: "40× faster", color: "15803d" });
  });

  it("is gray when there is no clear difference, amber when slower", async () => {
    assert.deepEqual((await renderBadge(report("hyperfine-same.json"))).endpoint, { schemaVersion: 1, label: "benchmark", message: "no clear difference", color: "52525b" });
    const slower = await renderBadge(report("hyperfine-set.json", { baseline: "ripgrep" }), { label: "search" });
    assert.equal(slower.endpoint.color, "b45309");
    assert.equal(slower.endpoint.label, "search");
  });
});

describe("text card", () => {
  it("draws a box with every row the same width", () => {
    const text = renderText(report("hyperfine-set.json"));
    const lines = text.trimEnd().split("\n");
    assert.ok(lines[0]?.startsWith("┌─ 5 variants "));
    assert.ok(lines.at(-1)?.endsWith(" benchcard ─┘"));
    const widths = new Set(lines.map((l) => [...l].length));
    assert.equal(widths.size, 1, `uneven widths: ${[...widths].join(", ")}`);
    assert.match(text, /ripgrep is 1\.7× faster than git grep/);
    assert.match(text, /git grep +[█▏▎▍▌▋▊▉]+ +6\.96 ms ± 0\.46 +baseline/);
  });

  it("ascii mode uses ASCII only", () => {
    const text = renderText(report("tinybench-lookup.json"), { ascii: true, mark: false });
    assert.doesNotMatch(text, /[^\x00-\x7f]/);
    assert.doesNotMatch(text, /benchcard/);
  });
});

describe("html snippet", () => {
  it("inlines a responsive SVG with an accessible data table and escapes names", async () => {
    const data: Dataset = {
      tool: "test",
      variants: [
        { name: "<fast>", mean: 1e-3, stddev: 1e-5, runs: 20 },
        { name: "slow & steady", mean: 2e-3, stddev: 1e-5, runs: 20 },
      ],
    };
    const r = buildReport(data, { detectMachine: fakeMachine });
    const card = await renderBenchCard(r, { size: "readme", theme: "dark" });
    const html = renderHtml(r, card.svg, { width: card.width, rawUrl: "https://example.com/raw.json" });
    assert.match(html, /^<!-- benchcard: &lt;fast&gt; is 2\.0× faster than slow &amp; steady -->/);
    assert.match(html, /<svg[^>]* width="100%" style="height:auto;display:block"/);
    assert.doesNotMatch(html, /<svg[^>]*\swidth="1200"/);
    assert.match(html, /<th scope="row">&lt;fast&gt;<\/th><td>1\.00 ms<\/td>/);
    assert.match(html, /<a href="https:\/\/example\.com\/raw\.json">raw results<\/a>/);
    assert.doesNotMatch(html, /<script/);
  });
});

describe("inject", () => {
  const doc = "# Title\n\n<!-- benchcard:start -->\nold\n<!-- benchcard:end -->\n\n<!-- benchcard:start id=two -->\n<!-- benchcard:end -->\nend\n";

  it("replaces only the content between the markers and is idempotent", () => {
    const once = injectIntoText(doc, "NEW CARD", undefined);
    assert.equal(once, "# Title\n\n<!-- benchcard:start -->\nNEW CARD\n<!-- benchcard:end -->\n\n<!-- benchcard:start id=two -->\n<!-- benchcard:end -->\nend\n");
    assert.equal(injectIntoText(once, "NEW CARD", undefined), once);
  });

  it("targets a block by id", () => {
    const out = injectIntoText(doc, "SECOND", "two");
    assert.match(out, /<!-- benchcard:start id=two -->\nSECOND\n<!-- benchcard:end -->/);
    assert.match(out, /<!-- benchcard:start -->\nold\n/);
  });

  it("explains how to add missing markers", () => {
    assert.throws(() => injectIntoText("# Nothing here\n", "x", undefined, "README.md"), /Add these two lines[\s\S]*<!-- benchcard:start -->\n<!-- benchcard:end -->/);
    assert.throws(() => injectIntoText(doc, "x", "three"), /No <!-- benchcard:start id=three --> marker/);
    assert.throws(() => injectIntoText("<!-- benchcard:start -->\nno end", "x", undefined), /no matching <!-- benchcard:end -->/);
  });
});
