import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveMachine } from "../src/machine.js";
import type { Dataset } from "../src/model.js";
import { parseInput } from "../src/parse/index.js";
import { buildReport, mergeDatasets } from "../src/report.js";
import { fixture } from "./helpers.js";

const fakeMachine = () => ({ cpu: "Test CPU", cores: 4, memoryGB: 8, os: "TestOS 1" });
const report = (file: string, opts = {}) => buildReport(parseInput(fixture(file)), { detectMachine: fakeMachine, ...opts });

describe("buildReport", () => {
  it("compares the fastest result with the runner-up by default", () => {
    const r = report("hyperfine-set.json");
    assert.equal(r.subject.name, "ripgrep");
    assert.equal(r.baseline.name, "git grep");
    assert.deepEqual(r.rows.map((x) => x.variant.name), ["ripgrep", "git grep", "ag", "grep", "ack"]);
    assert.equal(r.rows.find((x) => x.isBaseline)?.comparison, undefined);
  });

  it("honours --baseline, and compares the runner-up when the baseline is the fastest", () => {
    assert.equal(report("hyperfine-set.json", { baseline: "grep" }).headline.sentence, "ripgrep is 5.2× faster than grep");
    const r = report("hyperfine-set.json", { baseline: "ripgrep" });
    assert.equal(r.subject.name, "git grep");
    assert.match(r.headline.text, /slower$/);
  });

  it("reports no clear difference for overlapping results", () => {
    const r = report("hyperfine-same.json");
    assert.equal(r.comparison.clear, false);
    assert.equal(r.headline.text, "No clear difference");
  });

  it("refuses single-run results and single results", () => {
    assert.throws(() => report("hyperfine-one-run.json"), /ran only once/);
    const single = parseInput(fixture("go-bench.txt"), { group: "top level" });
    assert.throws(() => buildReport(single), /at least two results/);
  });

  it("explains other groups unless one was chosen", () => {
    assert.match(report("vitest.json").notes[0] ?? "", /Pick one with --group/);
    assert.deepEqual(report("vitest.json", { groupChosen: true }).notes, []);
  });
});

describe("mergeDatasets", () => {
  const a: Dataset = { tool: "hyperfine", variants: [{ name: "x", mean: 1, stddev: 0.1, runs: 10 }] };
  const b: Dataset = { tool: "hyperfine", variants: [{ name: "x", mean: 2, stddev: 0.1, runs: 10 }] };

  it("combines files and renames with --labels", () => {
    const m = mergeDatasets([a, b], ["base", "head"]);
    assert.deepEqual(m.variants.map((v) => v.name), ["base", "head"]);
    assert.equal(a.variants[0]!.name, "x", "inputs are not mutated");
  });

  it("rejects duplicate names and wrong label counts", () => {
    assert.throws(() => mergeDatasets([a, b], undefined), /--labels/);
    assert.throws(() => mergeDatasets([a, b], ["only-one"]), /has 1 name/);
  });
});

describe("resolveMachine", () => {
  it("prefers the --machine flag, then hardware recorded in the input, then this computer", () => {
    assert.deepEqual(resolveMachine({ cpu: "Xeon" }, "CI runner", fakeMachine), { text: "CI runner", source: "flag" });
    assert.deepEqual(resolveMachine({ cpu: "Xeon", os: "Linux" }, undefined, fakeMachine), { text: "Xeon · Linux", source: "input" });
    assert.deepEqual(resolveMachine({ runtime: "Node 22" }, undefined, fakeMachine), {
      text: "Test CPU · 4 cores · 8 GB · TestOS 1 · Node 22",
      source: "detected",
    });
  });
});
