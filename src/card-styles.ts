import {
  bars,
  cardLabel,
  inkOn,
  skin,
  type Palette,
  clip,
  footer,
  gap,
  glowBackground,
  header,
  headline,
  methodLine,
  moreNote,
  rgb,
  shade,
  subline,
  withAlpha,
  type CardContext,
} from "./card-parts.js";
import { MORE_STYLES } from "./card-styles-more.js";
import { formatInterval, formatSpread, formatTime } from "./format.js";
import { box, type CardChild, type CardNode } from "./render.js";
import type { Variant } from "./model.js";

export interface StyleResult {
  main: CardNode;
  /** Omitted when the style draws its own footer inside `main`. */
  footer?: CardNode;
  hiddenRows: number;
  background?: Record<string, string>;
  /** The color the accent sits on, for the low-contrast warning (defaults to the theme background). */
  surface?: string;
}

export type StyleFn = (ctx: CardContext) => StyleResult;

/** Headline, interval and one bar per result. The default. */
const barsStyle: StyleFn = (ctx) => {
  const { node, hiddenRows } = bars(ctx);
  return {
    main: box({ flexDirection: "column" }, header(ctx), gap(ctx.L.pad * 0.5), headline(ctx, ctx.L.headline), subline(ctx), gap(ctx.L.pad * 0.7), node),
    footer: footer(ctx),
    hiddenRows,
    background: glowBackground(ctx),
  };
};

/** Swiss poster: one enormous figure in Space Grotesk, an orange accent, nothing else. */
const minimalStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#0c0c0b", fg: "#f3f2ec", accent: "#ff5a1f" }, { bg: "#f3f2ec", fg: "#0c0c0b", accent: "#ff4d00" });
  const { report, p, L } = ctx;
  const h = report.headline;
  const size = Math.round(L.headline * (L.width === L.height ? 2.5 : L.height === undefined ? 1.8 : 2.15));
  const figure =
    h.emphasis !== undefined
      ? box(
          { alignItems: "flex-end", gap: size * 0.1, flexWrap: "wrap" },
          box({ fontFamily: "Grotesk", fontWeight: 700, fontSize: size, letterSpacing: -size * 0.06, lineHeight: 0.82, color: p.fg }, h.emphasis),
          box({ fontFamily: "Grotesk", fontWeight: 500, fontSize: Math.round(size * 0.3), letterSpacing: -2, color: p.accent, paddingBottom: size * 0.02 }, h.text.slice(h.emphasis.length).trim()),
        )
      : box({ fontFamily: "Grotesk", fontWeight: 700, fontSize: Math.round(L.headline * 1.25), letterSpacing: -3, lineHeight: 0.95, color: p.fg }, h.text);
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      box({ flexDirection: "column", flexGrow: 1, justifyContent: "center", paddingTop: L.pad * 0.5, paddingBottom: L.pad * 0.3 }, figure, subline(ctx, Math.round(L.sub * 1.1))),
    ),
    footer: footer(ctx),
    hiddenRows: 0,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** Before → after as two cards: the baseline on white, the result on a solid accent card. */
const compareStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#131316", fg: "#fafafa", accent: "#3b82f6" }, { bg: "#eeeef1", fg: "#111113", accent: "#2563eb" });
  const { report, p, L } = ctx;
  const card = ctx.dark ? "#1e1e23" : "#ffffff";
  const big = Math.round(L.headline * 0.82);
  const panel = (v: Variant, after: boolean) =>
    box(
      {
        flexDirection: "column",
        flexGrow: 1,
        flexBasis: 0,
        minWidth: 0,
        gap: 10,
        padding: L.pad * 0.55,
        borderRadius: 26,
        backgroundColor: after ? p.accent : card,
        color: after ? p.ink : p.fg,
        boxShadow: ctx.dark ? "none" : "0 1px 2px rgba(0,0,0,0.06), 0 12px 30px rgba(0,0,0,0.06)",
      },
      box(
        { justifyContent: "space-between", alignItems: "center", fontFamily: "Mono", fontSize: L.footer, letterSpacing: 2, opacity: 0.7 },
        box({}, after ? "AFTER" : "BEFORE"),
        box({ letterSpacing: 0 }, after ? cardLabel(report.comparison) : "baseline"),
      ),
      box({ fontFamily: "Mono", fontSize: L.font, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, v.name),
      box({ fontFamily: "Grotesk", fontSize: big, fontWeight: 700, letterSpacing: -big * 0.04, lineHeight: 1, whiteSpace: "nowrap", marginTop: 8 }, formatTime(v.mean)),
      box({ fontFamily: "Mono", fontSize: L.footer, opacity: 0.7 }, `± ${formatSpread(v.mean, v.stddev)} · ${v.runs.toLocaleString("en-US")} runs`),
    );
  const others = report.rows.length - 2;
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.55),
      box({ alignItems: "center", gap: L.pad * 0.3 }, panel(report.baseline, false), arrow(p.muted, L.font * 1.6), panel(report.subject, true)),
      gap(L.pad * 0.55),
      box(
        { alignItems: "baseline", gap: 18, flexWrap: "wrap" },
        box({ fontFamily: "Grotesk" }, headline(ctx, Math.round(L.headline * 0.6))),
        box({ fontSize: L.sub, color: p.muted }, formatInterval(report.comparison)),
      ),
      ...(others > 0 ? [gap(L.rowGap), moreNote(ctx, others, p.muted, "use --style bars to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: Math.max(0, others),
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A terminal window on a bright gradient wallpaper, like a code screenshot. */
const terminalStyle: StyleFn = (ctx0) => {
  const win = "#101016";
  const accent = ctx0.accentSet ? ctx0.p.accent : "#fde047";
  const p: Palette = { bg: win, fg: "#e7e7ee", muted: "#8d8d9c", track: "#1d1d27", border: "#2b2b38", bar: "#454556", baselineBar: "#7c7c90", accent, ink: inkOn(accent) };
  const ctx = { ...ctx0, p };
  const { report, L } = ctx;
  const { node, hiddenRows } = bars({ ...ctx, L: { ...L, maxRows: Math.max(2, L.maxRows - 1) } });
  const titlebar = box(
    { alignItems: "center", gap: 8, padding: `${L.footer}px ${L.footer * 1.2}px` },
    ...["#ff5f57", "#febc2e", "#28c840"].map((c) => box({ width: 13, height: 13, borderRadius: 13, backgroundColor: c })),
    box({ flexGrow: 1, justifyContent: "center", fontFamily: "Mono", fontSize: L.footer * 0.9, color: p.muted, marginRight: 52 }, clip(`benchcard — ${report.title}`, 60)),
  );
  const prompt = box(
    { fontFamily: "Mono", fontSize: L.font, gap: 12 },
    box({ color: "#f472b6" }, "$"),
    box({ color: p.fg }, "benchcard"),
    box({ color: "#67e8f9" }, "results.json"),
  );
  const result = box(
    { flexDirection: "column", gap: 8, fontFamily: "Mono" },
    box(
      { alignItems: "baseline", gap: 16, flexWrap: "wrap" },
      box({ fontSize: L.font, color: "#c4b5fd" }, "headline"),
      box({ fontSize: Math.round(L.headline * 0.62), fontWeight: 500, color: report.comparison.clear ? accent : p.fg, letterSpacing: -1 }, report.headline.text),
      box({ fontSize: L.font, color: p.muted }, `(${formatInterval(report.comparison)})`),
    ),
    box({ fontSize: L.font * 0.9, color: p.muted }, `# ${clip(methodLine(report), 110)}`),
  );
  const markRow = ctx.mark
    ? [box({ justifyContent: "flex-end", fontFamily: "Mono", fontSize: L.footer, color: p.muted, alignItems: "center", gap: 8 }, box({ width: 8, height: 8, borderRadius: 2, backgroundColor: accent }), "benchcard")]
    : [];
  const body: CardChild[] = [prompt, gap(L.pad * 0.45), node, gap(L.pad * 0.5), result, ...(ctx.rawUrl ? [box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, marginTop: 6 }, `# raw results: ${ctx.rawUrl}`)] : [])];
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1, borderRadius: 16, border: "1px solid rgba(255,255,255,0.10)", backgroundColor: win, boxShadow: "0 30px 80px rgba(20,0,40,0.45)" },
      titlebar,
      box({ flexDirection: "column", flexGrow: 1, justifyContent: "space-between", padding: `${L.pad * 0.2}px ${L.pad * 0.6}px ${L.pad * 0.5}px` }, box({ flexDirection: "column" }, ...body), ...markRow),
    ),
    hiddenRows,
    background: {
      backgroundColor: ctx0.dark ? "#6d28d9" : "#c4b5fd",
      backgroundImage: ctx0.dark ? "linear-gradient(135deg, #5b21b6 0%, #db2777 55%, #f97316 100%)" : "linear-gradient(135deg, #a5b4fc 0%, #f9a8d4 55%, #fdba74 100%)",
    },
    surface: win,
  };
};

