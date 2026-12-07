import { contrast, gap, type CardContext, type Layout, type Palette } from "./card-parts.js";
import { STYLE_NAMES, STYLE_THEMES, STYLES, type StyleName } from "./card-styles.js";
import { formatInterval, formatMeasurement } from "./format.js";
import { UserError } from "./model.js";
import { box, renderCardTree, type RenderedCard } from "./render.js";
import type { Report } from "./report.js";

export const SIZES = ["social", "square", "readme"] as const;
export type Size = (typeof SIZES)[number];
export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];
export { STYLE_NAMES, type StyleName };
export { contrast };

export interface CardOptions {
  size: Size;
  /** Omit to use the style's own default (STYLE_THEMES); styles without one are dark. */
  theme?: Theme | undefined;
  style?: StyleName;
  accent?: string | undefined;
  transparent?: boolean;
  /** The small "benchcard" mark in the footer. The method footer itself always stays. */
  mark?: boolean;
  rawUrl?: string | undefined;
  /** Prefix for the SVG's title/desc ids, so several cards can be inlined in one HTML page. */
  idPrefix?: string;
}

export interface Card extends RenderedCard {
  /** Rows left out because they don't fit the chosen size or style. */
  hiddenRows: number;
  warnings: string[];
}

const PALETTES: Record<Theme, Omit<Palette, "accent" | "ink"> & { defaultAccent: string }> = {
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

const LAYOUTS: Record<Size, Layout> = {
  social: { width: 1200, height: 630, pad: 56, headline: 84, sub: 24, row: 34, rowGap: 10, font: 20, footer: 16, maxRows: 5, scale: 1 },
  square: { width: 1080, height: 1080, pad: 72, headline: 104, sub: 28, row: 44, rowGap: 14, font: 24, footer: 18, maxRows: 10, scale: 1 },
  readme: { width: 1200, pad: 48, headline: 64, sub: 22, row: 32, rowGap: 10, font: 20, footer: 16, maxRows: Infinity, scale: 2 },
};

export async function renderBenchCard(report: Report, opts: CardOptions): Promise<Card> {
  const style = opts.style ?? "bars";
  const layoutFn = STYLES[style];
  if (!layoutFn) throw new UserError(`Unknown --style "${style}". Use one of: ${STYLE_NAMES.join(", ")}.`);
  const L = LAYOUTS[opts.size];
  const theme: Theme = opts.theme ?? STYLE_THEMES[style] ?? "dark";
  const base = PALETTES[theme];
  const accent = normalizeHex(opts.accent ?? base.defaultAccent);
  const ink = contrast("#ffffff", accent) >= contrast("#09090b", accent) ? "#ffffff" : "#09090b";
  const p: Palette = { ...base, accent, ink };

  const ctx: CardContext = { report, p, L, mark: opts.mark !== false, rawUrl: opts.rawUrl, transparent: opts.transparent === true, dark: theme === "dark", accentSet: opts.accent !== undefined };
  const out = layoutFn(ctx);

  const warnings: string[] = [];
  const surface = style === "gradient" ? accent : opts.transparent ? (theme === "dark" ? "#000000" : "#ffffff") : (out.surface ?? base.bg);
  const foreground = style === "gradient" ? ink : accent;
  if ((style === "bars" || ctx.accentSet) && contrast(foreground, surface) < 3) {
    warnings.push(`Accent ${accent} has low contrast on the ${theme} theme of the ${style} style (below 3:1). Pick a ${contrast(surface, "#000000") > 7 ? "darker" : "lighter"} color.`);
  }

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
      ...(opts.transparent ? {} : out.background),
    },
    out.main,
    ...(out.footer ? [gap(L.pad * 0.7), out.footer] : []),
  );

  const h = report.headline;
  const description = [
    `${h.sentence} (${formatInterval(report.comparison)}).`,
    ...report.rows.map((r) => `${r.variant.name}: ${formatMeasurement(r.variant.mean, r.variant.stddev)}${r.isBaseline ? " (baseline)" : ""}.`),
    `Measured with ${report.tool} · ${report.runs} · ${report.machine}.`,
  ].join(" ");

  const rendered = await renderCardTree(root, {
    width: L.width,
    ...(L.height === undefined ? {} : { height: L.height }),
    title: h.sentence,
    description,
    scale: L.scale,
    ...(opts.idPrefix ? { idPrefix: opts.idPrefix } : {}),
  });
  return { ...rendered, hiddenRows: out.hiddenRows, warnings };
}

export function normalizeHex(input: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) throw new UserError(`--accent must be a hex color like #4ade80, got "${input}".`);
  const hex = m[1] as string;
  return `#${hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex}`.toLowerCase();
}
