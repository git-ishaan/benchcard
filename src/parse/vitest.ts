import { UserError, type Dataset, type Variant } from "../model.js";
import { isNumber, isObject, num, pushTo, selectGroup, variantFromSamples } from "./shared.js";

const MS = 1e-3;

/** vitest `bench --outputJson`: { files: [{ groups: [{ fullName, benchmarks: [...] }] }] }, times in ms. */
export function isVitest(json: unknown): boolean {
  return isObject(json) && Array.isArray(json.files) && json.files.some((f) => isObject(f) && Array.isArray(f.groups));
}

export function parseVitest(json: unknown, wanted: string | undefined): Dataset {
  if (!isObject(json) || !Array.isArray(json.files)) throw new UserError("Not a vitest bench JSON export.");
  const groups = new Map<string, Variant[]>();
  for (const file of json.files) {
    if (!isObject(file) || !Array.isArray(file.groups)) continue;
    for (const g of file.groups) {
      if (!isObject(g) || !Array.isArray(g.benchmarks)) continue;
      const groupName = typeof g.fullName === "string" ? g.fullName : "";
      for (const b of g.benchmarks) {
        if (!isObject(b)) continue;
        const name = typeof b.name === "string" ? b.name : "benchmark";
        pushTo(groups, groupName, vitestVariant(name, b));
      }
    }
  }
  return { tool: "vitest bench", ...selectGroup("vitest", groups, wanted) };
}

function vitestVariant(name: string, b: Record<string, unknown>): Variant {
  const samples = Array.isArray(b.samples) ? b.samples.filter(isNumber) : [];
  if (samples.length > 1) return variantFromSamples(name, samples.map((s) => s * MS));
  return {
    name,
    mean: num(b.mean, `${name}.mean`) * MS,
    stddev: (isNumber(b.sd) ? b.sd : 0) * MS,
    runs: isNumber(b.sampleCount) ? b.sampleCount : 1,
  };
}
