import {
  bars,
  cardLabel,
  clip,
  footer,
  gap,
  header,
  inkOn,
  mix,
  moreNote,
  pickRows,
  shade,
  skin,
  subline,
  withAlpha,
  type CardContext,
  type Palette,
} from "./card-parts.js";
import type { StyleFn } from "./card-styles.js";
import { formatInterval, formatMeasurement, formatSpeed, formatSpread, formatTime } from "./format.js";
import type { Row } from "./report.js";
import { box, type CardChild, type CardNode } from "./render.js";

/*
 * More card styles. Each has its own palette (dark and light, picked by --theme; --accent replaces its accent),
 * its own type and its own background. Every style keeps the honest headline (chosen by the confidence interval)
 * and the method (tool, runs, machine) on the card.
 */

type Style = Record<string, string | number>;

const abs = (style: Style, ...children: CardChild[]) => box({ position: "absolute", ...style }, ...children);

/** An inline SVG drawn as an image. Text can't go inside (no fonts there), so labels are laid over it as boxes. */
function svgImg(svg: string, width: number, height: number, style: Style = {}): CardNode {
  return { type: "img", props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width, height, style: { flexShrink: 0, ...style } } } as unknown as CardNode;
}

/** "9.6–9.7×" without the "95% CI" prefix. */
const ciRange = (ctx: CardContext) => formatInterval(ctx.report.comparison).replace(/^.*CI /, "");

const isSubject = (ctx: CardContext, r: Row) => r.variant === ctx.report.subject;

/** Solid color for a row's mark: accent for the headline result, `base` for the baseline, muted for the rest. */
const markColor = (ctx: CardContext, r: Row, base = ctx.p.fg) => (isSubject(ctx, r) ? ctx.p.accent : r.isBaseline ? base : ctx.p.muted);

const square = (ctx: CardContext) => ctx.L.width === ctx.L.height;
const fluid = (ctx: CardContext) => ctx.L.height === undefined;

/** Name column with the BASELINE chip, shared by the row-based styles. */
function nameCell({ p, L }: CardContext, r: Row, width: number, color = p.fg): CardNode {
  return box(
    { width, flexShrink: 0, paddingRight: 16, alignItems: "center", gap: 10, fontFamily: "Mono", fontSize: L.font, color },
    box({ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: width - (r.isBaseline ? 110 : 16) }, r.variant.name),
    ...(r.isBaseline ? [box({ fontSize: L.font * 0.62, color: p.muted, letterSpacing: 1, border: `1px solid ${p.border}`, borderRadius: 6, padding: "2px 6px", flexShrink: 0 }, "BASELINE")] : []),
  );
}

const valueCell = ({ L }: CardContext, width: number, color: string, text: string) =>
  box({ width, flexShrink: 0, justifyContent: "flex-end", fontFamily: "Mono", fontSize: L.font, color }, text);

const caption = ({ p, L }: CardContext, text: string, color = p.muted) => box({ fontFamily: "Mono", fontSize: L.footer, color }, text);

const columns = ({ L }: CardContext) => ({ name: Math.round(L.width * 0.24), value: Math.round(L.width * 0.17) });

/** The headline in another face: "9.6×" in the accent, the rest in the text color (italic for the serif). */
function display(ctx: CardContext, size: number, font: "Grotesk" | "Serif", colors = { emphasis: ctx.p.accent, rest: ctx.p.fg }): CardNode {
  const h = ctx.report.headline;
  const serif = font === "Serif";
  const base = { fontFamily: font, fontSize: size, fontWeight: serif ? 400 : 700, letterSpacing: -size * (serif ? 0.02 : 0.045), lineHeight: 1, flexWrap: "wrap" };
  if (h.emphasis === undefined) return box({ ...base, color: colors.rest }, h.text);
  return box(
    { ...base, color: colors.rest, alignItems: "baseline" },
    box({ color: colors.emphasis }, h.emphasis),
    box({ marginLeft: size * 0.22, ...(serif ? { fontStyle: "italic" } : {}) }, h.text.slice(h.emphasis.length).trim()),
  );
}

/** Evenly spaced round ticks from 0 up to at least `max`. */
function niceTicks(max: number, count = 4): number[] {
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}

/** Tick labels laid over a plot whose x positions are percentages. */
function axis(ctx: CardContext, ticks: number[], x: (v: number) => number, label: (v: number) => string, emphasise?: number): CardNode {
  const { p, L } = ctx;
  const cols = columns(ctx);
  return box(
    { marginLeft: cols.name, marginRight: cols.value, position: "relative", height: L.footer * 1.8, marginTop: 6 },
    ...ticks.map((t) =>
      abs({ left: `${x(t)}%`, top: 0, width: 120, marginLeft: -60, justifyContent: "center", fontFamily: "Mono", fontSize: L.footer, color: t === emphasise ? p.fg : p.muted }, label(t)),
    ),
  );
}

const plot = (height: number, ...children: CardChild[]) => box({ position: "relative", flexGrow: 1, height }, ...children);

const gridline = (left: number, color: string) => abs({ left: `${left}%`, top: 0, bottom: 0, width: 1, backgroundColor: color });

/* ------------------------------------------------------------------------------------------------ charts */

/** A figure from a paper: serif headline, ink on off-white, and a forest plot of every speedup with its 95% interval. */
const intervalStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#14161c", fg: "#ecebe6", accent: "#8ab4ff" }, { bg: "#fbfaf6", fg: "#1b1b18", accent: "#1d4ed8" });
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const ends = shown.flatMap((r) => (r.comparison ? [r.comparison.low, r.comparison.high] : [1]));
  const lo = Math.min(1, ...ends) / 1.3;
  const hi = Math.max(1, ...ends) * 1.3;
  const x = (v: number) => ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * 100;
  const ticks = [-3, -2, -1, 0, 1, 2, 3, 4, 5].flatMap((k) => [1, 2, 5].map((m) => m * 10 ** k)).filter((t) => t >= lo && t <= hi);
  const shownTicks = ticks.length > 7 ? ticks.filter((t) => Math.log10(t) % 1 === 0) : ticks;
  const cols = columns(ctx);
  const h = Math.round(L.row * 1.15);
  const row = (r: Row) => {
    const c = r.comparison;
    const color = c && !c.clear ? p.muted : markColor(ctx, r);
    return box(
      { alignItems: "center" },
      nameCell(ctx, r, cols.name),
      plot(
        h,
        ...shownTicks.map((t) => gridline(x(t), t === 1 ? p.fg : p.border)),
        ...(c ? [abs({ left: `${x(c.low)}%`, width: `${Math.max(0.4, x(c.high) - x(c.low))}%`, top: h / 2 - 1, height: 2, backgroundColor: color })] : []),
        ...(c ? [abs({ left: `${x(c.low)}%`, top: h / 2 - 7, width: 2, height: 14, backgroundColor: color }), abs({ left: `${x(c.high)}%`, top: h / 2 - 7, width: 2, height: 14, marginLeft: -2, backgroundColor: color })] : []),
        abs({ left: `${x(c ? c.ratio : 1)}%`, top: h / 2 - 7, width: 14, height: 14, marginLeft: -7, backgroundColor: c ? color : p.bg, border: `2px solid ${c ? color : p.fg}`, transform: "rotate(45deg)" }),
      ),
      valueCell(ctx, cols.value, c && isSubject(ctx, r) && c.clear ? p.fg : p.muted, c ? cardLabel(c) : "1×"),
    );
  };
  return {
    main: box(
      { flexDirection: "column" },
      box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 1.5 }, `FIGURE 1  ·  ${clip(report.title, 60).toUpperCase()}`),
      gap(L.pad * 0.35),
      display(ctx, Math.round(L.headline * 0.95), "Serif"),
      subline(ctx),
      gap(L.pad * 0.5),
      box({ flexDirection: "column", gap: Math.round(L.rowGap * 0.5), borderTop: `1px solid ${p.fg}`, paddingTop: 10 }, ...shown.map(row)),
      axis(ctx, shownTicks, x, (t) => `${t}×`, 1),
      caption(ctx, `Speedup over ${clip(report.baseline.name, 30)}, 95% interval, log scale${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A notebook chart: dot and whisker on a light grid, orange marks, Space Grotesk headline. */
const dotsStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#0d1117", fg: "#e6edf3", accent: "#fb923c" }, { bg: "#ffffff", fg: "#1f2328", accent: "#ea580c" });
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const max = Math.max(...shown.map((r) => r.variant.mean + r.variant.stddev)) * 1.05;
  const ticks = niceTicks(max);
  const top = ticks.at(-1) ?? max;
  const x = (v: number) => (Math.max(0, v) / top) * 100;
  const cols = columns(ctx);
  const h = L.row;
  const row = (r: Row) => {
    const v = r.variant;
    const color = markColor(ctx, r);
    return box(
      { alignItems: "center" },
      nameCell(ctx, r, cols.name),
      plot(
        h,
        ...ticks.map((t) => gridline(x(t), p.border)),
        abs({ left: `${x(v.mean - v.stddev)}%`, width: `${x(v.mean + v.stddev) - x(v.mean - v.stddev)}%`, top: h / 2 - 1, height: 2, backgroundColor: color }),
        abs({ left: `${x(v.mean)}%`, top: h / 2 - 9, width: 18, height: 18, marginLeft: -9, borderRadius: 18, backgroundColor: color, border: `3px solid ${p.bg}` }),
      ),
      valueCell(ctx, cols.value, isSubject(ctx, r) ? p.fg : p.muted, formatMeasurement(v.mean, v.stddev)),
    );
  };
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.45),
      display(ctx, Math.round(L.headline * 0.85), "Grotesk"),
      subline(ctx),
      gap(L.pad * 0.55),
      box({ flexDirection: "column", gap: L.rowGap }, ...shown.map(row)),
      axis(ctx, ticks, x, (t) => (t === 0 ? "0" : formatTime(t))),
      caption(ctx, `Mean ± 1 standard deviation${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg, backgroundImage: `linear-gradient(${p.track} 1px, transparent 1px), linear-gradient(90deg, ${p.track} 1px, transparent 1px)`, backgroundSize: "32px 32px" },
    surface: p.bg,
  };
};

