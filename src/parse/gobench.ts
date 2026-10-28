import type { Dataset, MachineInfo, Variant } from "../model.js";
import { pushTo, selectGroup, variantFromSamples } from "./shared.js";

// BenchmarkConcat/plus-14   43078   5515 ns/op   21472 B/op   199 allocs/op
const LINE = /^Benchmark(\S+?)(?:-\d+)?\s+\d+\s+([\d.]+(?:e[+-]?\d+)?) ns\/op/;

/** `go test -bench` text output. Each `-count` repetition becomes one sample. */
export function isGoBench(text: string): boolean {
  return text.split("\n").some((l) => LINE.test(l.trim()));
}

export function parseGoBench(text: string, wanted: string | undefined): Dataset {
  const runs = new Map<string, Map<string, number[]>>();
  const machine: MachineInfo = {};
  let goos = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("cpu: ")) machine.cpu = line.slice(5).trim();
    if (line.startsWith("goos: ")) goos = line.slice(6).trim();
    const m = LINE.exec(line);
    if (!m) continue;
    const full = m[1] as string;
    const slash = full.indexOf("/");
    // Sub-benchmarks (BenchmarkX/a, BenchmarkX/b) form a group; top-level benchmarks share one group.
    const group = slash === -1 ? "" : full.slice(0, slash);
    const name = slash === -1 ? full : full.slice(slash + 1);
    const byName = runs.get(group) ?? new Map<string, number[]>();
    runs.set(group, byName);
    pushTo(byName, name, Number(m[2]) * 1e-9);
  }
  if (goos) machine.os = GOOS_NAMES[goos] ?? goos;

  const groups = new Map<string, Variant[]>();
  for (const [group, byName] of runs) {
    groups.set(group, [...byName].map(([name, samples]) => variantFromSamples(name, samples)));
  }
  const dataset: Dataset = { tool: "go test -bench", ...selectGroup("go test -bench", groups, wanted) };
  if (Object.keys(machine).length > 0) dataset.machine = machine;
  return dataset;
}

const GOOS_NAMES: Record<string, string> = { darwin: "macOS", linux: "Linux", windows: "Windows", freebsd: "FreeBSD" };
