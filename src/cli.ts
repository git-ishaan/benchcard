import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname } from "node:path";
import { parseArgs } from "node:util";
import { renderBenchCard, SIZES, THEMES, type Size, type Theme } from "./card.js";
import { formatInterval, formatMeasurement } from "./format.js";
import { renderMarkdown } from "./markdown.js";
import { UserError } from "./model.js";
import { FORMATS, isFormat, parseInput } from "./parse/index.js";
import { buildReport, mergeDatasets, type Report } from "./report.js";

const { version } = createRequire(import.meta.url)("../../package.json") as { version: string };

const HELP = `benchcard ${version}
Turn benchmark results into an honest, shareable card.

Usage
  benchcard <results...> [options]

  <results>   A results file from a supported tool, a target/criterion directory,
              or - to read from stdin. Several files are combined into one comparison.

Examples
  hyperfine --export-json r.json 'old-cmd' 'new-cmd'
  benchcard r.json
  benchcard r.json --size readme --markdown --theme light
  benchcard base.json head.json --labels base,head

Card
  -o, --out <path>        Output file (default benchcard.png). An .svg is written next to it.
      --size <size>       social (1200×630, default) · square (1080×1080) · readme (wide, all rows)
      --theme <theme>     dark (default) · light
      --accent <hex>      Accent color, e.g. #f97316
      --transparent       No background (pairs well with --size readme)
      --title <text>      Small title above the headline
      --no-mark           Remove the small "benchcard" mark (the method footer always stays)
      --raw-url <url>     Link to the raw results, shown in the footer

Data
      --baseline <name>   Result to compare against (default: the second fastest)
      --group <name>      Pick one group when the input has several
      --labels <a,b,...>  Rename results in input order (useful when combining files)
      --format <name>     Skip auto-detection: ${FORMATS.join(", ")}
      --machine <text>    Override the machine line, e.g. "GitHub Actions · ubuntu-24.04 · 4 cores"

Output
      --markdown          Also write a Markdown table next to the image (.md)
      --json              Print a machine-readable summary instead of text
  -q, --quiet             Print errors only
      --plain             ASCII output without color or symbols
      --no-color          Disable color (NO_COLOR is respected too)
  -h, --help              Show this help
  -v, --version           Show the version

Exit codes: 0 card written · 2 usage or input error
Docs: https://github.com/git-ishaan/benchcard/blob/main/docs/guide.md`;