/** Data art at night: every raw measurement as a glowing dot, cyan for the result, pink for the baseline. */
const stripStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#070b1a", fg: "#e2e8f0", accent: "#22d3ee" }, { bg: "#eef7ff", fg: "#0c1a2b", accent: "#0891b2" });
  const { report, p, L } = ctx;
  const pink = ctx.dark ? "#f472b6" : "#db2777";
  const { shown, hidden } = pickRows(report, L.maxRows);
  const hasSamples = shown.every((r) => (r.variant.samples?.length ?? 0) >= 2);
  const values = shown.flatMap((r) => (hasSamples ? (r.variant.samples ?? []) : [r.variant.mean - r.variant.stddev, r.variant.mean + r.variant.stddev]));
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const pad = (hi - lo || hi * 0.02 || 1e-9) * 0.06;
  lo = Math.max(0, lo - pad);
  hi += pad;
  const x = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const cols = columns(ctx);
  const h = Math.round(L.row * 1.35);
  const row = (r: Row) => {
    const v = r.variant;
    const color = markColor(ctx, r, pink);
    const samples = v.samples ?? [];
    const step = Math.max(1, Math.ceil(samples.length / 90));
    const glow = ctx.dark ? `0 0 10px ${withAlpha(color, 0.9)}` : "none";
    const dots = hasSamples
      ? samples
          .filter((_, i) => i % step === 0)
          .map((s, i) => {
            const jitter = ((Math.imul(i + 1, 2654435761) >>> 0) % 1000) / 1000;
            return abs({ left: `${x(s)}%`, top: 4 + jitter * (h - 16), width: 9, height: 9, marginLeft: -4, borderRadius: 9, backgroundColor: color, opacity: 0.75, boxShadow: glow });
          })
      : [abs({ left: `${x(v.mean - v.stddev)}%`, width: `${x(v.mean + v.stddev) - x(v.mean - v.stddev)}%`, top: h / 2 - 7, height: 14, borderRadius: 7, backgroundColor: color, opacity: 0.35 })];
    return box(
      { alignItems: "center" },
      nameCell(ctx, r, cols.name),
      plot(h, abs({ left: 0, right: 0, top: h / 2, height: 1, backgroundColor: p.border }), ...dots, abs({ left: `${x(v.mean)}%`, top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: p.fg })),
      valueCell(ctx, cols.value, isSubject(ctx, r) ? p.fg : p.muted, formatTime(v.mean)),
    );
  };
  const ticks = niceTicks(hi - lo, 4)
    .map((t) => lo + t)
    .filter((t) => t <= hi);
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.45),
      display(ctx, Math.round(L.headline * 0.85), "Grotesk"),
      subline(ctx),
      gap(L.pad * 0.5),
      box({ flexDirection: "column", gap: Math.round(L.rowGap * 0.5) }, ...shown.map(row)),
      axis(ctx, ticks, x, formatTime),
      caption(ctx, `${hasSamples ? "Each dot is one measurement; the line is the mean" : "No raw samples exported: band shows ±1 sd"} · axis does not start at zero${hidden > 0 ? ` · +${hidden} more` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg, backgroundImage: `radial-gradient(ellipse at 70% 0%, ${withAlpha(p.accent, ctx.dark ? 0.16 : 0.12)} 0%, transparent 60%), radial-gradient(ellipse at 0% 100%, ${withAlpha(pink, 0.1)} 0%, transparent 55%)` },
    surface: p.bg,
  };
};

/** Candy squares: 100 are the slower result's time, the coral ones are the faster result's share. */
const waffleStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#1d1210", fg: "#fde8de", accent: "#fb7185" }, { bg: "#fff3ea", fg: "#2b1a12", accent: "#f43f5e" });
  const { report, p, L } = ctx;
  const a = report.subject;
  const b = report.baseline;
  const faster = a.mean <= b.mean ? a : b;
  const slower = faster === a ? b : a;
  const pct = (faster.mean / slower.mean) * 100;
  const filled = Math.min(100, Math.max(1, Math.round(pct)));
  const sq = square(ctx);
  const grid = sq ? 470 : 340;
  const g = Math.round(grid / 55);
  const cell = (grid - 9 * g) / 10;
  const on = report.comparison.clear ? p.accent : p.muted;
  const off = mix(on, p.bg, 0.8);
  const pctText = pct < 1 ? `${pct.toFixed(2)}%` : pct < 10 ? `${pct.toFixed(1)}%` : `${pct.toFixed(0)}%`;
  const waffle = box(
    { flexDirection: "column", gap: g, flexShrink: 0 },
    ...Array.from({ length: 10 }, (_, rIdx) => box({ gap: g }, ...Array.from({ length: 10 }, (_, cIdx) => box({ width: cell, height: cell, borderRadius: cell * 0.3, backgroundColor: rIdx * 10 + cIdx < filled ? on : off })))),
  );
  const swatch = (color: string) => box({ width: L.footer, height: L.footer, borderRadius: L.footer * 0.3, backgroundColor: color, flexShrink: 0 });
  const legend = (color: string, text: string) => box({ alignItems: "center", gap: 10, fontFamily: "Mono", fontSize: L.footer, color: p.muted }, swatch(color), clip(text, 48));
  const text = box(
    { flexDirection: "column", flexGrow: 1, flexBasis: 0, gap: 14 },
    display(ctx, Math.round(L.headline * 0.9), "Grotesk"),
    box({ fontFamily: "Grotesk", fontWeight: 500, fontSize: L.sub * 1.05, color: p.fg, lineHeight: 1.35 }, `${clip(faster.name, 30)} needs ${pctText} of the time ${clip(slower.name, 30)} takes.`),
    box({ fontSize: L.sub * 0.85, color: p.muted }, formatInterval(report.comparison)),
    gap(6),
    legend(on, `${faster.name} · ${formatTime(faster.mean)}`),
    legend(off, `${slower.name} · ${formatTime(slower.mean)} (all 100)`),
    caption(ctx, pct < 1 ? "1 square = 1%; less than one square is shown as one" : "1 square = 1% of the slower time"),
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.55),
      box({ flexDirection: sq ? "column" : "row", gap: L.pad * 0.7, alignItems: sq ? "flex-start" : "center", flexGrow: 1 }, sq ? text : waffle, sq ? waffle : text),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A running track: terracotta lanes, white lines, and how far each result gets while the fastest finishes. */
const raceStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#16110e", fg: "#f6efe6", accent: "#ffd166" }, { bg: "#f6efe6", fg: "#2a1d16", accent: "#ffd166" });
  const { report, p, L } = ctx;
  const trackColor = ctx.dark ? "#9c3f27" : "#c4553a";
  const line = "rgba(255,255,255,0.75)";
  const { shown, hidden } = pickRows(report, L.maxRows);
  const fastest = Math.min(...report.rows.map((r) => r.variant.mean));
  const laneH = Math.round(L.row * 1.25);
  const valueW = Math.round(L.width * 0.14);
  const lane = (r: Row, i: number) => {
    const progress = (fastest / r.variant.mean) * 94 + 3;
    const subj = isSubject(ctx, r);
    return box(
      { alignItems: "center", height: laneH, borderTop: i === 0 ? `2px solid ${line}` : "0", borderBottom: `2px solid ${line}`, paddingLeft: 14, paddingRight: 14, color: "#ffffff" },
      box({ width: 34, flexShrink: 0, fontFamily: "Grotesk", fontWeight: 700, fontSize: L.font * 1.1, opacity: 0.9 }, String(i + 1)),
      box({ width: Math.round(L.width * 0.18), flexShrink: 0, fontFamily: "Mono", fontSize: L.font * 0.92, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", paddingRight: 12 }, r.variant.name),
      plot(
        laneH,
        abs({ left: 0, width: `${progress}%`, top: laneH / 2 - 2, height: 4, borderRadius: 2, backgroundImage: `linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,${subj ? 0.85 : 0.45}) 100%)` }),
        abs({ left: `${progress}%`, top: laneH / 2 - 13, width: 26, height: 26, marginLeft: -13, borderRadius: 26, backgroundColor: subj ? p.accent : "#ffffff", border: `4px solid ${subj ? "#ffffff" : trackColor}` }),
      ),
      box({ width: valueW, flexShrink: 0, justifyContent: "flex-end", fontFamily: "Mono", fontSize: L.font * 0.9, opacity: subj ? 1 : 0.85 }, r.comparison ? cardLabel(r.comparison) : "baseline"),
    );
  };
  const checker = abs({
    right: valueW + 14,
    top: 0,
    bottom: 0,
    width: 12,
    backgroundImage: "linear-gradient(45deg, #fff 25%, transparent 25%, transparent 75%, #fff 75%), linear-gradient(45deg, #fff 25%, transparent 25%, transparent 75%, #fff 75%)",
    backgroundSize: "12px 12px",
    backgroundPosition: "0 0, 6px 6px",
    opacity: 0.9,
  });
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.4),
      display(ctx, Math.round(L.headline * 0.85), "Grotesk", { emphasis: trackColor, rest: p.fg }),
      subline(ctx),
      gap(L.pad * 0.5),
      box({ flexDirection: "column", position: "relative", backgroundColor: trackColor, borderRadius: 18, padding: "12px 0" }, ...shown.map(lane), checker),
      gap(10),
      caption(ctx, `Distance covered while the fastest result finishes${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg },
    surface: trackColor,
  };
};

