import { headline, runsLabel, type Headline } from "./format.js";
import { resolveMachine, type MachineSource } from "./machine.js";
import { UserError, type Dataset, type MachineInfo, type Variant } from "./model.js";
import { compare, type Comparison } from "./stats.js";

export interface Row {
  variant: Variant;
  isBaseline: boolean;
  isFastest: boolean;
  /** Versus the baseline; undefined for the baseline row itself. */
  comparison?: Comparison;
}

export interface Report {
  tool: string;
  title: string;
  /** Rows sorted fastest first. */
  rows: Row[];
  baseline: Variant;
  subject: Variant;
  comparison: Comparison;
  headline: Headline;
  runs: string;
  machine: string;
  machineSource: MachineSource;
  notes: string[];
}

export interface ReportOptions {
  baseline?: string | undefined;
  labels?: string[] | undefined;
  title?: string | undefined;
  machine?: string | undefined;
  /** True when the user picked a group with --group; suppresses the "other groups" note. */
  groupChosen?: boolean;
  detectMachine?: () => MachineInfo;
}

/** Combines several parsed inputs into one comparison set (for example a base run and a head run). */
export function mergeDatasets(datasets: Dataset[], labels: string[] | undefined): Dataset {
  const variants = datasets.flatMap((d) => d.variants.map((v) => ({ ...v })));
  if (labels !== undefined) {
    if (labels.length !== variants.length) {
      throw new UserError(
        `--labels has ${labels.length} name(s) but the input has ${variants.length} result(s): ` +
          `${variants.map((v) => `"${v.name}"`).join(", ")}.`,
      );
    }
    variants.forEach((v, i) => (v.name = labels[i] as string));
  }
  const seen = new Set<string>();
  for (const v of variants) {
    if (seen.has(v.name)) {
      throw new UserError(`Two results are both named "${v.name}". Rename them with --labels, for example --labels base,head.`);
    }
    seen.add(v.name);
  }
  const first = datasets[0];
  if (!first) throw new UserError("No input files given.");
  const merged: Dataset = { tool: [...new Set(datasets.map((d) => d.tool))].join(" + "), variants };
  const machine = datasets.find((d) => d.machine)?.machine;
  if (machine) merged.machine = machine;
  const groups = datasets.map((d) => d.group).filter((g): g is string => g !== undefined);
  if (groups.length > 0) merged.group = [...new Set(groups)].join(" + ");
  if (first.groups) merged.groups = first.groups;
  return merged;
}

export function buildReport(data: Dataset, opts: ReportOptions = {}): Report {
  if (data.variants.length < 2) {
    const only = data.variants[0]?.name ?? "nothing";
    throw new UserError(
      `A card compares at least two results, but the input only has "${only}". ` +
        `Benchmark two or more variants, or pass several files (for example base.json head.json).`,
    );
  }
  const tooFew = data.variants.filter((v) => v.runs < 2);
  if (tooFew.length > 0) {
    throw new UserError(
      `Not enough runs to make an honest claim: ${tooFew.map((v) => `"${v.name}"`).join(", ")} ran only once. ` +
        `Re-run with more repetitions (hyperfine --runs 10, go test -count 10).`,
    );
  }

  const sorted = [...data.variants].sort((a, b) => a.mean - b.mean);
  const baseline = opts.baseline !== undefined ? findVariant(sorted, opts.baseline) : (sorted[1] as Variant);
  const fastest = sorted[0] as Variant;
  // The headline compares the fastest result with the baseline (or the runner-up, if the baseline is the fastest).
  const subject = fastest === baseline ? (sorted[1] as Variant) : fastest;
  const comparison = compare(subject, baseline);

  const rows: Row[] = sorted.map((v) => {
    const row: Row = { variant: v, isBaseline: v === baseline, isFastest: v === fastest };
    if (v !== baseline) row.comparison = v === subject ? comparison : compare(v, baseline);
    return row;
  });

  const notes: string[] = [];
  if (!opts.groupChosen && data.groups && data.groups.length > 1) {
    const others = data.groups.filter((g) => g !== (data.group ?? "")).map((g) => `"${g || "(top level)"}"`);
    notes.push(`The input has ${data.groups.length} groups; using "${data.group ?? "(top level)"}". Others: ${others.join(", ")}. Pick one with --group.`);
  }
  const machine = resolveMachine(data.machine, opts.machine, opts.detectMachine);
  return {
    tool: data.tool,
    title: opts.title ?? defaultTitle(data, subject, baseline),
    rows,
    baseline,
    subject,
    comparison,
    headline: headline(subject.name, baseline.name, comparison),
    runs: runsLabel(sorted.map((v) => v.runs)),
    machine: machine.text,
    machineSource: machine.source,
    notes,
  };
}

function findVariant(variants: Variant[], name: string): Variant {
  const exact = variants.find((v) => v.name === name) ?? variants.find((v) => v.name.toLowerCase() === name.toLowerCase());
  if (!exact) {
    throw new UserError(`--baseline "${name}" is not in the input. Results: ${variants.map((v) => `"${v.name}"`).join(", ")}.`);
  }
  return exact;
}

function defaultTitle(data: Dataset, subject: Variant, baseline: Variant): string {
  if (data.group) return data.group.split(" > ").at(-1) ?? data.group;
  return data.variants.length === 2 ? `${subject.name} vs ${baseline.name}` : `${data.variants.length} variants`;
}
