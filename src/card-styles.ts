import {
  bars,
  cardLabel,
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

/** Just the claim: a very large headline, the interval and the method. */
const minimalStyle: StyleFn = (ctx) => {
  const { L } = ctx;
  const size = Math.round(L.headline * (L.height === undefined ? 1.4 : 1.65));
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      box({ flexDirection: "column", flexGrow: 1, justifyContent: "center", paddingTop: L.pad * 0.6, paddingBottom: L.pad * 0.6 }, headline(ctx, size), subline(ctx, Math.round(L.sub * 1.15))),
    ),
    footer: footer(ctx),
    hiddenRows: 0,
    background: glowBackground(ctx),
  };
};

/** Before → after: the baseline and the headline result side by side as big numbers. */
const compareStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const big = Math.round(L.headline * 0.78);
  const panel = (v: Variant, role: "before" | "after") => {
    const after = role === "after";
    return box(
      {
        flexDirection: "column",
        flexGrow: 1,
        flexBasis: 0,
        gap: 10,
        padding: L.pad * 0.55,
        borderRadius: 22,
        border: `1px solid ${after ? withAlpha(p.accent, 0.45) : p.border}`,
        backgroundColor: after ? withAlpha(p.accent, 0.08) : p.track,
      },
      box(
        { justifyContent: "space-between", alignItems: "center", fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 2 },
        box({}, after ? "AFTER" : "BEFORE"),
        box({ letterSpacing: 0, color: after && report.comparison.clear ? p.accent : p.muted }, after ? cardLabel(report.comparison) : "baseline"),
      ),
      box({ fontFamily: "Mono", fontSize: L.font, color: p.fg, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, v.name),
      box({ fontSize: big, fontWeight: 700, letterSpacing: -big * 0.03, lineHeight: 1, color: after ? p.accent : p.fg }, formatTime(v.mean)),
      box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted }, `± ${formatSpread(v.mean, v.stddev)} · ${v.runs.toLocaleString("en-US")} runs`),
    );
  };
  const others = report.rows.length - 2;
  const verdict = box(
    { alignItems: "baseline", gap: 18, flexWrap: "wrap" },
    headline(ctx, Math.round(L.headline * 0.62)),
    box({ fontSize: L.sub, color: p.muted }, formatInterval(report.comparison)),
  );
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.55),
      box({ alignItems: "center", gap: L.pad * 0.35 }, panel(report.baseline, "before"), arrow(p.muted, L.font * 1.6), panel(report.subject, "after")),
      gap(L.pad * 0.55),
      verdict,
      ...(others > 0 ? [gap(L.rowGap), moreNote(ctx, others, p.muted, "use --style bars to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: Math.max(0, others),
    background: glowBackground(ctx),
  };
};

/** The card as a terminal window, for developer-tool launches. */
const terminalStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const dark = rgb(p.bg)[0] < 128;
  const windowBg = dark ? "#0c0c0f" : "#fbfbfb";
  const { node, hiddenRows } = bars({ ...ctx, L: { ...L, maxRows: Math.max(2, L.maxRows - 1) } });
  const titlebar = box(
    { alignItems: "center", gap: 8, padding: `${L.footer}px ${L.footer * 1.2}px`, borderBottom: `1px solid ${p.border}` },
    ...["#ff5f57", "#febc2e", "#28c840"].map((c) => box({ width: 12, height: 12, borderRadius: 12, backgroundColor: c })),
    box({ flexGrow: 1, justifyContent: "center", fontFamily: "Mono", fontSize: L.footer * 0.9, color: p.muted, marginRight: 52 }, clip(`benchcard — ${report.title}`, 60)),
  );
  const prompt = box(
    { fontFamily: "Mono", fontSize: L.font, color: p.muted, gap: 12 },
    box({ color: p.accent }, "$"),
    box({ color: p.fg }, "benchcard"),
  );
  const result = box(
    { flexDirection: "column", gap: 8, fontFamily: "Mono" },
    box(
      { alignItems: "baseline", gap: 16, flexWrap: "wrap" },
      box({ fontSize: L.font, color: p.muted }, "Headline"),
      box({ fontSize: Math.round(L.headline * 0.62), fontWeight: 500, color: report.comparison.clear ? p.accent : p.fg, letterSpacing: -1 }, report.headline.text),
      box({ fontSize: L.font, color: p.muted }, `(${formatInterval(report.comparison)})`),
    ),
    box({ fontSize: L.font * 0.9, color: p.muted }, `# ${clip(methodLine(report), 110)}`),
  );
  const markRow = ctx.mark
    ? [box({ justifyContent: "flex-end", fontFamily: "Mono", fontSize: L.footer, color: p.muted, alignItems: "center", gap: 8 }, box({ width: 8, height: 8, borderRadius: 2, backgroundColor: p.accent }), "benchcard")]
    : [];
  const body: CardChild[] = [prompt, gap(L.pad * 0.45), node, gap(L.pad * 0.5), result, ...(ctx.rawUrl ? [box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, marginTop: 6 }, `# raw results: ${ctx.rawUrl}`)] : [])];
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1, borderRadius: 18, border: `1px solid ${p.border}`, backgroundColor: windowBg, boxShadow: dark ? "0 30px 60px rgba(0,0,0,0.5)" : "0 30px 60px rgba(0,0,0,0.12)" },
      titlebar,
      box({ flexDirection: "column", flexGrow: 1, justifyContent: "space-between", padding: L.pad * 0.6 }, box({ flexDirection: "column" }, ...body), ...markRow),
    ),
    hiddenRows,
    background: { backgroundColor: p.bg, backgroundImage: `radial-gradient(circle at 50% 0%, ${withAlpha(p.accent, 0.14)} 0%, transparent 55%)` },
  };
};

/** A bold accent-colored card that stands out in a feed. Text color is chosen for contrast. */
const gradientStyle: StyleFn = (ctx) => {
  const { p, L } = ctx;
  const end = shade(p.accent, -0.35);
  const ink = p.ink;
  const inkA = (a: number) => withAlpha(ink, a);
  const onAccent = { ...ctx, p: { ...p, fg: ink, muted: inkA(0.72), border: inkA(0.22), accent: ink } };
  const { node, hiddenRows } = bars(onAccent, { subject: ink, baseline: inkA(0.55), other: inkA(0.35), track: inkA(0.12), text: ink, muted: inkA(0.72), border: inkA(0.3) });
  return {
    main: box(
      { flexDirection: "column" },
      header(onAccent),
      gap(L.pad * 0.5),
      headline(onAccent, Math.round(L.headline * 1.08), { emphasis: ink, rest: ink }),
      subline(onAccent),
      gap(L.pad * 0.7),
      node,
    ),
    footer: footer(onAccent, { text: inkA(0.75), border: inkA(0.22), mark: ink, dot: ink }),
    hiddenRows,
    background: {
      backgroundColor: p.accent,
      backgroundImage: `radial-gradient(circle at 0% 0%, rgba(255,255,255,0.28) 0%, transparent 45%), linear-gradient(135deg, ${p.accent} 0%, ${end} 100%)`,
    },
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
