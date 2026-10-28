import { formatInterval, formatSpread, formatTime, relativeLabel, timeUnit } from "./format.js";
import type { Report } from "./report.js";

/** An accessible table version of the card, with exactly the same numbers. */
export function renderMarkdown(report: Report, opts: { image?: string | undefined; rawUrl?: string | undefined; mark?: boolean }): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  const lines = [
    `**${cell(report.headline.sentence)}** (${formatInterval(report.comparison)})`,
    "",
  ];
  if (opts.image) lines.push(`![${cell(report.headline.sentence)}](${opts.image})`, "");
  lines.push("| Variant | Mean | ± SD | Runs | vs baseline |", "|---|---:|---:|---:|---:|");
  for (const r of report.rows) {
    const v = r.variant;
    const name = r.isBaseline ? `${cell(v.name)} (baseline)` : cell(v.name);
    const rel = r.comparison ? relativeLabel(r.comparison) : "—";
    lines.push(`| ${name} | ${formatTime(v.mean)} | ${formatSpread(v.mean, v.stddev)} ${timeUnit(v.mean)} | ${v.runs.toLocaleString("en-US")} | ${rel} |`);
  }
  const footer = [report.tool, report.runs, report.machine];
  if (opts.rawUrl) footer.push(`[raw results](${opts.rawUrl})`);
  if (opts.mark !== false) footer.push("made with [benchcard](https://github.com/git-ishaan/benchcard)");
  lines.push("", `<sub>${footer.map(cell).join(" · ")}</sub>`, "");
  return lines.join("\n");
}
