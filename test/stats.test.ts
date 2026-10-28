import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatInterval, formatMeasurement, formatSpeed, formatTime, headline, runsLabel } from "../src/format.js";
import type { Variant } from "../src/model.js";
import { variantFromSamples } from "../src/parse/shared.js";
import { compare, type Comparison } from "../src/stats.js";

const summary = (name: string, mean: number, stddev: number, runs: number): Variant => ({ name, mean, stddev, runs });

describe("compare", () => {
  it("bootstrap interval brackets the true ratio and is deterministic", () => {
    const fast = variantFromSamples("fast", [10, 11, 9, 10, 10.5, 9.5, 10, 10.2].map((x) => x * 1e-3));
    const slow = variantFromSamples("slow", [40, 41, 39, 40, 40.5, 39.5, 40, 40.2].map((x) => x * 1e-3));
    const c = compare(fast, slow);
    assert.equal(c.method, "bootstrap");
    assert.ok(c.low < c.ratio && c.ratio < c.high);
    assert.ok(c.low > 3.5 && c.high < 4.5);
    assert.ok(c.clear);
    assert.deepEqual(compare(fast, slow), c, "same input, same interval");
  });

  it("summary interval when samples are missing", () => {
    const c = compare(summary("a", 1e-3, 1e-5, 100), summary("b", 2e-3, 2e-5, 100));
    assert.equal(c.method, "summary");
    assert.ok(Math.abs(c.ratio - 2) < 1e-12);
    assert.ok(c.low < 2 && c.high > 2 && c.high - c.low < 0.02);
  });

  it("overlapping results are not a clear difference", () => {
    const c = compare(summary("a", 10e-3, 2e-3, 5), summary("b", 10.4e-3, 2e-3, 5));
    assert.equal(c.clear, false);
  });
});

describe("wording", () => {
  const cmp = (ratio: number, low: number, high: number, method: Comparison["method"] = "bootstrap"): Comparison => ({
    ratio,
    low,
    high,
    method,
    clear: low > 1 || high < 1,
  });

  it("rounds big speedups to whole numbers and small ones to one decimal", () => {
    assert.deepEqual(formatSpeed(40.2), { amount: "40×", word: "faster" });
    assert.deepEqual(formatSpeed(9.96), { amount: "10×", word: "faster" });
    assert.deepEqual(formatSpeed(3.14), { amount: "3.1×", word: "faster" });
  });

  it("uses percent below 1.1× and handles slowdowns", () => {
    assert.deepEqual(formatSpeed(1.04), { amount: "4%", word: "faster" });
    assert.deepEqual(formatSpeed(1.004), { amount: "0.4%", word: "faster" });
    assert.deepEqual(formatSpeed(1 / 1.3), { amount: "1.3×", word: "slower" });
  });

  it("never claims a difference the interval doesn't support", () => {
    const h = headline("new", "old", cmp(1.03, 0.98, 1.08));
    assert.equal(h.text, "No clear difference");
    assert.equal(h.emphasis, undefined);
    assert.equal(headline("new", "old", cmp(40.2, 39.8, 40.6)).sentence, "new is 40× faster than old");
  });

  it("adds precision so a tight interval never collapses, and marks summary intervals", () => {
    assert.equal(formatInterval(cmp(40.2, 39.9, 40.4)), "95% CI 39.9–40.4×");
    assert.equal(formatInterval(cmp(3.1, 2.9, 3.3, "summary")), "approx. 95% CI 2.9–3.3×");
    assert.equal(formatInterval(cmp(1 / 1.3, 1 / 1.4, 1 / 1.2)), "95% CI 1.2–1.4×");
  });

  it("formats times with a sensible unit", () => {
    assert.equal(formatTime(0.0124), "12.4 ms");
    assert.equal(formatTime(0.4981), "498 ms");
    assert.equal(formatTime(5.52e-6), "5.52 µs");
    assert.equal(formatTime(21.5e-9), "21.5 ns");
    assert.equal(formatTime(1.5), "1.50 s");
    assert.equal(formatMeasurement(0.0124, 0.00031), "12.4 ms ± 0.31");
  });

  it("summarises run counts", () => {
    assert.equal(runsLabel([50, 50]), "50 runs each");
    assert.equal(runsLabel([30, 50]), "30–50 runs");
    assert.equal(runsLabel([2040249, 10188895]), "2.0M–10.2M runs");
  });
});
