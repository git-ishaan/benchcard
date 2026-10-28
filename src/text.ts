import { formatInterval, formatMeasurement } from "./format.js";
import type { Report } from "./report.js";

const BAR_CELLS = 24;
const EIGHTHS = ["", "▏", "▎", "▍", "▌", "▋", "▊", "▉"];

const UNICODE = { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "─", v: "│", full: "█", dot: "·", pm: "±", x: "×", dash: "–" };
const ASCII = { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|", full: "#", dot: "-", pm: "+/-", x: "x", dash: "-" };

/**
 * A plain-text card for code comments, commit messages, PR descriptions and terminals.
 * `ascii` swaps box drawing and symbols for plain ASCII.
 */
export function renderText(report: Report, opts: { ascii?: boolean; mark?: boolean } = {}): string {
  const g = opts.ascii ? ASCII : UNICODE;
  const t = (s: string) => (opts.ascii ? s.replace(/·/g, g.dot).replace(/±/g, g.pm).replace(/×/g, g.x).replace(/–/g, g.dash).replace(/µ/g, "u").replace(/≈/g, "~").replace(/…/g, "...") : s);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const nameWidth = Math.max(...report.rows.map((r) => [...r.variant.name].length));

  const bar = (mean: number) => {
    const eighths = Math.max(1, Math.round((mean / slowest) * BAR_CELLS * 8));
    const full = Math.floor(eighths / 8);
    const part = opts.ascii ? "" : (EIGHTHS[eighths % 8] as string);
    const drawn = g.full.repeat(full) + part || g.full;
    return drawn + " ".repeat(Math.max(0, BAR_CELLS - [...drawn].length));
  };

  const lines = [
    t(`${report.headline.sentence} (${formatInterval(report.comparison)})`),
    "",
    ...report.rows.map((r) => t(`${r.variant.name.padEnd(nameWidth)}  ${bar(r.variant.mean)}  ${formatMeasurement(r.variant.mean, r.variant.stddev)}${r.isBaseline ? "  baseline" : ""}`)),
    "",
    t(`${report.tool} · ${report.runs}`),
    t(report.machine),
  ];
  const title = t(` ${report.title} `);
  const mark = opts.mark === false ? "" : " benchcard ";
  const width = Math.max(...lines.map((l) => [...l].length), [...title].length + 2, [...mark].length + 2);
  const pad = (l: string) => `${g.v} ${l}${" ".repeat(width - [...l].length)} ${g.v}`;
  return [
    `${g.tl}${g.h}${title}${g.h.repeat(width + 1 - [...title].length)}${g.tr}`,
    ...lines.map(pad),
    `${g.bl}${g.h.repeat(width + 1 - [...mark].length)}${mark}${g.h}${g.br}`,
    "",
  ].join("\n");
}
