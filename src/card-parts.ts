import { formatInterval, formatMeasurement, relativeLabel } from "./format.js";
import type { Comparison } from "./stats.js";
import { box, type CardChild, type CardNode } from "./render.js";
import type { Report, Row } from "./report.js";

/** Colors for one card. `ink` is the text color drawn on top of `accent` (used by the gradient style). */
export interface Palette {
  bg: string;
  fg: string;
  muted: string;
  track: string;
  border: string;
  bar: string;
  baselineBar: string;
  accent: string;
  ink: string;
}

export interface Layout {
  width: number;
  height?: number;
  pad: number;
  headline: number;
  sub: number;
  row: number;
  rowGap: number;
  font: number;
  footer: number;
  maxRows: number;
  scale: number;
}

/** Everything a style needs to lay out a card. */
export interface CardContext {
  report: Report;
  p: Palette;
  L: Layout;
  mark: boolean;
  rawUrl: string | undefined;
  transparent: boolean;
  /** --theme dark. Styles with their own colors pick their dark or light variant from this. */
  dark: boolean;
  /** True when the user passed --accent; styles with their own colors then use it instead of theirs. */
  accentSet: boolean;
}

export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const withAlpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;

/** Mixes a hex color toward black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  return `#${rgb(hex).map((c) => Math.round(c + (target - c) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** "● BENCHMARK | title" */
export function header({ report, p, L }: CardContext, label = "BENCHMARK"): CardNode {
  return box(
    { alignItems: "center", gap: 14, fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 2 },
    box({ width: 9, height: 9, borderRadius: 9, backgroundColor: p.accent }),
    label,
    box({ width: 1, height: L.footer, backgroundColor: p.border }),
    box({ fontFamily: "Inter", letterSpacing: 0, fontSize: L.footer + 3, color: p.fg, fontWeight: 600 }, clip(report.title, 70)),
  );
}

/** "40× faster" with the number in the accent color. */
export function headline({ report, p }: CardContext, size: number, colors = { emphasis: p.accent, rest: p.fg }): CardNode {
  const h = report.headline;
  const parts: CardChild[] =
    h.emphasis !== undefined
      ? [box({ color: colors.emphasis }, h.emphasis), box({ marginLeft: size * 0.24 }, h.text.slice(h.emphasis.length).trim())]
      : [h.text];
  return box({ fontSize: size, fontWeight: 700, letterSpacing: -size * 0.035, lineHeight: 1, color: colors.rest, flexWrap: "wrap" }, ...parts);
}

/** "new vs old · 95% CI 39.9–40.5×" */
export function subline({ report, p, L }: CardContext, size = L.sub, color = p.muted): CardNode {
  return box(
    { fontSize: size, color, marginTop: size * 0.6 },
    clip(`${report.subject.name} vs ${report.baseline.name}  ·  ${formatInterval(report.comparison)}`, 90),
  );
}

/** Keeps the headline pair visible and fills the remaining slots in speed order. */
export function pickRows(report: Report, max: number): { shown: Row[]; hidden: number } {
  const { rows } = report;
  if (rows.length <= max) return { shown: rows, hidden: 0 };
  const slots = max - 1; // one line is used for the "+N more" note
  const keep = new Set(rows.filter((r) => r.isBaseline || r.variant === report.subject));
  for (const r of rows) {
    if (keep.size >= slots) break;
    keep.add(r);
  }
  const shown = rows.filter((r) => keep.has(r));
  return { shown, hidden: rows.length - shown.length };
}

export interface BarColors {
  subject: string;
  baseline: string;
  other: string;
  track: string;
  text: string;
  muted: string;
  border: string;
}