/** A mesh-gradient poster: a huge white headline on a dark mesh, the results on a white card. */
const gradientStyle: StyleFn = (ctx) => {
  const { p, L, report } = ctx;
  const base = ctx.accentSet ? shade(p.accent, -0.78) : "#150d38";
  const mesh = ctx.accentSet ? [p.accent, shade(p.accent, 0.35), shade(p.accent, -0.35), shade(p.accent, 0.6)] : ["#ff3d7f", "#ffb03a", "#7c3aed", "#3b82f6"];
  const ink = "#ffffff";
  const onMesh = { ...ctx, p: { ...p, fg: ink, muted: "rgba(255,255,255,0.78)", border: "rgba(255,255,255,0.25)", accent: ink } };
  const cardInk = "#141225";
  const subject = ctx.accentSet ? shade(p.accent, -0.15) : "#5b3df5";
  const onCard = { ...ctx, p: { ...p, fg: cardInk, muted: "#6b6880", border: "#e6e4ef", track: "#efedf6", accent: subject }, L: { ...L, maxRows: Math.max(2, L.maxRows - 1) } };
  const { node, hiddenRows } = bars(onCard, { subject, baseline: "#b9b5cc", other: "#d6d3e3" });
  const big = Math.round(L.headline * (L.width === L.height ? 1.35 : 1.15));
  return {
    main: box(
      { flexDirection: "column" },
      header(onMesh),
      gap(L.pad * 0.45),
      box({ fontFamily: "Grotesk" }, headline(onMesh, big, { emphasis: ink, rest: ink })),
      box({ fontSize: L.sub, color: "rgba(255,255,255,0.82)", marginTop: L.sub * 0.6 }, clip(`${report.subject.name} vs ${report.baseline.name}  ·  ${formatInterval(report.comparison)}`, 90)),
      gap(L.pad * 0.55),
      box({ flexDirection: "column", padding: `${L.pad * 0.4}px ${L.pad * 0.45}px`, borderRadius: 22, backgroundColor: "#ffffff", boxShadow: "0 24px 50px rgba(10,5,40,0.35)" }, node),
    ),
    footer: footer(onMesh, { text: "rgba(255,255,255,0.8)", border: "rgba(255,255,255,0.25)", mark: ink, dot: ink }),
    hiddenRows,
    background: {
      backgroundColor: base,
      backgroundImage: [
        `radial-gradient(circle at 100% 0%, ${mesh[0]} 0%, transparent 48%)`,
        `radial-gradient(circle at 100% 100%, ${mesh[1]} 0%, transparent 45%)`,
        `radial-gradient(circle at 0% 100%, ${mesh[2]} 0%, transparent 55%)`,
        `radial-gradient(circle at 45% 0%, ${mesh[3]} 0%, transparent 40%)`,
      ].join(", "),
    },
    surface: base,
  };
};

/** A right-pointing arrow drawn as SVG, since the bundled font subset has no arrow glyph. */
function arrow(color: string, size: number): CardNode {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
  return { type: "img", props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width: size, height: size, style: { flexShrink: 0 } } } as unknown as CardNode;
}

export const STYLES = {
  bars: barsStyle,
  minimal: minimalStyle,
  compare: compareStyle,
  terminal: terminalStyle,
  gradient: gradientStyle,
  ...MORE_STYLES,
} satisfies Record<string, StyleFn>;

export type StyleName = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as StyleName[];

/** The theme each style looks best in, used when --theme isn't given. Styles not listed default to dark. */
export const STYLE_THEMES: Partial<Record<StyleName, "dark" | "light">> = {
  minimal: "light",
  compare: "light",
  interval: "light",
  dots: "light",
  waffle: "light",
  race: "light",
  scoreboard: "light",
  table: "light",
  receipt: "light",
  brutal: "light",
  split: "light",
  editorial: "light",
};
