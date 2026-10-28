import { formatInterval, formatMeasurement } from "./format.js";
import { UserError } from "./model.js";
import { box, renderCardTree, type CardChild, type RenderedCard } from "./render.js";
import type { Report, Row } from "./report.js";

export const SIZES = ["social", "square", "readme"] as const;
export type Size = (typeof SIZES)[number];
export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];

export interface CardOptions {
  size: Size;
  theme: Theme;
  accent?: string | undefined;
  transparent?: boolean;
  /** The small "benchcard" mark in the footer. The method footer itself always stays. */
  mark?: boolean;
  rawUrl?: string | undefined;
}

export interface Card extends RenderedCard {
  /** Rows left out because they don't fit the chosen size. */
  hiddenRows: number;
  warnings: string[];
}

interface Palette {
  bg: string;
  fg: string;
  muted: string;
  track: string;
  border: string;
  bar: string;
  baselineBar: string;
  accent: string;
}

const PALETTES: Record<Theme, Omit<Palette, "accent"> & { defaultAccent: string }> = {
  dark: {
    bg: "#09090b",
    fg: "#fafafa",
    muted: "#a1a1aa",
    track: "rgba(255,255,255,0.06)",
    border: "rgba(255,255,255,0.10)",
    bar: "rgba(255,255,255,0.22)",
    baselineBar: "rgba(255,255,255,0.42)",
    defaultAccent: "#4ade80",
  },
  light: {
    bg: "#ffffff",
    fg: "#09090b",
    muted: "#52525b",
    track: "rgba(0,0,0,0.05)",
    border: "rgba(0,0,0,0.10)",
    bar: "rgba(0,0,0,0.20)",
    baselineBar: "rgba(0,0,0,0.40)",
    defaultAccent: "#15803d",
  },
};

