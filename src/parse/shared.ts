import { UserError, type Dataset, type Variant } from "../model.js";

export function mean(xs: readonly number[]): number {
  let sum = 0;
  for (const x of xs) sum += x;
  return sum / xs.length;
}

/** Sample standard deviation (n − 1). Zero for fewer than two values. */
export function stddev(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let sq = 0;
  for (const x of xs) sq += (x - m) ** 2;
  return Math.sqrt(sq / (xs.length - 1));
}

export function variantFromSamples(name: string, samples: number[]): Variant {
  return { name, mean: mean(samples), stddev: stddev(samples), runs: samples.length, samples };
}

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function num(v: unknown, what: string): number {
  if (!isNumber(v)) throw new UserError(`Expected a number for ${what}, got ${JSON.stringify(v)}.`);
  return v;
}

const UNIT_SECONDS: Record<string, number> = { ps: 1e-12, ns: 1e-9, us: 1e-6, "µs": 1e-6, ms: 1e-3, s: 1 };

export function unitToSeconds(unit: string): number {
  const factor = UNIT_SECONDS[unit];
  if (factor === undefined) throw new UserError(`Unknown time unit "${unit}".`);
  return factor;
}

/**
 * Picks one comparison set from an input that has several groups.
 * Without `wanted`, takes the first group that has at least two variants.
 */
export function selectGroup(
  tool: string,
  groups: Map<string, Variant[]>,
  wanted: string | undefined,
): Pick<Dataset, "variants" | "group" | "groups"> {
  const names = [...groups.keys()];
  if (names.length === 0) throw new UserError(`No benchmark results found in the ${tool} input.`);
  let chosen: string | undefined;
  if (wanted !== undefined) {
    const lower = wanted.toLowerCase();
    chosen = names.find((n) => n === wanted || display(n) === wanted);
    if (chosen === undefined) {
      const partial = names.filter((n) => display(n).toLowerCase().includes(lower));
      if (partial.length === 1) chosen = partial[0];
      else if (partial.length > 1) {
        throw new UserError(`--group "${wanted}" matches several groups: ${list(partial)}. Use the full name.`);
      }
    }
    if (chosen === undefined) throw new UserError(`No group named "${wanted}". Groups in this input: ${list(names)}.`);
  } else {
    chosen = names.find((n) => (groups.get(n)?.length ?? 0) >= 2) ?? names[0];
  }
  const variants = groups.get(chosen as string) ?? [];
  const result: Pick<Dataset, "variants" | "group" | "groups"> = { variants, groups: names };
  if (chosen !== "") result.group = chosen as string;
  return result;
}

export function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const arr = map.get(key);
  if (arr) arr.push(value);
  else map.set(key, [value]);
}

/** Ungrouped results live under the key "" and are shown (and selectable) as "(top level)". */
const display = (name: string) => name || "(top level)";
const list = (xs: string[]) => xs.map((x) => `"${display(x)}"`).join(", ");
