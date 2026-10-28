import { UserError, type Dataset, type MachineInfo, type Variant } from "../model.js";
import { isNumber, isObject, num, pushTo, selectGroup, variantFromSamples } from "./shared.js";

/** pytest-benchmark `--benchmark-json`. Times in seconds; raw `stats.data` only with `--benchmark-save-data`. */
export function isPytestBenchmark(json: unknown): boolean {
  return isObject(json) && Array.isArray(json.benchmarks) && isObject(json.machine_info);
}

export function parsePytestBenchmark(json: unknown, wanted: string | undefined): Dataset {
  if (!isObject(json) || !Array.isArray(json.benchmarks)) throw new UserError("Not a pytest-benchmark JSON file.");
  const groups = new Map<string, Variant[]>();
  for (const b of json.benchmarks) {
    if (!isObject(b) || !isObject(b.stats)) continue;
    const name = typeof b.name === "string" ? b.name : "benchmark";
    const group = typeof b.group === "string" ? b.group : "";
    const s = b.stats;
    const data = Array.isArray(s.data) ? s.data.filter(isNumber) : [];
    pushTo(
      groups,
      group,
      data.length > 1
        ? variantFromSamples(name, data)
        : {
            name,
            mean: num(s.mean, `${name}.mean`),
            stddev: isNumber(s.stddev) ? s.stddev : 0,
            runs: isNumber(s.rounds) ? s.rounds : 1,
          },
    );
  }
  const dataset: Dataset = { tool: "pytest-benchmark", ...selectGroup("pytest-benchmark", groups, wanted) };
  const machine = pytestMachine(json.machine_info);
  if (machine) dataset.machine = machine;
  return dataset;
}

function pytestMachine(info: unknown): MachineInfo | undefined {
  if (!isObject(info)) return undefined;
  const m: MachineInfo = {};
  const cpu = isObject(info.cpu) ? info.cpu : undefined;
  if (cpu && typeof cpu.brand_raw === "string") m.cpu = cpu.brand_raw;
  if (cpu && isNumber(cpu.count)) m.cores = cpu.count;
  if (typeof info.system === "string") {
    m.os = info.system === "Darwin" ? "macOS" : typeof info.release === "string" ? `${info.system} ${info.release}` : info.system;
  }
  if (typeof info.python_version === "string") {
    m.runtime = `${typeof info.python_implementation === "string" ? info.python_implementation : "Python"} ${info.python_version}`;
  }
  return Object.keys(m).length > 0 ? m : undefined;
}