const OPTIONS = {
  out: { type: "string", short: "o" },
  size: { type: "string" },
  theme: { type: "string" },
  accent: { type: "string" },
  transparent: { type: "boolean" },
  title: { type: "string" },
  "no-mark": { type: "boolean" },
  "raw-url": { type: "string" },
  baseline: { type: "string" },
  group: { type: "string" },
  labels: { type: "string" },
  format: { type: "string" },
  machine: { type: "string" },
  markdown: { type: "boolean" },
  json: { type: "boolean" },
  quiet: { type: "boolean", short: "q" },
  plain: { type: "boolean" },
  "no-color": { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
} as const;

export async function main(argv: string[]): Promise<number> {
  let args: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
  try {
    args = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (err) {
    return fail(`${(err as Error).message}\nRun benchcard --help for usage.`, false);
  }
  const o = args.values;
  const plain = o.plain === true;
  const color = !plain && o["no-color"] !== true && !process.env.NO_COLOR && process.stdout.isTTY === true;
  const out = new Output(color, plain, o.quiet === true || o.json === true);

  if (o.help) return print(HELP, plain);
  if (o.version) return print(version, plain);

  try {
    if (args.positionals.length === 0) {
      throw new UserError("Give a benchmark results file, for example: benchcard results.json\nRun benchcard --help for usage.");
    }
    const size = pick(o.size, SIZES, "social", "--size");
    const theme = pick(o.theme, THEMES, "dark", "--theme");
    if (o.format !== undefined && !isFormat(o.format)) {
      throw new UserError(`Unknown --format "${o.format}". Supported: ${FORMATS.join(", ")}.`);
    }
    const format = o.format;
    const labels = o.labels?.split(",").map((s) => s.trim()).filter(Boolean);

    const datasets = args.positionals.map((p) => parseInput(p, { format, group: o.group }));
    const report = buildReport(mergeDatasets(datasets, labels), { baseline: o.baseline, title: o.title, machine: o.machine, groupChosen: o.group !== undefined });
    const card = await renderBenchCard(report, {
      size,
      theme,
      accent: o.accent,
      transparent: o.transparent === true,
      mark: o["no-mark"] !== true,
      rawUrl: o["raw-url"],
    });

    const target = o.out ?? "benchcard.png";
    const stem = [".png", ".svg"].includes(extname(target).toLowerCase()) ? target.slice(0, -4) : target;
    if (dirname(stem) !== ".") mkdirSync(dirname(stem), { recursive: true });
    const files: Record<string, string> = { png: `${stem}.png`, svg: `${stem}.svg` };
    writeFileSync(files.png as string, card.png);
    writeFileSync(files.svg as string, card.svg);
    if (o.markdown) {
      files.markdown = `${stem}.md`;
      writeFileSync(files.markdown, renderMarkdown(report, { image: basename(files.png as string), rawUrl: o["raw-url"], mark: o["no-mark"] !== true }));
    }

    if (o.json) {
      process.stdout.write(`${JSON.stringify(toJson(report, files, card.warnings, { width: card.width, height: card.height }), null, 2)}\n`);
      return 0;
    }
    for (const n of report.notes) out.err(`note: ${n}`);
    for (const w of card.warnings) out.err(`warning: ${w}`);
    out.summary(report, args.positionals, files, card, size);
    return 0;
  } catch (err) {
    if (err instanceof UserError) return fail(err.message, plain);
    return fail(`Unexpected error: ${(err as Error).stack ?? String(err)}\nPlease report this at https://github.com/git-ishaan/benchcard/issues`, plain);
  }
}

function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T, flag: string): T {
  if (value === undefined) return fallback;
  if ((allowed as readonly string[]).includes(value)) return value as T;
  throw new UserError(`Unknown ${flag} "${value}". Use one of: ${allowed.join(", ")}.`);
}

function toJson(report: Report, files: Record<string, string>, warnings: string[], size: { width: number; height: number }) {
  const c = report.comparison;
  return {
    version,
    tool: report.tool,
    title: report.title,
    headline: { text: report.headline.text, sentence: report.headline.sentence, ratio: c.ratio, low: c.low, high: c.high, clear: c.clear, method: c.method },
    subject: report.subject.name,
    baseline: report.baseline.name,
    results: report.rows.map((r) => ({
      name: r.variant.name,
      meanSeconds: r.variant.mean,
      stddevSeconds: r.variant.stddev,
      runs: r.variant.runs,
      baseline: r.isBaseline,
      vsBaseline: r.comparison ? { ratio: r.comparison.ratio, low: r.comparison.low, high: r.comparison.high, clear: r.comparison.clear } : null,
    })),
    machine: { text: report.machine, source: report.machineSource },
    files,
    image: size,
    notes: report.notes,
    warnings,
  };
}

const ASCII: Record<string, string> = { "·": "-", "±": "+/-", "×": "x", "–": "-", "—": "-", "µ": "u", "≈": "~", "…": "...", "●": "*" };
const toAscii = (s: string) => s.replace(/[·±×–—µ≈…●]/g, (c) => ASCII[c] ?? c);

function print(text: string, plain: boolean): number {
  process.stdout.write(`${plain ? toAscii(text) : text}\n`);
  return 0;
}

function fail(message: string, plain: boolean): number {
  process.stderr.write(`benchcard: ${plain ? toAscii(message) : message}\n`);
  return 2;
}

class Output {
  constructor(
    private color: boolean,
    private plain: boolean,
    private silent: boolean,
  ) {}

  private paint = (code: string, s: string) => (this.color ? `\x1b[${code}m${s}\x1b[0m` : s);
  bold = (s: string) => this.paint("1", s);
  dim = (s: string) => this.paint("2", s);
  green = (s: string) => this.paint("32", s);

  line(s = "") {
    if (!this.silent) process.stdout.write(`${this.plain ? toAscii(s) : s}\n`);
  }

  err(s: string) {
    if (!this.silent) process.stderr.write(`${this.plain ? toAscii(s) : s}\n`);
  }

  summary(report: Report, inputs: string[], files: Record<string, string>, card: { width: number; height: number; hiddenRows: number }, size: Size) {
    const source = inputs.map((p) => (p === "-" ? "stdin" : p)).join(", ");
    this.line(`${this.bold("benchcard")} · reading ${source} ${this.dim(`(${report.tool}, ${report.rows.length} results, ${report.runs})`)}`);
    this.line();
    const width = Math.max(...report.rows.map((r) => r.variant.name.length));
    for (const r of report.rows) {
      const name = r.variant.name.padEnd(width);
      const value = formatMeasurement(r.variant.mean, r.variant.stddev);
      const tag = r.isBaseline ? this.dim("  baseline") : "";
      this.line(`  ${r.variant === report.subject ? this.green(name) : name}  ${value}${tag}`);
    }
    this.line();
    const h = report.headline;
    this.line(`  ${"Headline".padEnd(10)}${report.comparison.clear ? this.bold(this.green(h.text)) : this.bold(h.text)}  ${this.dim(`(${formatInterval(report.comparison)})`)}`);
    this.line(`  ${"".padEnd(10)}${this.dim(h.sentence)}`);
    this.line(`  ${"Machine".padEnd(10)}${report.machine}`);
    if (report.machineSource === "detected") {
      this.line(`  ${"".padEnd(10)}${this.dim('detected on this computer; pass --machine "…" if the benchmark ran elsewhere')}`);
    }
    if (card.hiddenRows > 0) {
      this.line(`  ${"".padEnd(10)}${this.dim(`${card.hiddenRows} result(s) didn't fit the ${size} card; --size readme shows all`)}`);
    }
    this.line();
    const written = [`${files.png} (${card.width}×${card.height})`, files.svg, files.markdown].filter(Boolean).join(" · ");
    this.line(`  wrote ${written}`);
  }
}