/** One row per result: name, a bar proportional to time, and "12.4 ms ± 0.33". */
export function bars(ctx: CardContext, colors?: Partial<BarColors>): { node: CardNode; hiddenRows: number } {
  const { report, p, L } = ctx;
  const c: BarColors = { subject: p.accent, baseline: p.baselineBar, other: p.bar, track: p.track, text: p.fg, muted: p.muted, border: p.border, ...colors };
  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const nameWidth = Math.round(L.width * 0.27);
  const valueWidth = Math.round(L.width * 0.19);

  const row = (r: Row) => {
    const pct = Math.max(0.6, (r.variant.mean / slowest) * 100);
    const isSubject = r.variant === report.subject;
    return box(
      { alignItems: "center", height: L.row, fontFamily: "Mono", fontSize: L.font },
      box(
        { width: nameWidth, paddingRight: 16, alignItems: "center", gap: 10, color: c.text },
        box({ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: nameWidth - (r.isBaseline ? 110 : 16) }, r.variant.name),
        ...(r.isBaseline ? [box({ fontSize: L.font * 0.62, color: c.muted, letterSpacing: 1, border: `1px solid ${c.border}`, borderRadius: 6, padding: "2px 6px" }, "BASELINE")] : []),
      ),
      box(
        { flexGrow: 1, height: Math.round(L.row * 0.62), borderRadius: 999, backgroundColor: c.track },
        box({ width: `${pct}%`, height: "100%", borderRadius: 999, backgroundColor: isSubject ? c.subject : r.isBaseline ? c.baseline : c.other }),
      ),
      box({ width: valueWidth, justifyContent: "flex-end", color: isSubject ? c.text : c.muted }, formatMeasurement(r.variant.mean, r.variant.stddev)),
    );
  };

  const node = box(
    { flexDirection: "column", gap: L.rowGap },
    ...shown.map(row),
    ...(hidden > 0 ? [moreNote(ctx, hidden, c.muted)] : []),
  );
  return { node, hiddenRows: hidden };
}

export const moreNote = ({ L }: CardContext, hidden: number, color: string, hint = "use --size readme to include every result") =>
  box({ fontSize: L.footer, color, fontFamily: "Mono" }, `+${hidden} more not shown · ${hint}`);

/** Tool, runs and machine (always shown), optional raw-results link and the removable mark. */
export function footer(ctx: CardContext, colors = { text: ctx.p.muted, border: ctx.p.border, mark: ctx.p.fg, dot: ctx.p.accent }): CardNode {
  const { L } = ctx;
  // Each part is its own box so long footers wrap between parts, never inside "macOS 27.0".
  const parts = methodLine(ctx.report).split(" · ").map((part, i) => box({ whiteSpace: "nowrap" }, i === 0 ? part : `·  ${part}`));
  return box(
    { borderTop: `1px solid ${colors.border}`, paddingTop: L.footer * 1.1, justifyContent: "space-between", alignItems: "flex-end", gap: 24, fontFamily: "Mono", fontSize: L.footer, color: colors.text },
    box(
      { flexDirection: "column", gap: 4, flexShrink: 1 },
      box({ flexWrap: "wrap", columnGap: 10, rowGap: 4 }, ...parts),
      ...(ctx.rawUrl ? [box({}, `raw results: ${ctx.rawUrl}`)] : []),
    ),
    ...(ctx.mark ? [box({ alignItems: "center", gap: 8, color: colors.mark, flexShrink: 0 }, box({ width: 8, height: 8, borderRadius: 2, backgroundColor: colors.dot }), "benchcard")] : []),
  );
}

export const methodLine = (report: Report) => `${report.tool} · ${report.runs} · ${report.machine}`;

export function glowBackground({ p }: CardContext): Record<string, string> {
  return {
    backgroundColor: p.bg,
    backgroundImage: `radial-gradient(circle at 8% 0%, ${withAlpha(p.accent, 0.16)} 0%, transparent 42%), radial-gradient(circle at 100% 100%, ${withAlpha(p.accent, 0.07)} 0%, transparent 38%)`,
  };
}

export const gap = (height: number) => box({ height, flexShrink: 0 });

/** relativeLabel for cards: the bundled fonts have no "≈" glyph, so an unclear result reads "no clear diff". */
export const cardLabel = (c: Comparison) => (c.clear ? relativeLabel(c) : "no clear diff");

/** Mixes hex color `a` toward hex color `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((c, i) => Math.round(c + ((y[i] as number) - c) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG 2 contrast ratio between two hex colors. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = rgb(hex).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** White or near-black, whichever reads better on `fill`. */
export const inkOn = (fill: string) => (contrast("#ffffff", fill) >= contrast("#09090b", fill) ? "#ffffff" : "#09090b");

/** A style's own colors for each theme. --accent, when given, replaces the style's accent. */
export interface Skin {
  bg: string;
  fg: string;
  accent: string;
}

export function skin(ctx: CardContext, dark: Skin, light: Skin): CardContext {
  const s = ctx.dark ? dark : light;
  const accent = ctx.accentSet ? ctx.p.accent : s.accent;
  const p: Palette = {
    bg: s.bg,
    fg: s.fg,
    muted: mix(s.fg, s.bg, 0.4),
    track: mix(s.fg, s.bg, 0.92),
    border: mix(s.fg, s.bg, 0.85),
    bar: mix(s.fg, s.bg, 0.72),
    baselineBar: mix(s.fg, s.bg, 0.5),
    accent,
    ink: inkOn(accent),
  };
  return { ...ctx, p };
}
