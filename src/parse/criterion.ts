import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { UserError, type Dataset, type Variant } from "../model.js";
import { isNumber, isObject, pushTo, selectGroup, unitToSeconds, variantFromSamples } from "./shared.js";

const NS = 1e-9;

/** Per-iteration times from criterion's (iteration count, total time) sample pairs. */
function perIteration(iters: unknown, totals: unknown, factor: number, what: string): number[] {
  if (!Array.isArray(iters) || !Array.isArray(totals) || iters.length !== totals.length) {
    throw new UserError(`${what} has missing or mismatched iteration and time arrays.`);
  }
  return totals.map((t, i) => {
    const n = iters[i];
    if (!isNumber(t) || !isNumber(n) || n <= 0) throw new UserError(`${what} has an invalid sample at index ${i}.`);
    return (t / n) * factor;
  });
}

/** Rust criterion output directory (usually target/criterion): <group>/<function>/new/{benchmark,sample}.json */
export function parseCriterionDir(dir: string, wanted: string | undefined): Dataset {
  const groups = new Map<string, Variant[]>();
  for (const benchDir of findBenchmarkDirs(dir)) {
    const meta: unknown = JSON.parse(readFileSync(join(benchDir, "benchmark.json"), "utf8"));
    const sample: unknown = JSON.parse(readFileSync(join(benchDir, "sample.json"), "utf8"));
    if (!isObject(meta) || !isObject(sample)) continue;
    const fullId = typeof meta.full_id === "string" ? meta.full_id : benchDir;
    const group = typeof meta.group_id === "string" ? meta.group_id : "";
    const name =
      typeof meta.function_id === "string" ? meta.function_id
      : typeof meta.value_str === "string" ? meta.value_str
      : fullId;
    pushTo(groups, group, variantFromSamples(name, perIteration(sample.iters, sample.times, NS, fullId)));
  }
  if (groups.size === 0) {
    throw new UserError(`No criterion results under ${dir}. Point benchcard at target/criterion after running cargo bench.`);
  }
  for (const vs of groups.values()) vs.sort((a, b) => a.name.localeCompare(b.name));
  return { tool: "criterion", ...selectGroup("criterion", sortedMap(groups), wanted) };
}

function findBenchmarkDirs(dir: string): string[] {
  const found: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > 6) return;
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "report") continue;
      const p = join(d, entry.name);
      if (entry.name === "new" && isFile(join(p, "benchmark.json")) && isFile(join(p, "sample.json"))) found.push(p);
      else walk(p, depth + 1);
    }
  };
  walk(dir, 0);
  return found.sort();
}

const isFile = (p: string) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

const sortedMap = <V>(m: Map<string, V>) => new Map([...m].sort(([a], [b]) => a.localeCompare(b)));

/** `cargo criterion --message-format=json`: one JSON object per line, `reason: "benchmark-complete"`. */
export function isCargoCriterion(text: string): boolean {
  return text.split("\n").some((l) => l.includes('"reason"') && l.includes('"benchmark-complete"'));
}

export function parseCargoCriterion(text: string, wanted: string | undefined): Dataset {
  const groups = new Map<string, Variant[]>();
  for (const line of text.split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    const msg: unknown = JSON.parse(line);
    if (!isObject(msg) || msg.reason !== "benchmark-complete" || typeof msg.id !== "string") continue;
    const slash = msg.id.indexOf("/");
    const group = slash === -1 ? "" : msg.id.slice(0, slash);
    const name = slash === -1 ? msg.id : msg.id.slice(slash + 1);
    const factor = unitToSeconds(typeof msg.unit === "string" ? msg.unit : "ns");
    pushTo(groups, group, variantFromSamples(name, perIteration(msg.iteration_count, msg.measured_values, factor, msg.id)));
  }
  return { tool: "criterion", ...selectGroup("criterion", groups, wanted) };
}
