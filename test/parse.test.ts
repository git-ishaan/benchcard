import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserError } from "../src/model.js";
import { parseInput, parseText } from "../src/parse/index.js";
import { fixture } from "./helpers.js";

const close = (actual: number, expected: number, rel = 0.02) =>
  assert.ok(Math.abs(actual - expected) / expected < rel, `${actual} is not within ${rel * 100}% of ${expected}`);

const names = (d: { variants: { name: string }[] }) => d.variants.map((v) => v.name);

describe("parsers (real tool output)", () => {
  it("go test -bench: groups sub-benchmarks, one sample per -count run, ns/op → seconds", () => {
    const d = parseInput(fixture("go-bench.txt"));
    assert.equal(d.tool, "go test -bench");
    assert.equal(d.group, "Concat");
    assert.deepEqual(names(d), ["plus", "builder"]);
    const builder = d.variants[1]!;
    assert.equal(builder.runs, 6);
    assert.equal(builder.samples?.length, 6);
    close(builder.mean, 569e-9);
    assert.deepEqual(d.machine, { cpu: "Apple M4 Pro", os: "macOS" });
  });

  it("go test -bench: the top-level group is selectable as (top level)", () => {
    const d = parseInput(fixture("go-bench.txt"), { group: "top level" });
    assert.deepEqual(names(d), ["SortInts"]);
    assert.equal(d.group, undefined);
  });

  it("vitest bench --outputJson: picks the first group with 2+ results, ms → seconds", () => {
    const d = parseInput(fixture("vitest.json"));
    assert.equal(d.group, "sort.bench.js > sort 2k numbers");
    assert.deepEqual(names(d), ["native sort", "insertion sort"]);
    close(d.variants[0]!.mean, 0.17207945e-3);
    assert.equal(d.variants[0]!.runs, 2906);
    assert.equal(d.variants[0]!.samples, undefined, "vitest 4 exports no raw samples");
    assert.equal(d.groups?.length, 2);
  });

  it("vitest: --group matches a unique part of the group name", () => {
    assert.deepEqual(names(parseInput(fixture("vitest.json"), { group: "string" })), ["join", "concat"]);
  });

  it("tinybench 6: reads result.latency and the runtime", () => {
    const d = parseInput(fixture("tinybench.json"));
    assert.deepEqual(names(d), ["Array#includes", "Set#has"]);
    close(d.variants[0]!.mean, 147.04e-9);
    assert.equal(d.variants[0]!.runs, 2040249);
    assert.deepEqual(d.machine, { runtime: "Node 26.5.0" });
  });

  it("pytest-benchmark: raw data samples, groups and machine_info", () => {
    const d = parseInput(fixture("pytest-benchmark.json"));
    assert.equal(d.group, "serialize");
    assert.deepEqual(names(d), ["test_json", "test_pickle"]);
    assert.equal(d.variants[0]!.samples?.length, d.variants[0]!.runs);
    assert.equal(d.machine?.cpu, "Apple M4 Pro");
    assert.match(d.machine?.runtime ?? "", /^CPython 3\./);
  });

  it("Benchmark.js: ops/sec and ±rme% become mean and stddev", () => {
    const d = parseInput(fixture("benchmarkjs.txt"));
    assert.deepEqual(names(d), ["RegExp#test", "String#indexOf"]);
    close(d.variants[0]!.mean, 1 / 43946428);
    assert.equal(d.variants[0]!.runs, 94);
    // rme 1.13% with 94 runs → sd = (0.0113 × mean / 1.96) × √94
    close(d.variants[0]!.stddev, ((0.0113 * d.variants[0]!.mean) / 1.96) * Math.sqrt(94));
  });
});

describe("parsers (documented formats)", () => {
  it("hyperfine: uses the times array as samples", () => {
    const d = parseInput(fixture("hyperfine-two.json"));
    assert.deepEqual(names(d), ["old", "new"]);
    assert.equal(d.variants[0]!.samples?.length, 50);
  });

  it("criterion directory: per-iteration time from (times, iters)", () => {
    const d = parseInput(fixture("criterion"));
    assert.equal(d.group, "fib");
    assert.deepEqual(names(d), ["iterative", "recursive"]);
    close(d.variants[0]!.mean, 412e-9);
    assert.deepEqual(names(parseInput(fixture("criterion"), { group: "parse" })), ["serde", "simd"]);
  });

  it("cargo criterion JSON lines", () => {
    const d = parseInput(fixture("cargo-criterion.jsonl"));
    assert.deepEqual(names(d), ["recursive", "iterative"]);
    close(d.variants[1]!.mean, 412e-9);
  });

  it("explains unknown formats and missing files", () => {
    assert.throws(() => parseText('{"hello":1}', "x.json"), (e) => e instanceof UserError && /--format/.test(e.message));
    assert.throws(() => parseInput("does-not-exist.json"), /File not found/);
    assert.throws(() => parseInput(fixture("vitest.json"), { group: "nope" }), /No group named "nope"/);
  });

  it("--format forces a parser and checks JSON", () => {
    assert.throws(() => parseText("not json", "x", { format: "hyperfine" }), /not valid JSON/);
  });
});
