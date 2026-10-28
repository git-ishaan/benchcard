import type { Comparison } from "./stats.js";

const UNITS: ReadonlyArray<[limit: number, scale: number, unit: string]> = [
  [1e-6, 1e9, "ns"],
  [1e-3, 1e6, "µs"],
  [1, 1e3, "ms"],
  [Infinity, 1, "s"],
];

function unitFor(seconds: number): [scale: number, unit: string] {
  for (const [limit, scale, unit] of UNITS) if (seconds < limit) return [scale, unit];
  return [1, "s"];
}

const decimals = (v: number) => (v >= 100 ? 0 : v >= 10 ? 1 : 2);

/** "12.4 ms", "498 ms", "5.52 µs" */
export function formatTime(seconds: number): string {
  const [scale, unit] = unitFor(seconds);
  const v = seconds * scale;
  return `${v.toFixed(decimals(v))} ${unit}`;
}

/** Standard deviation in the same unit as the mean, without repeating the unit: "0.31". */
export function formatSpread(mean: number, sd: number): string {
  const [scale] = unitFor(mean);
  const v = sd * scale;
  return v.toFixed(v >= 10 ? 0 : v >= 1 ? 1 : v >= 0.1 ? 2 : 3);
}

/** The unit `formatTime` picks for this value: "ns", "µs", "ms" or "s". */
export const timeUnit = (seconds: number) => unitFor(seconds)[1];

/** "12.4 ms ± 0.31" */
export const formatMeasurement = (mean: number, sd: number) => `${formatTime(mean)} ± ${formatSpread(mean, sd)}`;

/** Decimal places used for a ratio of this size: 40×, 3.1×, 1.04×. */
const ratioDecimals = (r: number) => (r >= 9.95 ? 0 : r >= 1.095 ? 1 : 2);

/** Ratio ≥ 1 expressed as "40×" / "3.1×", or as a percent below 1.1×: "4% faster". */
export function formatSpeed(ratio: number): { amount: string; word: "faster" | "slower" } {
  const faster = ratio >= 1;
  const r = faster ? ratio : 1 / ratio;
  const word = faster ? "faster" : "slower";
  if (r >= 1.095) return { amount: `${r.toFixed(ratioDecimals(r))}×`, word };
  const pct = (r - 1) * 100;
  return { amount: `${pct.toFixed(pct >= 1 ? 0 : 1)}%`, word };
}

/** "95% CI 39–41×". For slower results, the interval is shown as a slowdown so it reads the same way. */
export function formatInterval(c: Comparison): string {
  const faster = c.ratio >= 1;
  const [lo, hi] = faster ? [c.low, c.high] : [1 / c.high, 1 / c.low];
  // Add precision until the bounds differ, so a tight interval never reads as "40–40×".
  let d = ratioDecimals(faster ? c.ratio : 1 / c.ratio);
  while (d < 3 && lo.toFixed(d) === hi.toFixed(d)) d++;
  const prefix = c.method === "summary" ? "approx. 95% CI" : "95% CI";
  return `${prefix} ${lo.toFixed(d)}–${hi.toFixed(d)}×`;
}

export interface Headline {
  /** The large text: "40× faster", "No clear difference". */
  text: string;
  /** The part of `text` to draw in the accent color ("40×"), if any. */
  emphasis?: string;
  /** Full sentence for alt text and terminals: "new is 40× faster than old". */
  sentence: string;
}

export function headline(subject: string, baseline: string, c: Comparison): Headline {
  if (!c.clear) return { text: "No clear difference", sentence: `No clear difference between ${subject} and ${baseline}` };
  const { amount, word } = formatSpeed(c.ratio);
  return { text: `${amount} ${word}`, emphasis: amount, sentence: `${subject} is ${amount} ${word} than ${baseline}` };
}

/** Relative label for a table row: "40× faster", "1.3× slower", "≈ same". */
export function relativeLabel(c: Comparison): string {
  if (!c.clear) return "≈ same";
  const { amount, word } = formatSpeed(c.ratio);
  return `${amount} ${word}`;
}

/** "50 runs each" or "30–50 runs" */
export function runsLabel(runs: readonly number[]): string {
  const min = Math.min(...runs);
  const max = Math.max(...runs);
  const n = (x: number) =>
    x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e4 ? `${Math.round(x / 1e3)}k` : x.toLocaleString("en-US");
  return min === max ? `${n(min)} runs each` : `${n(min)}–${n(max)} runs`;
}
