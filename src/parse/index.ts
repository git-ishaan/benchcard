import { readFileSync, statSync } from "node:fs";
import { UserError, type Dataset } from "../model.js";
import { isBenchmarkJs, parseBenchmarkJs } from "./benchmarkjs.js";
import { isCargoCriterion, parseCargoCriterion, parseCriterionDir } from "./criterion.js";
import { isGoBench, parseGoBench } from "./gobench.js";
import { isHyperfine, parseHyperfine } from "./hyperfine.js";
import { isPytestBenchmark, parsePytestBenchmark } from "./pytest.js";
import { isTinybench, parseTinybench } from "./tinybench.js";
import { isVitest, parseVitest } from "./vitest.js";

export const FORMATS = [
  "hyperfine",
  "vitest",
  "tinybench",
  "go",
  "criterion",
  "cargo-criterion",
  "pytest-benchmark",
  "benchmarkjs",
] as const;
export type Format = (typeof FORMATS)[number];

export function isFormat(s: string): s is Format {
  return (FORMATS as readonly string[]).includes(s);
}

export interface ParseOptions {
  format?: Format | undefined;
  group?: string | undefined;
}

/** Reads one input (a file, a criterion directory, or "-" for stdin) and returns its comparison set. */
export function parseInput(path: string, opts: ParseOptions = {}): Dataset {
  if (path !== "-" && isDirectory(path)) {
    if (opts.format !== undefined && opts.format !== "criterion") {
      throw new UserError(`${path} is a directory; only --format criterion reads directories.`);
    }
    return checked(parseCriterionDir(path, opts.group), path);
  }
  const text = readText(path);
  return checked(parseText(text, path, opts), path);
}

export function parseText(text: string, label: string, opts: ParseOptions = {}): Dataset {
  const json = tryJson(text);
  const format = opts.format ?? detect(text, json);
  if (format === undefined) {
    throw new UserError(
      `Could not recognise the format of ${label}. Supported: ${FORMATS.join(", ")}. ` +
        `Pass --format <name> if the file is one of these.`,
    );
  }
  const needJson = (f: Format) => {
    if (json === undefined) throw new UserError(`${label} is not valid JSON, but --format ${f} expects JSON.`);
    return json;
  };
  switch (format) {
    case "hyperfine":
      return parseHyperfine(needJson(format));
    case "vitest":
      return parseVitest(needJson(format), opts.group);
    case "tinybench":
      return parseTinybench(needJson(format));
    case "pytest-benchmark":
      return parsePytestBenchmark(needJson(format), opts.group);
    case "go":
      return parseGoBench(text, opts.group);
    case "cargo-criterion":
      return parseCargoCriterion(text, opts.group);
    case "benchmarkjs":
      return parseBenchmarkJs(text);
    case "criterion":
      throw new UserError(`--format criterion reads the target/criterion directory, not a file. Pass the directory path.`);
  }
}

function detect(text: string, json: unknown): Format | undefined {
  if (isCargoCriterion(text)) return "cargo-criterion";
  if (json !== undefined) {
    if (isHyperfine(json)) return "hyperfine";
    if (isVitest(json)) return "vitest";
    if (isPytestBenchmark(json)) return "pytest-benchmark";
    if (isTinybench(json)) return "tinybench";
    return undefined;
  }
  if (isGoBench(text)) return "go";
  if (isBenchmarkJs(text)) return "benchmarkjs";
  return undefined;
}

function checked(d: Dataset, label: string): Dataset {
  if (d.variants.length === 0) throw new UserError(`No benchmark results found in ${label}.`);
  for (const v of d.variants) {
    if (!(v.mean > 0) || !Number.isFinite(v.mean)) {
      throw new UserError(`"${v.name}" in ${label} has an invalid mean time (${v.mean}).`);
    }
  }
  return d;
}

function readText(path: string): string {
  try {
    return readFileSync(path === "-" ? 0 : path, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") throw new UserError(`File not found: ${path}`);
    throw new UserError(`Could not read ${path === "-" ? "stdin" : path}: ${(err as Error).message}`);
  }
}

function tryJson(text: string): unknown {
  const t = text.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

function isDirectory(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}
