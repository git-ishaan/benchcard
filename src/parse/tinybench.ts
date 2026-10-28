import { UserError, type Dataset, type MachineInfo, type Variant } from "../model.js";
import { isNumber, isObject, num, variantFromSamples } from "./shared.js";

const MS = 1e-3;

/**
 * tinybench tasks saved with
 *   JSON.stringify(bench.tasks.map(t => ({ name: t.name, result: t.result })))
 * v3+ keeps latency stats under `result.latency`; v2 keeps them on `result` directly. Times in ms.
 */
export function isTinybench(json: unknown): boolean {
  return Array.isArray(json) && json.length > 0 && json.every((t) => isObject(t) && typeof t.name === "string" && "result" in t);
}

export function parseTinybench(json: unknown): Dataset {
  if (!Array.isArray(json)) throw new UserError("Not a tinybench task list.");
  let machine: MachineInfo | undefined;
  const variants: Variant[] = [];
  for (const task of json) {
    if (!isObject(task) || typeof task.name !== "string") continue;
    const result = task.result;
    if (!isObject(result)) throw new UserError(`tinybench task "${task.name}" has no result. Did the benchmark run?`);
    if (result.state === "errored" || "error" in result) {
      throw new UserError(`tinybench task "${task.name}" failed while running, so it has no timings.`);
    }
    const stats = isObject(result.latency) ? result.latency : result;
    variants.push(tinyVariant(task.name, stats));
    if (machine === undefined && typeof result.runtime === "string" && result.runtime !== "unknown") {
      const runtime = result.runtime === "node" ? "Node" : result.runtime;
      machine = { runtime: typeof result.runtimeVersion === "string" ? `${runtime} ${result.runtimeVersion}` : runtime };
    }
  }
  const dataset: Dataset = { tool: "tinybench", variants };
  if (machine) dataset.machine = machine;
  return dataset;
}

function tinyVariant(name: string, s: Record<string, unknown>): Variant {
  const samples = Array.isArray(s.samples) ? s.samples.filter(isNumber) : [];
  if (samples.length > 1) return variantFromSamples(name, samples.map((x) => x * MS));
  const runs = isNumber(s.samplesCount) ? s.samplesCount : isNumber(s.samples) ? s.samples : 1;
  return { name, mean: num(s.mean, `${name}.mean`) * MS, stddev: (isNumber(s.sd) ? s.sd : 0) * MS, runs };
}
