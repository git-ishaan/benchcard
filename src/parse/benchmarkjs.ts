import type { Dataset, Variant } from "../model.js";

// RegExp#test x 43,946,428 ops/sec ±1.13% (94 runs sampled)
const LINE = /^(.+?) x ([\d,]+(?:\.\d+)?) ops\/sec (?:±|\+-|\+\/-)\s?([\d.]+)% \((\d+) runs? sampled\)/;

/** Benchmark.js `String(event.target)` cycle lines. Only summary statistics are printed. */
export function isBenchmarkJs(text: string): boolean {
  return text.split("\n").some((l) => LINE.test(l.trim()));
}

export function parseBenchmarkJs(text: string): Dataset {
  const variants: Variant[] = [];
  for (const raw of text.split("\n")) {
    const m = LINE.exec(raw.trim());
    if (!m) continue;
    const hz = Number((m[2] as string).replaceAll(",", ""));
    const rme = Number(m[3]) / 100;
    const runs = Number(m[4]);
    const mean = 1 / hz;
    // Benchmark.js: rme = (sem × critical) / mean. Recover the standard deviation from it (critical ≈ 1.96).
    const sem = (rme * mean) / 1.96;
    variants.push({ name: (m[1] as string).trim(), mean, stddev: sem * Math.sqrt(runs), runs });
  }
  return { tool: "Benchmark.js", variants };
}