/** Gold, silver and bronze on an indigo night with confetti. Block heights are ranks; the numbers are the data. */
const podiumStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#1e1b4b", fg: "#ffffff", accent: "#fbbf24" }, { bg: "#eef0ff", fg: "#1e1b4b", accent: "#f59e0b" });
  const { report, p, L } = ctx;
  const medals = [p.accent, ctx.dark ? "#cbd5e1" : "#94a3b8", ctx.dark ? "#d4915a" : "#c2773a"];
  const top = report.rows.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter((r): r is Row => r !== undefined);
  const k = square(ctx) ? 1.7 : fluid(ctx) ? 1.25 : 1;
  const heights = [Math.round(150 * k), Math.round(108 * k), Math.round(78 * k)];
  const colW = Math.round(L.width * (square(ctx) ? 0.26 : 0.22));
  const column = (r: Row) => {
    const rank = report.rows.indexOf(r);
    const medal = medals[rank] ?? p.muted;
    return box(
      { flexDirection: "column", alignItems: "center", width: colW, gap: 6 },
      box({ fontFamily: "Mono", fontSize: L.font, color: p.fg, maxWidth: colW, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, r.variant.name),
      box({ fontFamily: "Grotesk", fontSize: Math.round(L.headline * 0.5), fontWeight: 700, letterSpacing: -1, color: p.fg }, formatTime(r.variant.mean)),
      box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted }, r.comparison ? cardLabel(r.comparison) : "baseline"),
      box(
        {
          width: colW,
          height: heights[rank] ?? 60,
          marginTop: 8,
          borderRadius: "16px 16px 0 0",
          justifyContent: "center",
          paddingTop: 12,
          backgroundColor: medal,
          backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0) 60%)",
          color: inkOn(medal),
          fontFamily: "Grotesk",
          fontSize: Math.round(L.headline * 0.95),
          fontWeight: 700,
        },
        String(rank + 1),
      ),
    );
  };
  const confettiColors = ["#f472b6", "#22d3ee", "#a3e635", "#fbbf24", "#c084fc", "#fb7185"];
  const confetti = Array.from({ length: 16 }, (_, i) => {
    const s = (Math.imul(i + 7, 2654435761) >>> 0) / 4294967296;
    const t = (Math.imul(i + 3, 1597334677) >>> 0) / 4294967296;
    return abs({ left: `${i % 2 === 0 ? 2 + s * 22 : 76 + s * 22}%`, top: `${30 + t * 45}%`, width: 10, height: 18, borderRadius: 3, backgroundColor: confettiColors[i % confettiColors.length] as string, transform: `rotate(${Math.round(s * 180)}deg)`, opacity: 0.85 });
  });
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1, position: "relative" },
      ...confetti,
      header(ctx),
      gap(L.pad * 0.4),
      box({ alignItems: "baseline", gap: 18, flexWrap: "wrap" }, display(ctx, Math.round(L.headline * 0.62), "Grotesk"), box({ fontSize: L.sub, color: p.muted }, formatInterval(report.comparison))),
      box({ flexGrow: 1, minHeight: fluid(ctx) ? 60 : 0 }),
      box({ justifyContent: "center", alignItems: "flex-end", gap: 10, borderBottom: `3px solid ${withAlpha(p.fg, 0.4)}` }, ...order.map(column)),
      ...(report.rows.length > 3 ? [gap(10), moreNote(ctx, report.rows.length - 3, p.muted, "use --style bars to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: Math.max(0, report.rows.length - 3),
    background: ctx.dark ? { backgroundColor: p.bg, backgroundImage: "linear-gradient(165deg, #3730a3 0%, #1e1b4b 70%)" } : { backgroundColor: p.bg, backgroundImage: "linear-gradient(165deg, #e0e7ff 0%, #fdf2f8 100%)" },
    surface: p.bg,
  };
};

/** A bento grid: rounded tiles on soft grey, the speedup on a solid blue tile. */
const scoreboardStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#000000", fg: "#f5f5f7", accent: "#2997ff" }, { bg: "#f2f2f5", fg: "#1d1d1f", accent: "#0071e3" });
  const { report, p, L } = ctx;
  const c = report.comparison;
  const speed = formatSpeed(c.ratio);
  const sq = square(ctx);
  const tileBg = ctx.dark ? "#1c1c1e" : "#ffffff";
  const big = Math.round(L.headline * (sq ? 0.95 : 0.72));
  const tileW = sq ? (L.width - 2 * L.pad - 16) / 2 - L.pad * 0.9 : (L.width - 2 * L.pad - 48) / 4 - L.pad * 0.9;
  const fit = (text: string, max = big) => Math.min(max, Math.floor(tileW / (text.length * 0.58)));
  const tile = (label: string, value: string, sub: string, hero = false) => {
    const size = fit(value, hero ? Math.round(big * 1.25) : big);
    return box(
      {
        flexDirection: "column",
        flexGrow: 1,
        flexBasis: sq ? "40%" : 0,
        justifyContent: "space-between",
        gap: 14,
        padding: L.pad * 0.45,
        borderRadius: 28,
        backgroundColor: hero ? p.accent : tileBg,
        backgroundImage: hero ? "linear-gradient(160deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 55%)" : "none",
        color: hero ? p.ink : p.fg,
        boxShadow: ctx.dark ? "none" : "0 1px 2px rgba(0,0,0,0.05), 0 10px 24px rgba(0,0,0,0.05)",
        minWidth: 0,
      },
      box({ fontSize: L.footer, fontWeight: 600, opacity: 0.7, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, label),
      box({ fontFamily: "Grotesk", fontSize: size, fontWeight: 700, letterSpacing: -size * 0.04, lineHeight: 1, whiteSpace: "nowrap" }, value),
      box({ fontSize: L.footer, opacity: 0.65, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, sub),
    );
  };
  const result = (v: typeof report.subject, role: string) => tile(`${role} · ${clip(v.name, 22)}`, formatTime(v.mean), `± ${formatSpread(v.mean, v.stddev)} · ${v.runs.toLocaleString("en-US")} runs`);
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.35),
      box({ fontFamily: "Grotesk", fontSize: L.sub * 1.25, color: p.fg, fontWeight: 700, letterSpacing: -0.5 }, clip(report.headline.sentence, 70)),
      gap(L.pad * 0.45),
      box(
        { flexWrap: "wrap", gap: 16, flexGrow: 1 },
        tile("Speedup", c.clear ? speed.amount : "~1×", c.clear ? `${speed.word} than baseline` : "interval includes 1×", true),
        tile(c.method === "summary" ? "Approx. 95% CI" : "95% CI", ciRange(ctx), c.method === "bootstrap" ? "bootstrap from raw samples" : "from mean, sd and runs"),
        result(report.subject, "Fastest"),
        result(report.baseline, "Baseline"),
      ),
      ...(report.rows.length > 2 ? [gap(10), moreNote(ctx, report.rows.length - 2, p.muted, "use --style table to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A doc page: warm white, hairlines, and the ratio to the baseline as violet pills. */
const tableStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#191919", fg: "#ebebe8", accent: "#a78bfa" }, { bg: "#ffffff", fg: "#37352f", accent: "#7c3aed" });
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const w = { rank: Math.round(L.font * 2.4), mean: Math.round(L.width * 0.15), spread: Math.round(L.width * 0.1), vs: Math.round(L.width * 0.2) };
  const cell = (width: number | undefined, child: CardChild, style: Style = {}) =>
    box({ ...(width === undefined ? { flexGrow: 1, flexBasis: 0, minWidth: 0 } : { width, flexShrink: 0, justifyContent: "flex-end" }), overflow: "hidden", whiteSpace: "nowrap", ...style }, child);
  const head = box(
    { fontSize: L.footer, color: p.muted, fontWeight: 600, paddingBottom: 10, borderBottom: `1px solid ${p.border}` },
    cell(w.rank, "#", { justifyContent: "flex-start" }),
    cell(undefined, "Result"),
    cell(w.mean, "Mean"),
    cell(w.spread, "± sd"),
    cell(w.vs, `vs ${clip(report.baseline.name, 14)}`),
  );
  const pill = (r: Row) => {
    const good = r.comparison !== undefined && r.comparison.clear && r.comparison.ratio > 1;
    return box(
      { padding: "4px 12px", borderRadius: 999, fontSize: L.footer, fontWeight: 600, backgroundColor: good ? withAlpha(p.accent, ctx.dark ? 0.22 : 0.12) : p.track, color: good ? (ctx.dark ? p.accent : mix(p.accent, "#000000", 0.25)) : p.muted },
      r.comparison ? cardLabel(r.comparison) : "baseline",
    );
  };
  const line = (r: Row) =>
    box(
      { alignItems: "center", height: Math.round(L.row * 1.3), borderBottom: `1px solid ${p.border}`, fontSize: L.font, color: p.fg },
      cell(w.rank, String(report.rows.indexOf(r) + 1), { justifyContent: "flex-start", color: p.muted }),
      cell(undefined, r.variant.name, { fontWeight: isSubject(ctx, r) ? 600 : 400, textOverflow: "ellipsis" }),
      cell(w.mean, formatTime(r.variant.mean), { fontFamily: "Mono" }),
      cell(w.spread, formatSpread(r.variant.mean, r.variant.stddev), { fontFamily: "Mono", color: p.muted }),
      cell(w.vs, pill(r)),
    );
  return {
    main: box(
      { flexDirection: "column" },
      box({ fontSize: L.footer, color: p.muted }, `Benchmarks / ${clip(report.title, 60)}`),
      gap(L.pad * 0.35),
      box({ fontSize: Math.round(L.headline * 0.72), fontWeight: 700, letterSpacing: -1.5, color: p.fg }, report.headline.text),
      box({ fontSize: L.sub, color: p.muted, marginTop: 8 }, clip(`${report.subject.name} vs ${report.baseline.name}  ·  ${formatInterval(report.comparison)}`, 90)),
      gap(L.pad * 0.5),
      head,
      ...shown.map(line),
      ...(hidden > 0 ? [gap(8), moreNote(ctx, hidden, p.muted)] : []),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A violet heat map: how many times faster each result (row) is than every other (column). */
const matrixStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#12071f", fg: "#f3e8ff", accent: "#a855f7" }, { bg: "#faf5ff", fg: "#2e1065", accent: "#7c3aed" });
  const { report, p, L } = ctx;
  const limit = Math.min(L.maxRows, 6);
  const { shown, hidden } = pickRows(report, limit + (report.rows.length > limit ? 1 : 0));
  const n = shown.length;
  const cellH = square(ctx) ? 92 : fluid(ctx) ? 70 : Math.round(Math.min(64, 250 / n));
  const labelW = Math.round(L.width * 0.2);
  const ratios = shown.flatMap((a) => shown.map((b) => b.variant.mean / a.variant.mean)).filter((r) => r > 1);
  const maxLog = Math.log(Math.max(1.0001, ...ratios));
  const fmt = (r: number) => `${r.toFixed(r >= 9.95 ? 0 : r >= 1.095 ? 1 : 2)}×`;
  const name = (r: Row, style: Style) => box({ fontFamily: "Mono", fontSize: L.footer, color: p.fg, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", ...style }, r.variant.name);
  const empty = mix(p.fg, p.bg, 0.93);
  const headRow = box({ marginLeft: labelW, gap: 5 }, ...shown.map((r) => box({ flexGrow: 1, flexBasis: 0, minWidth: 0, justifyContent: "center", paddingBottom: 6 }, name(r, { color: p.muted }))));
  const rows = shown.map((a) =>
    box(
      { alignItems: "center", gap: 5 },
      box({ width: labelW, flexShrink: 0, paddingRight: 14 }, name(a, {})),
      ...shown.map((b) => {
        const base = { flexGrow: 1, flexBasis: 0, height: cellH, borderRadius: 10, justifyContent: "center", alignItems: "center", fontFamily: "Mono", fontSize: L.font };
        if (a === b) return box({ ...base, backgroundColor: empty, color: p.muted }, "·");
        const r = b.variant.mean / a.variant.mean;
        const fill = r > 1 ? mix(p.bg, p.accent, 0.25 + 0.75 * (Math.log(r) / maxLog)) : empty;
        return box({ ...base, backgroundColor: fill, color: r > 1 ? inkOn(fill) : p.muted }, fmt(r));
      }),
    ),
  );
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.4),
      box({ alignItems: "baseline", gap: 18, flexWrap: "wrap" }, display(ctx, Math.round(L.headline * 0.62), "Grotesk"), box({ fontSize: L.sub, color: p.muted }, formatInterval(report.comparison))),
      gap(L.pad * 0.45),
      headRow,
      box({ flexDirection: "column", gap: 5 }, ...rows),
      gap(10),
      caption(ctx, `Each cell: how many times faster the row is than the column (ratio of means)${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A car dashboard dial on carbon: log scale from 1×, the 95% interval as a band, the speedup as the needle. */
const gaugeStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#0f0f11", fg: "#f4f4f5", accent: "#ff6b00" }, { bg: "#f6f2ec", fg: "#1c1917", accent: "#ea580c" });
  const { report, p, L } = ctx;
  const c = report.comparison;
  const faster = c.ratio >= 1;
  const mag = faster ? c.ratio : 1 / c.ratio;
  const [ciLo, ciHi] = faster ? [c.low, c.high] : [1 / c.high, 1 / c.low];
  const scaleMax = [2, 5, 10, 20, 50, 100, 200, 500, 1000, 1e4, 1e5, 1e6].find((s) => s >= Math.max(mag, ciHi) * 1.15) ?? 1e7;
  const W = square(ctx) ? 760 : 540;
  const sw = Math.round(W * 0.06);
  const r = W / 2 - sw - 34;
  const H = Math.round(r + sw + 50);
  const cx = W / 2;
  const cy = H - 14;
  const t = (v: number) => Math.min(1, Math.max(0, Math.log(Math.max(1, v)) / Math.log(scaleMax)));
  const pt = (tt: number, rad = r) => [cx + rad * Math.cos(Math.PI * (1 - tt)), cy - rad * Math.sin(Math.PI * (1 - tt))] as const;
  const f = (n: number) => n.toFixed(2);
  const arc = (t0: number, t1: number, color: string, width: number, opacity = 1, cap = "round") => {
    const [x0, y0] = pt(t0);
    const [x1, y1] = pt(Math.max(t1, t0 + 0.0001));
    return `<path d="M ${f(x0)} ${f(y0)} A ${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y1)}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="${cap}"/>`;
  };
  const minor = Array.from({ length: 41 }, (_, i) => i)
    .map((i) => {
      const major = i % 5 === 0;
      const [a1, b1] = pt(i / 40, r + sw / 2 + 6);
      const [a2, b2] = pt(i / 40, r + sw / 2 + (major ? 18 : 11));
      return `<line x1="${f(a1)}" y1="${f(b1)}" x2="${f(a2)}" y2="${f(b2)}" stroke="${p.muted}" stroke-width="${major ? 2.5 : 1.2}" stroke-linecap="round"/>`;
    })
    .join("");
  const ticks = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 1e4, 1e5, 1e6].filter((v) => v <= scaleMax);
  const labelTicks = ticks.length > 6 ? ticks.filter((v) => Math.log10(v) % 1 === 0) : ticks;
  const needleColor = c.clear ? p.accent : p.muted;
  const [nx, ny] = pt(t(mag), r - sw * 0.1);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    arc(0, 1, p.fg, sw, 0.08, "butt") +
    arc(t(ciLo), t(ciHi), needleColor, sw, 0.35, "butt") +
    arc(0, t(mag), needleColor, Math.round(sw * 0.4)) +
    minor +
    `<line x1="${cx}" y1="${cy}" x2="${f(nx)}" y2="${f(ny)}" stroke="${needleColor}" stroke-width="6" stroke-linecap="round"/>` +
    `<circle cx="${cx}" cy="${cy}" r="16" fill="${p.fg}"/><circle cx="${cx}" cy="${cy}" r="6" fill="${needleColor}"/></svg>`;
  const labels = labelTicks.map((v) => {
    const [lx, ly] = pt(t(v), r + sw / 2 + 40);
    return abs({ left: lx - 50, top: ly - L.footer * 0.7, width: 100, justifyContent: "center", fontFamily: "Grotesk", fontWeight: 500, fontSize: L.footer * 1.05, color: p.muted }, `${v >= 1000 ? `${v / 1000}k` : v}×`);
  });
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      box(
        { flexGrow: 1, flexDirection: "column", alignItems: "center", justifyContent: "center" },
        box({ position: "relative", width: W, height: H, marginTop: 24 }, svgImg(svg, W, H), ...labels),
        gap(16),
        display(ctx, Math.round(L.headline * 0.85), "Grotesk"),
        box({ fontSize: L.sub, color: p.muted, marginTop: 10 }, clip(`${report.subject.name} vs ${report.baseline.name}  ·  ${formatInterval(c)}  ·  log scale`, 90)),
      ),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: { backgroundColor: p.bg, backgroundImage: `repeating-linear-gradient(45deg, ${withAlpha(p.fg, 0.025)} 0px, ${withAlpha(p.fg, 0.025)} 6px, transparent 6px, transparent 12px)` },
    surface: p.bg,
  };
};

/* ------------------------------------------------------------------------------------------------ looks */

/** A till receipt on a blue desk, with a red MEASURED stamp. */
const receiptStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const desk = ctx.dark ? "#1b2533" : "#cfe0f2";
  const paper = "#fffdf8";
  const ink = "#1d1d1b";
  const faint = "#77756f";
  const red = ctx.accentSet ? ctx.p.accent : "#dc2626";
  const sq = square(ctx);
  const width = sq ? 640 : fluid(ctx) ? 640 : 560;
  const fs = sq ? 21 : 17;
  const { shown, hidden } = pickRows(report, Math.min(L.maxRows, sq ? 9 : 5));
  const rule = box({ height: 0, borderTop: `2px dashed ${withAlpha(ink, 0.35)}`, marginTop: 10, marginBottom: 10 });
  const line = (left: string, right: string, style: Style = {}) =>
    box({ justifyContent: "space-between", gap: 16, ...style }, box({ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", flexShrink: 1 }, left), box({ flexShrink: 0 }, right));
  const c = report.comparison;
  const speed = formatSpeed(c.ratio);
  const seed = [...`${report.title}${report.headline.sentence}`].reduce((s, ch) => (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0, 7);
  const stamp = abs(
    { right: -fs * 0.6, top: fs * 0.6, padding: `${fs * 0.3}px ${fs * 0.8}px`, border: `4px solid ${red}`, borderRadius: 8, color: red, fontFamily: "Grotesk", fontWeight: 700, fontSize: fs * 1.45, letterSpacing: 3, transform: "rotate(-12deg)", opacity: 0.85 },
    c.clear ? "MEASURED" : "NO CLEAR DIFF",
  );
  const receipt = box(
    { flexDirection: "column", position: "relative", width, padding: `${fs * 1.6}px ${fs * 1.6}px ${fs * 1.3}px`, backgroundColor: paper, color: ink, fontFamily: "Mono", fontSize: fs, lineHeight: 1.45, boxShadow: "0 24px 50px rgba(20,40,70,0.28)", transform: "rotate(-1deg)" },
    box({ justifyContent: "center", fontWeight: 500, letterSpacing: 3 }, ctx.mark ? "*** BENCHCARD ***" : "*** BENCHMARK ***"),
    box({ justifyContent: "center", color: faint }, clip(report.title, 40)),
    rule,
    ...shown.map((r) => line(`${isSubject(ctx, r) ? "* " : "  "}${r.variant.name}`, formatTime(r.variant.mean), { color: isSubject(ctx, r) ? ink : faint })),
    ...(hidden > 0 ? [line(`  +${hidden} more`, "", { color: faint })] : []),
    rule,
    line(c.clear ? `SPEEDUP (${speed.word.toUpperCase()})` : "SPEEDUP", c.clear ? speed.amount : "NO CLEAR DIFF", { fontSize: fs * 1.35, fontWeight: 500 }),
    line(c.method === "summary" ? "APPROX. 95% CI" : "95% CI", ciRange(ctx)),
    line("BASELINE", clip(report.baseline.name, 22), { color: faint }),
    rule,
    box({ color: faint, fontSize: fs * 0.82 }, `${report.tool} · ${report.runs}`),
    box({ color: faint, fontSize: fs * 0.82 }, report.machine),
    ...(ctx.rawUrl ? [box({ color: faint, fontSize: fs * 0.82 }, `raw: ${ctx.rawUrl}`)] : []),
    box({ justifyContent: "center", marginTop: 14 }, barcode(seed, width - fs * 5, fs * 2.4, ink)),
    stamp,
  );
  return {
    main: box({ flexGrow: 1, justifyContent: "center", alignItems: "center", paddingTop: fluid(ctx) ? 20 : 0, paddingBottom: fluid(ctx) ? 20 : 0 }, receipt),
    hiddenRows: hidden,
    background: { backgroundColor: desk, backgroundImage: `radial-gradient(${withAlpha("#ffffff", ctx.dark ? 0.05 : 0.35)} 1px, transparent 1px)`, backgroundSize: "14px 14px" },
    surface: paper,
  };
};

function barcode(seed: number, width: number, height: number, color: string): CardNode {
  let s = seed;
  let x = 0;
  const rects: string[] = [];
  while (x < width) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const bw = 1 + ((s >>> 16) % 4);
    if (x + bw > width) break;
    rects.push(`<rect x="${x}" y="0" width="${bw}" height="${height}"/>`);
    x += bw + 1 + ((s >>> 8) % 3);
  }
  return svgImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="${color}">${rects.join("")}</svg>`, width, height);
}

/** An engineering drawing: grid paper, outlined bars, a dimension line for the gap, a title block for the method. */
const blueprintStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const paper = ctx.dark ? "#0f3d78" : "#f3f7fc";
  const ink = ctx.dark ? "#e9f2ff" : "#0f3d78";
  const muted = mix(ink, paper, 0.3);
  const minor = withAlpha(ink, 0.07);
  const major = withAlpha(ink, 0.15);
  const p: Palette = { ...ctx.p, bg: paper, fg: ink, muted, border: mix(ink, paper, 0.6), track: paper, accent: ink, ink: paper };
  const bp = { ...ctx, p };
  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const pct = (r: Row) => Math.max(0.6, (r.variant.mean / slowest) * 100);
  const cols = columns(bp);
  const h = Math.round(L.row * 0.62);
  const row = (r: Row) =>
    box(
      { alignItems: "center", height: L.row },
      nameCell(bp, r, cols.name),
      plot(h, abs({ left: 0, top: 0, bottom: 0, width: `${pct(r)}%`, border: `2px solid ${ink}`, backgroundColor: isSubject(bp, r) ? withAlpha(ink, 0.28) : "transparent" })),
      valueCell(bp, cols.value, isSubject(bp, r) ? ink : muted, formatMeasurement(r.variant.mean, r.variant.stddev)),
    );
  const subj = shown.find((r) => isSubject(bp, r));
  const base = shown.find((r) => r.isBaseline);
  const dimension =
    subj && base
      ? (() => {
          const [a, b] = [pct(subj), pct(base)].sort((m, n) => m - n) as [number, number];
          const tick = (left: number) => abs({ left: `${left}%`, top: 4, width: 2, height: 16, marginLeft: -1, backgroundColor: ink });
          return box(
            { marginLeft: cols.name, marginRight: cols.value, height: 46, position: "relative" },
            abs({ left: `${a}%`, width: `${b - a}%`, top: 11, height: 2, backgroundColor: ink }),
            tick(a),
            tick(b),
            abs({ left: `${a}%`, width: `${b - a}%`, top: 22, justifyContent: "center", fontFamily: "Mono", fontSize: L.footer, color: ink, minWidth: 220 }, `gap ${formatTime(Math.abs(report.baseline.mean - report.subject.mean))}`),
          );
        })()
      : gap(12);
  const cellBox = (label: string, value: string, grow: number) =>
    box(
      { flexDirection: "column", flexGrow: grow, flexBasis: 0, minWidth: 0, padding: "8px 12px", borderLeft: `1px solid ${mix(ink, paper, 0.4)}`, gap: 2 },
      box({ fontFamily: "Mono", fontSize: L.footer * 0.72, color: muted, letterSpacing: 1.5 }, label),
      box({ fontFamily: "Mono", fontSize: L.footer, color: ink, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, value),
    );
  const titleBlock = box(
    { border: `1px solid ${mix(ink, paper, 0.4)}`, borderLeftWidth: 0 },
    cellBox("TOOL", report.tool, 1),
    cellBox("RUNS", report.runs, 1),
    cellBox("MACHINE", report.machine, 3.2),
    ...(ctx.mark ? [cellBox("DWG", "benchcard", 0.9)] : []),
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1, justifyContent: "space-between", border: `1px solid ${mix(ink, paper, 0.4)}`, padding: L.pad * 0.45, gap: 10 },
      box(
        { flexDirection: "column" },
        box({ fontFamily: "Mono", fontSize: L.footer, color: muted, letterSpacing: 2 }, `FIG. 1 — ${clip(report.title, 60).toUpperCase()}`),
        gap(L.pad * 0.3),
        display(bp, Math.round(L.headline * 0.8), "Grotesk", { emphasis: ink, rest: ink }),
        subline(bp),
        gap(L.pad * 0.35),
        ...shown.map(row),
        dimension,
        ...(hidden > 0 ? [moreNote(bp, hidden, muted)] : []),
        ...(ctx.rawUrl ? [caption(bp, `raw results: ${ctx.rawUrl}`)] : []),
      ),
      titleBlock,
    ),
    hiddenRows: hidden,
    background: {
      backgroundColor: paper,
      backgroundImage: `linear-gradient(${major} 1px, transparent 1px), linear-gradient(90deg, ${major} 1px, transparent 1px), linear-gradient(${minor} 1px, transparent 1px), linear-gradient(90deg, ${minor} 1px, transparent 1px)`,
      backgroundSize: "120px 120px, 120px 120px, 24px 24px, 24px 24px",
    },
    surface: paper,
  };
};

/** Neo-brutalism: hot pink stock, thick black outlines, hard offset shadows, a yellow headline block. */
const brutalStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const paper = ctx.dark ? "#1a1a1a" : "#ff90e8";
  const ink = ctx.dark ? "#ffffff" : "#000000";
  const yellow = ctx.accentSet ? ctx.p.accent : "#ffc900";
  const mint = "#23c5a0";
  const rule = "3px solid #000000";
  const block = (bg: string, n = 6): Style => ({ border: rule, backgroundColor: bg, boxShadow: `${n}px ${n}px 0 ${ctx.dark ? "#ffffff" : "#000000"}` });
  const p: Palette = { ...ctx.p, bg: "#ffffff", fg: "#000000", muted: "#333333", border: "#000000", track: "#ffffff" };
  const bc = { ...ctx, p };
  const { shown, hidden } = pickRows(report, Math.max(2, L.maxRows - (L.height === 630 ? 1 : 0)));
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const extra = fluid(ctx) ? 0 : Math.max(0, 4 - shown.length) + (square(ctx) ? 2.5 : 0);
  const big = Math.round(L.headline * (0.9 + 0.1 * extra));
  const row = (r: Row, i: number) =>
    box(
      { alignItems: "center", height: Math.round(L.row * (1.15 + 0.2 * extra)), borderTop: i === 0 ? "0" : rule, paddingLeft: 14, paddingRight: 14, fontFamily: "Grotesk", fontWeight: 700, fontSize: L.font, color: "#000000", gap: 14 },
      box({ width: Math.round(L.width * 0.22), flexShrink: 0, overflow: "hidden", whiteSpace: "nowrap" }, `${r.variant.name.toUpperCase()}${r.isBaseline ? " (BASE)" : ""}`),
      box({ flexGrow: 1, height: Math.round(L.row * 0.55), border: rule, backgroundColor: "#ffffff" }, box({ width: `${Math.max(0.6, (r.variant.mean / slowest) * 100)}%`, height: "100%", backgroundColor: isSubject(bc, r) ? mint : "#000000" })),
      box({ width: Math.round(L.width * 0.13), flexShrink: 0, justifyContent: "flex-end", fontFamily: "Mono", fontWeight: 500 }, formatTime(r.variant.mean)),
    );
  return {
    main: box(
      { flexDirection: "column", gap: L.pad * 0.3 },
      box(
        { justifyContent: "space-between", alignItems: "center", gap: 16 },
        box({ ...block("#ffffff", 4), padding: "6px 14px", fontFamily: "Grotesk", fontWeight: 700, fontSize: L.footer + 2, color: "#000000", letterSpacing: 1 }, "BENCHMARK"),
        box({ fontFamily: "Grotesk", fontWeight: 700, fontSize: L.footer + 4, color: ink, overflow: "hidden", whiteSpace: "nowrap" }, clip(report.title.toUpperCase(), 50)),
      ),
      box(
        { ...block(yellow, 8), flexDirection: "column", position: "relative", padding: "16px 20px 14px", color: inkOn(yellow) },
        ...(report.comparison.clear
          ? [
              abs(
                { right: 28, top: -26, width: Math.round(L.headline * 1.5), height: Math.round(L.headline * 1.5), borderRadius: 999, ...block(mint, 4), justifyContent: "center", alignItems: "center", transform: "rotate(12deg)", fontFamily: "Grotesk", fontWeight: 700, fontSize: Math.round(L.headline * 0.36), color: "#000000" },
                formatSpeed(report.comparison.ratio).amount,
              ),
            ]
          : []),
        box({ fontFamily: "Grotesk", fontSize: big, fontWeight: 700, letterSpacing: -big * 0.04, lineHeight: 0.95 }, report.headline.text.toUpperCase()),
        box({ fontFamily: "Mono", fontSize: L.footer, marginTop: 10, letterSpacing: 1 }, clip(`${report.subject.name} VS ${report.baseline.name} · ${formatInterval(report.comparison)}`.toUpperCase(), 90)),
      ),
      box(
        { ...block("#ffffff", 8), flexDirection: "column" },
        ...shown.map(row),
        ...(hidden > 0 ? [box({ borderTop: rule, padding: "6px 14px", fontFamily: "Grotesk", fontWeight: 700, fontSize: L.footer, color: "#000000" }, `+${hidden} MORE NOT SHOWN`)] : []),
      ),
    ),
    footer: box({ ...block("#ffffff", 4), padding: "8px 14px", flexDirection: "column" }, footer(bc, { text: "#000000", border: "transparent", mark: "#000000", dot: mint })),
    hiddenRows: hidden,
    background: { backgroundColor: paper },
    surface: "#ffffff",
  };
};

/** An amber phosphor screen: scanlines, glow and block-segment bars. Always dark; --accent sets the phosphor. */
const crtStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const screen = "#120a00";
  const phos = ctx.accentSet ? ctx.p.accent : "#ffb000";
  const dim = mix(phos, screen, 0.38);
  const glow = (a = 0.7) => `0 0 14px ${withAlpha(phos, a)}`;
  const p: Palette = { ...ctx.p, bg: screen, fg: phos, muted: dim, border: mix(phos, screen, 0.75), track: mix(phos, screen, 0.92), accent: phos, ink: screen };
  const cc = { ...ctx, p };
  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const cols = columns(cc);
  const segs = 20;
  const segW = Math.floor((L.width - 2 * L.pad - cols.name - cols.value - 8 - (segs - 1) * 4) / segs);
  const row = (r: Row) => {
    const on = Math.max(1, Math.round((r.variant.mean / slowest) * segs));
    const subj = isSubject(cc, r);
    return box(
      { alignItems: "center", height: L.row, fontFamily: "Mono", fontSize: L.font, color: subj ? phos : dim, textShadow: subj ? glow() : "none" },
      box({ width: cols.name, flexShrink: 0, overflow: "hidden", whiteSpace: "nowrap", paddingRight: 16 }, `${subj ? "> " : "  "}${r.variant.name}`),
      box({ flexGrow: 1, gap: 4 }, ...Array.from({ length: segs }, (_, i) => box({ width: segW, height: Math.round(L.row * 0.5), backgroundColor: i < on ? (subj ? phos : dim) : p.track, boxShadow: i < on && subj ? glow(0.5) : "none" }))),
      box({ width: cols.value, flexShrink: 0, justifyContent: "flex-end" }, formatTime(r.variant.mean)),
    );
  };
  const big = Math.round(L.headline * 0.7);
  return {
    main: box(
      { flexDirection: "column", fontFamily: "Mono", color: phos, textShadow: glow() },
      box({ fontSize: L.footer, color: dim, letterSpacing: 2 }, `${ctx.mark ? "BENCHCARD" : "BENCHMARK"} READY.  RUN "${clip(report.title, 50).toUpperCase()}"`),
      gap(L.pad * 0.4),
      ...shown.map(row),
      ...(hidden > 0 ? [box({ fontSize: L.footer, color: dim }, `  +${hidden} MORE NOT SHOWN`)] : []),
      gap(L.pad * 0.4),
      box({ alignItems: "baseline", gap: 18, flexWrap: "wrap" }, box({ fontSize: big, fontWeight: 500, letterSpacing: -1 }, `>> ${report.headline.text.toUpperCase()}`), box({ width: Math.round(big * 0.5), height: Math.round(big * 0.8), backgroundColor: phos, boxShadow: glow() })),
      box({ fontSize: L.sub * 0.9, color: dim, marginTop: 8 }, clip(`${report.subject.name} vs ${report.baseline.name} · ${formatInterval(report.comparison)}`, 90)),
    ),
    footer: footer(cc, { text: dim, border: p.border, mark: phos, dot: phos }),
    hiddenRows: hidden,
    background: {
      backgroundColor: screen,
      backgroundImage: `repeating-linear-gradient(0deg, rgba(0,0,0,0.35) 0px, rgba(0,0,0,0.35) 1px, transparent 1px, transparent 4px), radial-gradient(ellipse at 50% 45%, ${withAlpha(phos, 0.14)} 0%, transparent 70%)`,
    },
    surface: screen,
  };
};

/** Two bold halves: the baseline on cream, the result on tomato red, the speedup in a black chip on the seam. */
const splitStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#101010", fg: "#f5f0e8", accent: "#ff5a36" }, { bg: "#f7f2ea", fg: "#141414", accent: "#ff5a36" });
  const { report, p, L } = ctx;
  const c = report.comparison;
  const left = ctx.dark ? "#222222" : "#e9dfd0";
  const big = Math.round(L.headline * (square(ctx) ? 0.75 : 1));
  const chip = Math.round(L.headline * 1.45);
  const half = (v: typeof report.subject, after: boolean) =>
    box(
      {
        flexDirection: "column",
        flexGrow: 1,
        flexBasis: 0,
        minWidth: 0,
        padding: L.pad * 0.6,
        ...(after ? { paddingLeft: L.pad * 0.6 + chip / 2 } : { paddingRight: L.pad * 0.6 + chip / 2 }),
        gap: 10,
        backgroundColor: after ? p.accent : left,
        color: after ? p.ink : p.fg,
      },
      box({ fontFamily: "Mono", fontSize: L.footer, letterSpacing: 2, opacity: 0.75 }, after ? "AFTER" : "BEFORE · BASELINE"),
      box({ fontFamily: "Mono", fontSize: L.font, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, v.name),
      box({ flexGrow: 1 }),
      box({ fontFamily: "Grotesk", fontSize: big, fontWeight: 700, letterSpacing: -big * 0.045, lineHeight: 1, whiteSpace: "nowrap" }, formatTime(v.mean)),
      box({ fontFamily: "Mono", fontSize: L.footer, opacity: 0.75 }, `± ${formatSpread(v.mean, v.stddev)} · ${v.runs.toLocaleString("en-US")} runs`),
    );
  const seam = abs(
    {
      left: "50%",
      top: "50%",
      marginLeft: -chip / 2,
      marginTop: -chip / 2,
      width: chip,
      height: chip,
      borderRadius: chip,
      backgroundColor: ctx.dark ? "#f5f0e8" : "#141414",
      color: ctx.dark ? "#141414" : "#ffffff",
      justifyContent: "center",
      alignItems: "center",
      fontFamily: "Grotesk",
      fontSize: Math.round(chip * (c.clear ? 0.3 : 0.26)),
      fontWeight: 700,
      letterSpacing: -1,
    },
    c.clear ? formatSpeed(c.ratio).amount : "~1×",
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.5),
      box({ position: "relative", flexGrow: 1, borderRadius: 26, overflow: "hidden", ...(fluid(ctx) ? { height: 340 } : {}) }, half(report.baseline, false), half(report.subject, true), seam),
      gap(L.pad * 0.4),
      box(
        { alignItems: "baseline", gap: 16, flexWrap: "wrap" },
        box({ fontFamily: "Grotesk", fontSize: L.sub * 1.2, fontWeight: 700, color: p.fg }, clip(report.headline.sentence, 70)),
        box({ fontSize: L.sub, color: p.muted }, formatInterval(c)),
      ),
      ...(report.rows.length > 2 ? [gap(8), moreNote(ctx, report.rows.length - 2, p.muted, "use --style bars to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** A magazine page: cream stock, an enormous Instrument Serif figure, a rust rule and a ruled list. */
const editorialStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#151311", fg: "#f1ebe0", accent: "#f0784a" }, { bg: "#f1ebe0", fg: "#161412", accent: "#c2410c" });
  const { report, p, L } = ctx;
  const sq = square(ctx);
  const { shown, hidden } = pickRows(report, Math.min(L.maxRows, sq ? 7 : 5));
  const h = report.headline;
  const giant = Math.round(L.headline * (sq ? 3.4 : fluid(ctx) ? 2.8 : 3.1));
  const figure =
    h.emphasis !== undefined
      ? box(
          { flexDirection: "column" },
          box({ fontFamily: "Serif", fontSize: giant, letterSpacing: -giant * 0.04, lineHeight: 0.8, color: p.fg }, h.emphasis),
          box({ fontFamily: "Serif", fontStyle: "italic", fontSize: Math.round(giant * 0.3), color: p.accent, marginTop: giant * 0.05 }, h.text.slice(h.emphasis.length).trim()),
        )
      : box({ fontFamily: "Serif", fontSize: Math.round(L.headline * 1.35), lineHeight: 0.95, color: p.fg }, h.text);
  const list = box(
    { flexDirection: "column", flexGrow: 1, flexBasis: 0, minWidth: 0, borderTop: `2px solid ${p.fg}` },
    ...shown.map((r) =>
      box(
        { justifyContent: "space-between", alignItems: "baseline", gap: 16, padding: "12px 0", borderBottom: `1px solid ${p.border}`, fontSize: L.font, color: p.fg },
        box({ fontWeight: isSubject(ctx, r) ? 700 : 400, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, `${r.variant.name}${r.isBaseline ? " — baseline" : ""}`),
        box({ fontFamily: "Mono", color: isSubject(ctx, r) ? p.fg : p.muted, flexShrink: 0 }, formatTime(r.variant.mean)),
      ),
    ),
    box({ fontFamily: "Serif", fontStyle: "italic", fontSize: L.sub, color: p.muted, marginTop: 12 }, `${formatInterval(report.comparison)}${hidden > 0 ? ` · +${hidden} more` : ""}`),
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      box(
        { justifyContent: "space-between", alignItems: "baseline", borderBottom: `3px solid ${p.accent}`, paddingBottom: 10 },
        box({ fontFamily: "Serif", fontSize: L.sub * 1.3, color: p.fg }, "The Benchmark"),
        box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 1.5 }, clip(report.title, 50).toUpperCase()),
      ),
      box(
        { flexGrow: 1, flexDirection: sq ? "column" : "row", alignItems: sq ? "stretch" : "flex-end", gap: L.pad * 0.8, paddingTop: L.pad * 0.5 },
        box({ flexGrow: sq ? 0 : 1.2, flexBasis: 0, flexDirection: "column", justifyContent: "flex-end" }, figure),
        list,
      ),
    ),
    footer: footer(ctx, { text: p.muted, border: p.border, mark: p.fg, dot: p.accent }),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

/** Arcade night: Silkscreen pixel type, a magenta grid and chunky block bars. */
const pixelStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#1a0b38", fg: "#f6e9ff", accent: "#ff4fd8" }, { bg: "#fff0fb", fg: "#2b1055", accent: "#e11d9a" });
  const { report, p, L } = ctx;
  const cyan = ctx.dark ? "#39e1ff" : "#0891b2";
  const violet = ctx.dark ? "#7b5cff" : "#8b5cf6";
  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const cols = columns(ctx);
  const blocks = 24;
  const g = 4;
  const size = Math.min(Math.round(L.row * 0.7), Math.floor((L.width - 2 * L.pad - cols.name - cols.value - 16 - (blocks - 1) * g) / blocks));
  const row = (r: Row) => {
    const on = Math.max(1, Math.round((r.variant.mean / slowest) * blocks));
    const color = isSubject(ctx, r) ? p.accent : r.isBaseline ? cyan : violet;
    return box(
      { alignItems: "center", height: L.row },
      box({ width: cols.name, flexShrink: 0, fontFamily: "Pixel", fontSize: L.font * 0.85, color: p.fg, overflow: "hidden", whiteSpace: "nowrap", paddingRight: 12 }, `${r.variant.name}${r.isBaseline ? " (base)" : ""}`),
      box({ flexGrow: 1, gap: g }, ...Array.from({ length: blocks }, (_, i) => box({ width: size, height: size, backgroundColor: i < on ? color : withAlpha(p.fg, 0.1) }))),
      box({ width: cols.value, flexShrink: 0, justifyContent: "flex-end", fontFamily: "Mono", fontSize: L.font, color: isSubject(ctx, r) ? p.fg : p.muted }, formatTime(r.variant.mean)),
    );
  };
  const big = Math.round(L.headline * 0.72);
  return {
    main: box(
      { flexDirection: "column" },
      box({ alignItems: "center", gap: 14, fontFamily: "Pixel", fontSize: L.footer, color: cyan }, box({ width: 12, height: 12, backgroundColor: p.accent }), `BENCHMARK  ${clip(report.title, 50).toUpperCase()}`),
      gap(L.pad * 0.5),
      box({ fontFamily: "Pixel", fontWeight: 400, fontSize: big, lineHeight: 1, color: p.fg, textShadow: `4px 4px 0 ${mix(p.accent, p.bg, 0.25)}` }, report.headline.text.toUpperCase().replace(/×/g, "X")),
      box({ fontFamily: "Mono", fontSize: L.sub * 0.85, color: p.muted, marginTop: 16 }, clip(`${report.subject.name} vs ${report.baseline.name} · ${formatInterval(report.comparison)}`, 90)),
      gap(L.pad * 0.55),
      box({ flexDirection: "column", gap: L.rowGap }, ...shown.map(row), ...(hidden > 0 ? [moreNote(ctx, hidden, p.muted)] : [])),
    ),
    footer: footer(ctx, { text: p.muted, border: withAlpha(p.accent, 0.4), mark: p.fg, dot: p.accent }),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg, backgroundImage: `linear-gradient(${withAlpha(p.accent, 0.12)} 2px, transparent 2px), linear-gradient(90deg, ${withAlpha(p.accent, 0.12)} 2px, transparent 2px)`, backgroundSize: "40px 40px" },
    surface: p.bg,
  };
};

/** Real frosted glass: soft orbs behind, and a panel that shows them blurred (the orbs are redrawn inside it with a blur). */
const glassStyle: StyleFn = (ctx0) => {
  const ctx = skin(ctx0, { bg: "#070a1f", fg: "#ffffff", accent: "#c4b5fd" }, { bg: "#eceefe", fg: "#0f172a", accent: "#4f46e5" });
  const { p, L } = ctx;
  const W = L.width - 2 * L.pad;
  const orbColors = ctx.accentSet ? [shade(p.accent, -0.1), shade(p.accent, 0.35), shade(p.accent, -0.4)] : ctx.dark ? ["#8b5cf6", "#06b6d4", "#ec4899"] : ["#818cf8", "#fb923c", "#f472b6"];
  const orbs: Array<[number, number, number, string]> = [
    [W * 0.7, -L.pad * 1.1, W * 0.36, orbColors[0] as string],
    [-L.pad * 0.9, L.width === L.height ? W * 0.62 : L.headline * 2.4, W * (L.width === L.height ? 0.26 : 0.2), orbColors[1] as string],
    [W * (L.width === L.height ? 0.62 : 0.38), L.width === L.height ? W * 0.78 : L.headline * 3.2, W * (L.width === L.height ? 0.16 : 0.12), orbColors[2] as string],
  ];
  const orb = ([x, y, size, color]: [number, number, number, string], blur = 0) =>
    abs({
      left: x,
      top: y,
      width: size,
      height: size,
      borderRadius: 9999,
      backgroundImage: `radial-gradient(circle at 32% 28%, ${mix(color, "#ffffff", 0.75)} 0%, ${color} 38%, ${shade(color, -0.25)} 75%)`,
      ...(blur ? { filter: `blur(${blur}px)` } : {}),
    });
  const { node, hiddenRows } = bars(ctx, {
    track: ctx.dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.7)",
    baseline: ctx.dark ? "rgba(255,255,255,0.6)" : "rgba(15,23,42,0.45)",
    other: ctx.dark ? "rgba(255,255,255,0.32)" : "rgba(15,23,42,0.22)",
    border: ctx.dark ? "rgba(255,255,255,0.3)" : "rgba(15,23,42,0.2)",
  });
  const panel = box(
    {
      flexDirection: "column",
      position: "relative",
      overflow: "hidden",
      borderRadius: 30,
      backgroundColor: p.bg,
      border: `1.5px solid ${ctx.dark ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.95)"}`,
      boxShadow: ctx.dark ? "0 30px 60px rgba(0,0,0,0.45)" : "0 30px 60px rgba(49,46,129,0.18)",
    },
    ...orbs.map((o) => orb(o, 38)),
    abs({ left: 0, top: 0, right: 0, bottom: 0, backgroundImage: ctx.dark ? "linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.03) 100%)" : "linear-gradient(135deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.35) 100%)" }),
    box(
      { flexDirection: "column", position: "relative", padding: L.pad * 0.6 },
      header(ctx),
      gap(L.pad * 0.4),
      display(ctx, Math.round(L.headline * 0.95), "Grotesk", { emphasis: ctx.dark ? p.accent : p.accent, rest: p.fg }),
      subline(ctx),
      gap(L.pad * 0.5),
      node,
    ),
  );
  return {
    main: box({ flexDirection: "column", position: "relative" }, ...orbs.map((o) => orb(o)), panel),
    // Positioned so it paints above the orbs, which are positioned too.
    footer: box({ flexDirection: "column", position: "relative" }, footer(ctx)),
    hiddenRows,
    background: { backgroundColor: p.bg },
    surface: p.bg,
  };
};

export const MORE_STYLES = {
  interval: intervalStyle,
  dots: dotsStyle,
  strip: stripStyle,
  waffle: waffleStyle,
  race: raceStyle,
  podium: podiumStyle,
  scoreboard: scoreboardStyle,
  table: tableStyle,
  matrix: matrixStyle,
  gauge: gaugeStyle,
  receipt: receiptStyle,
  blueprint: blueprintStyle,
  brutal: brutalStyle,
  crt: crtStyle,
  split: splitStyle,
  editorial: editorialStyle,
  pixel: pixelStyle,
  glass: glassStyle,
} satisfies Record<string, StyleFn>;
