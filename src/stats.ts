import type { Variant } from "./model.js";

/** How `variant` compares to `baseline`. ratio > 1 means `variant` is faster. */
export interface Comparison {
  /** baseline.mean / variant.mean */
  ratio: number;
  /** 95% confidence interval for the ratio. */
  low: number;
  high: number;
  /** "bootstrap" when raw samples were available for both; otherwise from mean, stddev and runs. */
  method: "bootstrap" | "summary";
  /** True when the interval excludes 1.0, i.e. the data supports a difference. */
  clear: boolean;
}

const Z95 = 1.959964;
const MAX_BOOTSTRAP_WORK = 2e7;

export function compare(variant: Variant, baseline: Variant, seed = 1): Comparison {
  const ratio = baseline.mean / variant.mean;
  const [low, high] =
    hasSamples(variant) && hasSamples(baseline)
      ? bootstrapInterval(variant.samples, baseline.samples, seed)
      : summaryInterval(variant, baseline, ratio);
  return {
    ratio,
    low,
    high,
    method: hasSamples(variant) && hasSamples(baseline) ? "bootstrap" : "summary",
    clear: low > 1 || high < 1,
  };
}

const hasSamples = (v: Variant): v is Variant & { samples: number[] } => (v.samples?.length ?? 0) >= 2;

/**
 * Percentile bootstrap of mean(baseline) / mean(variant). Seeded so the same input always gives the
 * same card. The resample count shrinks for very large sample sets to keep runtime bounded.
 */
function bootstrapInterval(v: readonly number[], b: readonly number[], seed: number): [number, number] {
  const rounds = Math.max(500, Math.min(2000, Math.floor(MAX_BOOTSTRAP_WORK / (v.length + b.length))));
  const rand = mulberry32(seed);
  const ratios = new Float64Array(rounds);
  for (let r = 0; r < rounds; r++) ratios[r] = resampledMean(b, rand) / resampledMean(v, rand);
  ratios.sort();
  return [quantile(ratios, 0.025), quantile(ratios, 0.975)];
}

/** Log-normal interval from each mean's standard error (delta method). */
function summaryInterval(v: Variant, b: Variant, ratio: number): [number, number] {
  const rel = Math.hypot(v.stddev / Math.sqrt(v.runs) / v.mean, b.stddev / Math.sqrt(b.runs) / b.mean);
  return [ratio * Math.exp(-Z95 * rel), ratio * Math.exp(Z95 * rel)];
}

function resampledMean(xs: readonly number[], rand: () => number): number {
  let sum = 0;
  for (let i = 0; i < xs.length; i++) sum += xs[Math.floor(rand() * xs.length)] as number;
  return sum / xs.length;
}

function quantile(sorted: Float64Array, q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return (sorted[lo] as number) + ((sorted[hi] as number) - (sorted[lo] as number)) * (pos - lo);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
