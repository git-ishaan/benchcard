import { contrast, normalizeHex } from "./card.js";
import { box, renderCardTree } from "./render.js";
import type { Report } from "./report.js";

export interface Badge {
  svg: string;
  /** shields.io endpoint badge JSON: https://shields.io/badges/endpoint-badge */
  endpoint: { schemaVersion: 1; label: string; message: string; color: string };
}

const HEIGHT = 20;
const FONT = 11;
// JetBrains Mono advances 0.6 em per character, so text width is exact without measuring.
const CHAR = FONT * 0.6;
const PAD = 6;
const SLOWER = "#b45309";
const UNCLEAR = "#52525b";
const LABEL_BG = "#3f3f46";

/** A small README badge: "benchmark | 40× faster". Gray when there is no clear difference. */
export async function renderBadge(report: Report, opts: { label?: string | undefined; accent?: string | undefined } = {}): Promise<Badge> {
  const label = opts.label ?? "benchmark";
  const c = report.comparison;
  const message = c.clear ? report.headline.text : "no clear difference";
  const color = !c.clear ? UNCLEAR : c.ratio < 1 ? SLOWER : normalizeHex(opts.accent ?? "#15803d");
  const ink = contrast("#ffffff", color) >= contrast("#09090b", color) ? "#ffffff" : "#09090b";

  const labelWidth = Math.round([...label].length * CHAR + PAD * 2);
  const messageWidth = Math.round([...message].length * CHAR + PAD * 2);
  const cell = (text: string, width: number, bg: string, fg: string, radius: string) =>
    box({ width, height: HEIGHT, alignItems: "center", justifyContent: "center", backgroundColor: bg, color: fg, borderRadius: radius }, text);

  const tree = box(
    { width: labelWidth + messageWidth, height: HEIGHT, fontFamily: "Mono", fontSize: FONT, fontWeight: 500 },
    cell(label, labelWidth, LABEL_BG, "#ffffff", "3px 0 0 3px"),
    cell(message, messageWidth, color, ink, "0 3px 3px 0"),
  );
  const { svg } = await renderCardTree(tree, {
    width: labelWidth + messageWidth,
    height: HEIGHT,
    title: `${label}: ${message}`,
    description: `${report.headline.sentence}. Measured with ${report.tool}, ${report.runs}.`,
    idPrefix: "badge",
  });
  return { svg, endpoint: { schemaVersion: 1, label, message, color: color.slice(1) } };
}