interface Layout {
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

const LAYOUTS: Record<Size, Layout> = {
  social: { width: 1200, height: 630, pad: 56, headline: 84, sub: 24, row: 34, rowGap: 10, font: 20, footer: 16, maxRows: 5, scale: 1 },
  square: { width: 1080, height: 1080, pad: 72, headline: 104, sub: 28, row: 44, rowGap: 14, font: 24, footer: 18, maxRows: 10, scale: 1 },
  readme: { width: 1200, pad: 48, headline: 64, sub: 22, row: 32, rowGap: 10, font: 20, footer: 16, maxRows: Infinity, scale: 2 },
};

export async function renderBenchCard(report: Report, opts: CardOptions): Promise<Card> {
  const L = LAYOUTS[opts.size];
  const base = PALETTES[opts.theme];
  const accent = normalizeHex(opts.accent ?? base.defaultAccent);
  const p: Palette = { ...base, accent };
  const warnings: string[] = [];
  const bgForContrast = opts.transparent ? (opts.theme === "dark" ? "#000000" : "#ffffff") : base.bg;
  if (contrast(accent, bgForContrast) < 3) {
    warnings.push(`Accent ${accent} has low contrast on the ${opts.theme} theme (below 3:1). Pick a ${opts.theme === "dark" ? "lighter" : "darker"} color.`);
  }

  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const nameWidth = Math.round(L.width * 0.27);
  const valueWidth = Math.round(L.width * 0.19);

  const header = box(
    { alignItems: "center", gap: 14, fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 2 },
    box({ width: 9, height: 9, borderRadius: 9, backgroundColor: p.accent }),
    "BENCHMARK",
    box({ width: 1, height: L.footer, backgroundColor: p.border }),
    box({ fontFamily: "Inter", letterSpacing: 0, fontSize: L.footer + 3, color: p.fg, fontWeight: 600 }, clip(report.title, 70)),
  );

  const h = report.headline;
  const headlineParts: CardChild[] =
    h.emphasis !== undefined
      ? [box({ color: p.accent }, h.emphasis), box({ marginLeft: L.headline * 0.24 }, h.text.slice(h.emphasis.length).trim())]
      : [h.text];
  const headline = box(
    { fontSize: L.headline, fontWeight: 700, letterSpacing: -L.headline * 0.035, lineHeight: 1, color: p.fg },
    ...headlineParts,
  );
  const sub = box(
    { fontSize: L.sub, color: p.muted, marginTop: L.sub * 0.6 },
    clip(`${report.subject.name} vs ${report.baseline.name}  ·  ${formatInterval(report.comparison)}`, 90),
  );

  const rowNode = (row: Row) => {
    const pct = Math.max(0.6, (row.variant.mean / slowest) * 100);
    const color = row.variant === report.subject ? p.accent : row.isBaseline ? p.baselineBar : p.bar;
    return box(
      { alignItems: "center", height: L.row, fontFamily: "Mono", fontSize: L.font },
      box(
        { width: nameWidth, paddingRight: 16, alignItems: "center", gap: 10, color: p.fg },
        box({ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: nameWidth - (row.isBaseline ? 110 : 16) }, row.variant.name),
        ...(row.isBaseline ? [box({ fontSize: L.font * 0.62, color: p.muted, letterSpacing: 1, border: `1px solid ${p.border}`, borderRadius: 6, padding: "2px 6px" }, "BASELINE")] : []),
      ),
      box(
        { flexGrow: 1, height: Math.round(L.row * 0.62), borderRadius: 999, backgroundColor: p.track },
        box({ width: `${pct}%`, height: "100%", borderRadius: 999, backgroundColor: color }),
      ),
      box({ width: valueWidth, justifyContent: "flex-end", color: row.variant === report.subject ? p.fg : p.muted }, formatMeasurement(row.variant.mean, row.variant.stddev)),
    );
  };

  const bars = box(
    { flexDirection: "column", gap: L.rowGap, marginTop: L.pad * 0.7 },
    ...shown.map(rowNode),
    ...(hidden > 0 ? [box({ fontSize: L.footer, color: p.muted, fontFamily: "Mono" }, `+${hidden} more not shown · use --size readme to include every result`)] : []),
  );

  const method = `${report.tool} · ${report.runs} · ${report.machine}`;
  // Each part is its own box so long footers wrap between parts, never inside "macOS 27.0".
  const methodParts = method.split(" · ").map((part, i) => box({ whiteSpace: "nowrap" }, i === 0 ? part : `·  ${part}`));
  const footer = box(
    { borderTop: `1px solid ${p.border}`, paddingTop: L.footer * 1.1, marginTop: L.pad * 0.7, justifyContent: "space-between", alignItems: "flex-end", gap: 24, fontFamily: "Mono", fontSize: L.footer, color: p.muted },
    box(
      { flexDirection: "column", gap: 4, flexShrink: 1 },
      box({ flexWrap: "wrap", columnGap: 10, rowGap: 4 }, ...methodParts),
      ...(opts.rawUrl ? [box({}, `raw results: ${opts.rawUrl}`)] : []),
    ),
    ...(opts.mark === false ? [] : [box({ alignItems: "center", gap: 8, color: p.fg, flexShrink: 0 }, box({ width: 8, height: 8, borderRadius: 2, backgroundColor: p.accent }), "benchcard")]),
  );

  const background: Record<string, string> = opts.transparent
    ? {}
    : {
        backgroundColor: p.bg,
        backgroundImage: `radial-gradient(circle at 8% 0%, ${withAlpha(accent, 0.16)} 0%, transparent 42%), radial-gradient(circle at 100% 100%, ${withAlpha(accent, 0.07)} 0%, transparent 38%)`,
      };

  // Satori sizes boxes as content-box, so the padding is subtracted here to keep the card at its exact size.
  const root = box(
    {
      width: L.width - 2 * L.pad,
      ...(L.height === undefined ? {} : { height: L.height - 2 * L.pad }),
      boxSizing: "content-box",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: L.pad,
      fontFamily: "Inter",
      color: p.fg,
      ...background,
    },
    box({ flexDirection: "column" }, header, box({ height: L.pad * 0.5 }), headline, sub, bars),
    footer,
  );

  const description = [
    `${h.sentence} (${formatInterval(report.comparison)}).`,
    ...report.rows.map((r) => `${r.variant.name}: ${formatMeasurement(r.variant.mean, r.variant.stddev)}${r.isBaseline ? " (baseline)" : ""}.`),
    `Measured with ${method}.`,
  ].join(" ");

  const rendered = await renderCardTree(root, {
    width: L.width,
    ...(L.height === undefined ? {} : { height: L.height }),
    title: h.sentence,
    description,
    scale: L.scale,
  });
  return { ...rendered, hiddenRows: hidden, warnings };
}

/** Keeps the headline pair visible and fills the remaining slots in speed order. */
function pickRows(report: Report, max: number): { shown: Row[]; hidden: number } {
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

function normalizeHex(input: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) throw new UserError(`--accent must be a hex color like #4ade80, got "${input}".`);
  const hex = m[1] as string;
  return `#${hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex}`.toLowerCase();
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const withAlpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;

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

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
