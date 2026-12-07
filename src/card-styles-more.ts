import {
  bars,
  cardLabel,
  clip,
  footer,
  gap,
  glowBackground,
  header,
  headline,
  moreNote,
  pickRows,
  shade,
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
 * More card styles. Every style keeps the honest headline (chosen by the confidence interval) and the method
 * (tool, runs, machine) somewhere on the card; only the presentation changes.
 */

type Style = Record<string, string | number>;

const abs = (style: Style, ...children: CardChild[]) => box({ position: "absolute", ...style }, ...children);

const isDark = (p: Palette) => parseInt(p.bg.slice(1, 3), 16) < 128;

/** An inline SVG drawn as an image. Text can't go inside (no fonts there), so labels are laid over it as boxes. */
function svgImg(svg: string, width: number, height: number, style: Style = {}): CardNode {
  return { type: "img", props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width, height, style: { flexShrink: 0, ...style } } } as unknown as CardNode;
}

/** "9.6–9.7×" without the "95% CI" prefix. */
const ciRange = (ctx: CardContext) => formatInterval(ctx.report.comparison).replace(/^.*CI /, "");

const isSubject = (ctx: CardContext, r: Row) => r.variant === ctx.report.subject;

/** Solid hex color for a row's mark: accent for the headline result, ink for the baseline, muted for the rest. */
const markColor = (ctx: CardContext, r: Row) => (isSubject(ctx, r) ? ctx.p.accent : r.isBaseline ? ctx.p.fg : ctx.p.muted);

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
      abs(
        { left: `${x(t)}%`, top: 0, width: 120, marginLeft: -60, justifyContent: "center", fontFamily: "Mono", fontSize: L.footer, color: t === emphasise ? p.fg : p.muted },
        label(t),
      ),
    ),
  );
}

/** A plot cell: a positioned area between the name and value columns, with optional gridlines. */
const plot = (height: number, ...children: CardChild[]) => box({ position: "relative", flexGrow: 1, height }, ...children);

const gridline = (left: number, color: string) => abs({ left: `${left}%`, top: 0, bottom: 0, width: 1, backgroundColor: color });

/* ------------------------------------------------------------------------------------------------ charts */

/** Forest plot: each result's speedup over the baseline with its 95% interval, on a log scale. The statistician's card. */
const intervalStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const ends = shown.flatMap((r) => (r.comparison ? [r.comparison.low, r.comparison.high] : [1]));
  const lo = Math.min(1, ...ends) / 1.3;
  const hi = Math.max(1, ...ends) * 1.3;
  const x = (v: number) => ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * 100;
  const ticks = [-3, -2, -1, 0, 1, 2, 3, 4, 5].flatMap((k) => [1, 2, 5].map((m) => m * 10 ** k)).filter((t) => t >= lo && t <= hi);
  const shownTicks = ticks.length > 7 ? ticks.filter((t) => Math.log10(t) % 1 === 0) : ticks;
  const cols = columns(ctx);
  const h = Math.round(L.row * 1.2);

  const row = (r: Row) => {
    const c = r.comparison;
    const color = c && !c.clear ? p.muted : markColor(ctx, r);
    const point = c ? c.ratio : 1;
    return box(
      { alignItems: "center" },
      nameCell(ctx, r, cols.name),
      plot(
        h,
        ...shownTicks.map((t) => gridline(x(t), t === 1 ? withAlpha(p.fg, 0.35) : p.border)),
        ...(c ? [abs({ left: `${x(c.low)}%`, width: `${Math.max(0.4, x(c.high) - x(c.low))}%`, top: h / 2 - 4, height: 8, borderRadius: 4, backgroundColor: withAlpha(color, 0.4) })] : []),
        abs({ left: `${x(point)}%`, top: h / 2 - 9, width: 18, height: 18, marginLeft: -9, borderRadius: 18, backgroundColor: c ? color : p.bg, border: c ? `3px solid ${p.bg}` : `3px solid ${p.fg}` }),
      ),
      valueCell(ctx, cols.value, c && isSubject(ctx, r) && c.clear ? p.fg : p.muted, c ? cardLabel(c) : "1×"),
    );
  };

  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.45),
      headline(ctx, Math.round(L.headline * 0.82)),
      subline(ctx),
      gap(L.pad * 0.55),
      box({ flexDirection: "column", gap: Math.round(L.rowGap * 0.6) }, ...shown.map(row)),
      axis(ctx, shownTicks, x, (t) => `${t}×`, 1),
      caption(ctx, `Speedup over ${clip(report.baseline.name, 30)} with 95% interval · log scale${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: glowBackground(ctx),
  };
};

/** Dot and whisker: each mean with ± one standard deviation on a shared time axis that starts at zero. */
const dotsStyle: StyleFn = (ctx) => {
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
        abs({ left: `${x(v.mean - v.stddev)}%`, width: `${x(v.mean + v.stddev) - x(v.mean - v.stddev)}%`, top: h / 2 - 1, height: 2, backgroundColor: withAlpha(color, 0.7) }),
        abs({ left: `${x(v.mean)}%`, top: h / 2 - 8, width: 16, height: 16, marginLeft: -8, borderRadius: 16, backgroundColor: color, border: `2px solid ${p.bg}` }),
      ),
      valueCell(ctx, cols.value, isSubject(ctx, r) ? p.fg : p.muted, formatMeasurement(v.mean, v.stddev)),
    );
  };

  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.45),
      headline(ctx, Math.round(L.headline * 0.82)),
      subline(ctx),
      gap(L.pad * 0.55),
      box({ flexDirection: "column", gap: L.rowGap }, ...shown.map(row)),
      axis(ctx, ticks, x, (t) => (t === 0 ? "0" : formatTime(t))),
      caption(ctx, `Mean ± 1 standard deviation per result${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: glowBackground(ctx),
  };
};

/** Every raw measurement as a dot, so the spread is visible. Falls back to a ±1 sd band when the tool exported no samples. */
const stripStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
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
    const color = markColor(ctx, r);
    const samples = v.samples ?? [];
    const step = Math.max(1, Math.ceil(samples.length / 90));
    const dots = hasSamples
      ? samples
          .filter((_, i) => i % step === 0)
          .map((s, i) => {
            const jitter = ((Math.imul(i + 1, 2654435761) >>> 0) % 1000) / 1000;
            return abs({ left: `${x(s)}%`, top: 4 + jitter * (h - 16), width: 10, height: 10, marginLeft: -5, borderRadius: 10, backgroundColor: color, opacity: 0.55 });
          })
      : [abs({ left: `${x(v.mean - v.stddev)}%`, width: `${x(v.mean + v.stddev) - x(v.mean - v.stddev)}%`, top: h / 2 - 7, height: 14, borderRadius: 7, backgroundColor: color, opacity: 0.25 })];
    return box(
      { alignItems: "center" },
      nameCell(ctx, r, cols.name),
      plot(h, abs({ left: 0, right: 0, top: h / 2, height: 1, backgroundColor: p.border }), ...dots, abs({ left: `${x(v.mean)}%`, top: 2, bottom: 2, width: 3, marginLeft: -1, borderRadius: 2, backgroundColor: isSubject(ctx, r) ? p.accent : p.fg })),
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
      headline(ctx, Math.round(L.headline * 0.82)),
      subline(ctx),
      gap(L.pad * 0.5),
      box({ flexDirection: "column", gap: Math.round(L.rowGap * 0.5) }, ...shown.map(row)),
      axis(ctx, ticks, x, formatTime),
      caption(
        ctx,
        `${hasSamples ? "Each dot is one measurement; the line is the mean" : "No raw samples exported: band shows ±1 sd"} · axis does not start at zero${hidden > 0 ? ` · +${hidden} more` : ""}`,
      ),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: glowBackground(ctx),
  };
};

/** 100 squares are the slower result's time; the filled ones are how much of it the faster result needs. */
const waffleStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const a = report.subject;
  const b = report.baseline;
  const faster = a.mean <= b.mean ? a : b;
  const slower = faster === a ? b : a;
  const share = faster.mean / slower.mean;
  const pct = share * 100;
  const filled = Math.min(100, Math.max(1, Math.round(pct)));
  const square = L.width === L.height;
  const grid = square ? 470 : 340;
  const g = Math.round(grid / 60);
  const cell = (grid - 9 * g) / 10;
  const on = report.comparison.clear ? p.accent : p.muted;
  const pctText = pct < 1 ? `${pct.toFixed(2)}%` : pct < 10 ? `${pct.toFixed(1)}%` : `${pct.toFixed(0)}%`;

  const waffle = box(
    { flexDirection: "column", gap: g, flexShrink: 0 },
    ...Array.from({ length: 10 }, (_, rIdx) =>
      box({ gap: g }, ...Array.from({ length: 10 }, (_, cIdx) => box({ width: cell, height: cell, borderRadius: Math.max(3, cell * 0.18), backgroundColor: rIdx * 10 + cIdx < filled ? on : withAlpha(p.fg, 0.09) }))),
    ),
  );
  const swatch = (color: string) => box({ width: L.footer, height: L.footer, borderRadius: 4, backgroundColor: color, flexShrink: 0 });
  const legend = (color: string, text: string) => box({ alignItems: "center", gap: 10, fontFamily: "Mono", fontSize: L.footer, color: p.muted }, swatch(color), clip(text, 48));
  const text = box(
    { flexDirection: "column", flexGrow: 1, flexBasis: 0, gap: 14 },
    headline(ctx, Math.round(L.headline * 0.82)),
    box({ fontSize: L.sub, color: p.fg, lineHeight: 1.35 }, `${clip(faster.name, 30)} needs ${pctText} of the time ${clip(slower.name, 30)} takes.`),
    box({ fontSize: L.sub * 0.85, color: p.muted }, formatInterval(report.comparison)),
    gap(6),
    legend(on, `${faster.name} · ${formatTime(faster.mean)}`),
    legend(withAlpha(p.fg, 0.09), `${slower.name} · ${formatTime(slower.mean)} (all 100)`),
    caption(ctx, pct < 1 ? "1 square = 1%; less than one square is shown as one" : "1 square = 1% of the slower time"),
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.55),
      box({ flexDirection: square ? "column" : "row", gap: L.pad * 0.7, alignItems: square ? "flex-start" : "center", flexGrow: 1 }, square ? text : waffle, square ? waffle : text),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: glowBackground(ctx),
  };
};

/** Lanes on a track: how far each result gets in the time the fastest one finishes. */
const raceStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const fastest = Math.min(...report.rows.map((r) => r.variant.mean));
  const cols = columns(ctx);
  const h = Math.round(L.row * 1.05);
  const finish = (offset: boolean) =>
    box({ width: 5, height: "100%", backgroundImage: `linear-gradient(${offset ? "transparent 50%, " + p.fg + " 50%" : p.fg + " 50%, transparent 50%"})`, backgroundSize: "5px 10px", opacity: 0.55 });

  const lane = (r: Row) => {
    const progress = (fastest / r.variant.mean) * 96;
    const color = markColor(ctx, r);
    return box(
      { alignItems: "center", borderBottom: `1px solid ${p.border}`, paddingBottom: Math.round(L.rowGap * 0.6) },
      nameCell(ctx, r, cols.name),
      plot(
        h,
        abs({ left: 0, right: 0, top: h / 2, height: 1, backgroundColor: p.border }),
        abs({ left: 0, width: `${progress}%`, top: h / 2 - 3, height: 6, borderRadius: 3, backgroundImage: `linear-gradient(90deg, ${withAlpha(color, 0)} 0%, ${withAlpha(color, 0.65)} 100%)` }),
        abs({ left: `${progress}%`, top: h / 2 - 12, width: 24, height: 24, marginLeft: -12, borderRadius: 24, backgroundColor: color, border: `4px solid ${p.bg}` }),
        abs({ right: 0, top: 0, bottom: 0, flexDirection: "row" }, finish(false), finish(true)),
      ),
      valueCell(ctx, cols.value, isSubject(ctx, r) ? p.fg : p.muted, r.comparison ? cardLabel(r.comparison) : "baseline"),
    );
  };

  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.45),
      headline(ctx, Math.round(L.headline * 0.82)),
      subline(ctx),
      gap(L.pad * 0.55),
      box({ flexDirection: "column", gap: Math.round(L.rowGap * 0.6) }, ...shown.map(lane)),
      gap(8),
      caption(ctx, `Distance covered in the time the fastest result finishes${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: glowBackground(ctx),
  };
};

/** The three fastest on a podium. Block heights are ranks, not data; the numbers carry the data. */
const podiumStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const top = report.rows.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter((r): r is Row => r !== undefined);
  const k = L.width === L.height ? 1.7 : L.height === undefined ? 1.25 : 1;
  const heights = [Math.round(150 * k), Math.round(108 * k), Math.round(78 * k)];
  const colW = Math.round(L.width * (L.width === L.height ? 0.26 : 0.22));

  const column = (r: Row) => {
    const rank = report.rows.indexOf(r);
    const first = rank === 0;
    return box(
      { flexDirection: "column", alignItems: "center", width: colW, gap: 8 },
      box({ fontFamily: "Mono", fontSize: L.font, color: p.fg, maxWidth: colW, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, r.variant.name),
      box({ fontSize: Math.round(L.headline * 0.48), fontWeight: 700, letterSpacing: -1, color: first ? p.accent : p.fg }, formatTime(r.variant.mean)),
      box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted }, r.comparison ? cardLabel(r.comparison) : "baseline"),
      box(
        {
          width: colW,
          height: heights[rank] ?? 60,
          marginTop: 6,
          borderRadius: "14px 14px 0 0",
          justifyContent: "center",
          paddingTop: 14,
          backgroundColor: first ? p.accent : withAlpha(p.fg, rank === 1 ? 0.14 : 0.09),
          color: first ? p.ink : p.fg,
          fontSize: Math.round(L.headline * 0.9),
          fontWeight: 700,
        },
        String(rank + 1),
      ),
    );
  };

  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.4),
      box({ alignItems: "baseline", gap: 18, flexWrap: "wrap" }, headline(ctx, Math.round(L.headline * 0.62)), box({ fontSize: L.sub, color: p.muted }, formatInterval(report.comparison))),
      box({ flexGrow: 1, minHeight: L.height === undefined ? 40 : 0 }),
      box({ justifyContent: "center", alignItems: "flex-end", gap: 10, borderBottom: `2px solid ${p.border}` }, ...order.map(column)),
      ...(report.rows.length > 3 ? [gap(10), moreNote(ctx, report.rows.length - 3, p.muted, "use --style bars to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: Math.max(0, report.rows.length - 3),
    background: glowBackground(ctx),
  };
};

/** Four stat tiles: speedup, interval, and the two results behind them. */
const scoreboardStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const c = report.comparison;
  const speed = formatSpeed(c.ratio);
  const square = L.width === L.height;
  const big = Math.round(L.headline * (square ? 0.95 : 0.7));
  const tileW = square ? (L.width - 2 * L.pad - 16) / 2 - L.pad * 0.9 : (L.width - 2 * L.pad - 48) / 4 - L.pad * 0.9;
  const fit = (text: string) => Math.min(big, Math.floor(tileW / (text.length * 0.6)));
  const tile = (label: string, value: string, sub: string, hero = false) =>
    box(
      {
        flexDirection: "column",
        flexGrow: 1,
        flexBasis: square ? "40%" : 0,
        justifyContent: "space-between",
        gap: 14,
        padding: L.pad * 0.45,
        borderRadius: 20,
        border: `1px solid ${hero ? withAlpha(p.accent, 0.5) : p.border}`,
        backgroundColor: hero ? withAlpha(p.accent, 0.1) : p.track,
        minWidth: 0,
      },
      box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 1.5, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, label.toUpperCase()),
      box({ fontSize: fit(value), fontWeight: 700, letterSpacing: -fit(value) * 0.03, lineHeight: 1, color: hero && c.clear ? p.accent : p.fg, whiteSpace: "nowrap" }, value),
      box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, sub),
    );
  const result = (v: typeof report.subject, role: string) => tile(`${role} · ${clip(v.name, 22)}`, formatTime(v.mean), `± ${formatSpread(v.mean, v.stddev)} · ${v.runs.toLocaleString("en-US")} runs`);
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.4),
      box({ fontSize: L.sub * 1.1, color: p.fg, fontWeight: 600 }, clip(report.headline.sentence, 80)),
      gap(L.pad * 0.5),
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
    background: glowBackground(ctx),
  };
};

/** A ranked results table. */
const tableStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const w = { rank: Math.round(L.font * 2.6), mean: Math.round(L.width * 0.17), spread: Math.round(L.width * 0.11), vs: Math.round(L.width * 0.19) };
  const cell = (width: number | undefined, text: string, style: Style = {}) =>
    box({ ...(width === undefined ? { flexGrow: 1, flexBasis: 0, minWidth: 0 } : { width, flexShrink: 0, justifyContent: "flex-end" }), overflow: "hidden", whiteSpace: "nowrap", ...style }, text);
  const head = box(
    { fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 1.5, paddingBottom: 10, borderBottom: `1px solid ${withAlpha(p.fg, 0.3)}` },
    cell(w.rank, "#", { justifyContent: "flex-start" }),
    cell(undefined, "RESULT"),
    cell(w.mean, "MEAN"),
    cell(w.spread, "± SD"),
    cell(w.vs, `VS ${clip(report.baseline.name, 12).toUpperCase()}`),
  );
  const line = (r: Row) => {
    const subj = isSubject(ctx, r);
    return box(
      { alignItems: "center", height: Math.round(L.row * 1.25), borderBottom: `1px solid ${p.border}`, fontFamily: "Mono", fontSize: L.font, color: subj ? p.fg : p.muted },
      cell(w.rank, String(report.rows.indexOf(r) + 1), { justifyContent: "flex-start" }),
      box(
        { flexGrow: 1, flexBasis: 0, minWidth: 0, alignItems: "center", gap: 12, color: p.fg },
        box({ width: 10, height: 10, borderRadius: 10, backgroundColor: markColor(ctx, r), flexShrink: 0 }),
        box({ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, r.variant.name),
      ),
      cell(w.mean, formatTime(r.variant.mean), { color: p.fg }),
      cell(w.spread, formatSpread(r.variant.mean, r.variant.stddev)),
      cell(w.vs, r.comparison ? cardLabel(r.comparison) : "baseline", { color: subj && r.comparison?.clear ? p.accent : p.muted }),
    );
  };
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.45),
      headline(ctx, Math.round(L.headline * 0.72)),
      subline(ctx),
      gap(L.pad * 0.55),
      head,
      ...shown.map(line),
      ...(hidden > 0 ? [gap(8), moreNote(ctx, hidden, p.muted)] : []),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: glowBackground(ctx),
  };
};

/** Every result against every other: how many times faster the row is than the column. */
const matrixStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const limit = Math.min(L.maxRows, 6);
  const { shown, hidden } = pickRows(report, limit + (report.rows.length > limit ? 1 : 0));
  const n = shown.length;
  const cellH = L.width === L.height ? 92 : L.height === undefined ? 70 : Math.round(Math.min(64, 250 / n));
  const labelW = Math.round(L.width * 0.22);
  const ratios = shown.flatMap((a) => shown.map((b) => b.variant.mean / a.variant.mean)).filter((r) => r > 1);
  const maxLog = Math.log(Math.max(1.0001, ...ratios));
  const fmt = (r: number) => `${r.toFixed(r >= 9.95 ? 0 : r >= 1.095 ? 1 : 2)}×`;
  const name = (r: Row, style: Style) => box({ fontFamily: "Mono", fontSize: L.footer, color: p.fg, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", ...style }, r.variant.name);

  const headRow = box({ marginLeft: labelW, gap: 4 }, ...shown.map((r) => box({ flexGrow: 1, flexBasis: 0, minWidth: 0, justifyContent: "center", paddingBottom: 6 }, name(r, { color: p.muted }))));
  const rows = shown.map((a) =>
    box(
      { alignItems: "center", gap: 4 },
      box({ width: labelW, flexShrink: 0, paddingRight: 14 }, name(a, {})),
      ...shown.map((b) => {
        if (a === b) return box({ flexGrow: 1, flexBasis: 0, height: cellH, borderRadius: 8, backgroundColor: p.track, justifyContent: "center", alignItems: "center", color: p.muted, fontFamily: "Mono", fontSize: L.font }, "·");
        const r = b.variant.mean / a.variant.mean;
        const t = r > 1 ? 0.12 + 0.6 * (Math.log(r) / maxLog) : 0;
        return box(
          { flexGrow: 1, flexBasis: 0, height: cellH, borderRadius: 8, backgroundColor: r > 1 ? withAlpha(p.accent, t) : p.track, justifyContent: "center", alignItems: "center", fontFamily: "Mono", fontSize: L.font, color: r > 1 ? p.fg : p.muted },
          fmt(r),
        );
      }),
    ),
  );
  return {
    main: box(
      { flexDirection: "column" },
      header(ctx),
      gap(L.pad * 0.4),
      box({ alignItems: "baseline", gap: 18, flexWrap: "wrap" }, headline(ctx, Math.round(L.headline * 0.6)), box({ fontSize: L.sub, color: p.muted }, formatInterval(report.comparison))),
      gap(L.pad * 0.45),
      headRow,
      box({ flexDirection: "column", gap: 4 }, ...rows),
      gap(10),
      caption(ctx, `Each cell: how many times faster the row is than the column (ratio of means)${hidden > 0 ? ` · +${hidden} more not shown` : ""}`),
    ),
    footer: footer(ctx),
    hiddenRows: hidden,
    background: glowBackground(ctx),
  };
};

/** A dial on a log scale from 1× up, with the 95% interval as a band and the measured speedup as the needle. */
const gaugeStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const c = report.comparison;
  const faster = c.ratio >= 1;
  const mag = faster ? c.ratio : 1 / c.ratio;
  const [ciLo, ciHi] = faster ? [c.low, c.high] : [1 / c.high, 1 / c.low];
  const scaleMax = [2, 5, 10, 20, 50, 100, 200, 500, 1000, 1e4, 1e5, 1e6].find((s) => s >= Math.max(mag, ciHi) * 1.15) ?? 1e7;
  const W = L.width === L.height ? 760 : 540;
  const sw = Math.round(W * 0.075);
  const r = W / 2 - sw - 34;
  const H = Math.round(r + sw + 50);
  const cx = W / 2;
  const cy = H - 14;
  const t = (v: number) => Math.min(1, Math.max(0, Math.log(Math.max(1, v)) / Math.log(scaleMax)));
  const pt = (tt: number, rad = r) => [cx + rad * Math.cos(Math.PI * (1 - tt)), cy - rad * Math.sin(Math.PI * (1 - tt))] as const;
  const f = (n: number) => n.toFixed(2);
  const arc = (t0: number, t1: number, color: string, width: number, opacity = 1) => {
    const [x0, y0] = pt(t0);
    const [x1, y1] = pt(Math.max(t1, t0 + 0.0001));
    return `<path d="M ${f(x0)} ${f(y0)} A ${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y1)}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="round"/>`;
  };
  const ticks = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 1e4, 1e5, 1e6].filter((v) => v <= scaleMax);
  const labelTicks = ticks.length > 6 ? ticks.filter((v) => Math.log10(v) % 1 === 0) : ticks;
  const tickMarks = ticks
    .map((v) => {
      const [a1, b1] = pt(t(v), r + sw / 2 + 6);
      const [a2, b2] = pt(t(v), r + sw / 2 + 16);
      return `<line x1="${f(a1)}" y1="${f(b1)}" x2="${f(a2)}" y2="${f(b2)}" stroke="${p.muted}" stroke-width="2" stroke-linecap="round"/>`;
    })
    .join("");
  const needleColor = c.clear ? p.accent : p.muted;
  const [nx, ny] = pt(t(mag), r - sw * 0.2);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    arc(0, 1, p.fg, sw, 0.08) +
    arc(t(ciLo), t(ciHi), needleColor, sw, 0.35) +
    arc(0, t(mag), needleColor, Math.round(sw * 0.38)) +
    tickMarks +
    `<line x1="${cx}" y1="${cy}" x2="${f(nx)}" y2="${f(ny)}" stroke="${p.fg}" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="${cx}" cy="${cy}" r="11" fill="${p.fg}"/></svg>`;
  const labels = labelTicks.map((v) => {
    const [lx, ly] = pt(t(v), r + sw / 2 + 36);
    return abs({ left: lx - 50, top: ly - L.footer * 0.7, width: 100, justifyContent: "center", fontFamily: "Mono", fontSize: L.footer, color: p.muted }, `${v >= 1000 ? `${v / 1000}k` : v}×`);
  });
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      box(
        { flexGrow: 1, flexDirection: "column", alignItems: "center", justifyContent: "center" },
        box({ position: "relative", width: W, height: H, marginTop: 24 }, svgImg(svg, W, H), ...labels),
        gap(14),
        headline(ctx, Math.round(L.headline * 0.78)),
        box({ fontSize: L.sub, color: p.muted, marginTop: 10 }, clip(`${report.subject.name} vs ${report.baseline.name}  ·  ${formatInterval(c)}  ·  log scale`, 90)),
      ),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: glowBackground(ctx),
  };
};

/* ------------------------------------------------------------------------------------------------ looks */

/** A till receipt: every result as a line item, the speedup as the total. */
const receiptStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const paper = "#fbfaf6";
  const ink = "#1d1d1b";
  const faint = "#6f6e69";
  const square = L.width === L.height;
  const width = square ? 640 : L.height === undefined ? 640 : 560;
  const fs = square ? 21 : 17;
  const { shown, hidden } = pickRows(report, Math.min(L.maxRows, square ? 9 : 5));
  const rule = box({ height: 0, borderTop: `2px dashed ${withAlpha(ink, 0.35)}`, marginTop: 10, marginBottom: 10 });
  const line = (left: string, right: string, style: Style = {}) =>
    box({ justifyContent: "space-between", gap: 16, ...style }, box({ overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", flexShrink: 1 }, left), box({ flexShrink: 0 }, right));
  const c = report.comparison;
  const speed = formatSpeed(c.ratio);
  const seed = [...`${report.title}${report.headline.sentence}`].reduce((s, ch) => (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0, 7);
  const receipt = box(
    {
      flexDirection: "column",
      width,
      padding: `${fs * 1.6}px ${fs * 1.6}px ${fs * 1.3}px`,
      backgroundColor: paper,
      color: ink,
      fontFamily: "Mono",
      fontSize: fs,
      lineHeight: 1.45,
      boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
      transform: "rotate(-0.6deg)",
    },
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
  );
  return {
    main: box({ flexGrow: 1, justifyContent: "center", alignItems: "center", paddingTop: L.height === undefined ? 20 : 0, paddingBottom: L.height === undefined ? 20 : 0 }, receipt),
    hiddenRows: hidden,
    background: { backgroundColor: ctx.p.bg, backgroundImage: `radial-gradient(circle at 50% 40%, ${withAlpha(ctx.p.accent, 0.18)} 0%, transparent 60%)` },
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

/** An engineering drawing: grid paper, outlined bars, a dimension line for the gap, and a title block for the method. */
const blueprintStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const dark = isDark(ctx.p);
  const paper = dark ? "#0f3d78" : "#f3f7fc";
  const ink = dark ? "#e9f2ff" : "#0f3d78";
  const muted = withAlpha(ink, 0.72);
  const minor = withAlpha(ink, dark ? 0.07 : 0.07);
  const major = withAlpha(ink, dark ? 0.15 : 0.14);
  const p: Palette = { ...ctx.p, bg: paper, fg: ink, muted, border: withAlpha(ink, 0.35), track: "transparent", accent: ink, ink: paper };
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
      { flexDirection: "column", flexGrow: grow, flexBasis: 0, minWidth: 0, padding: "8px 12px", borderLeft: `1px solid ${withAlpha(ink, 0.6)}`, gap: 2 },
      box({ fontFamily: "Mono", fontSize: L.footer * 0.72, color: muted, letterSpacing: 1.5 }, label),
      box({ fontFamily: "Mono", fontSize: L.footer, color: ink, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, value),
    );
  const titleBlock = box(
    { border: `1px solid ${withAlpha(ink, 0.6)}`, borderLeftWidth: 0 },
    cellBox("TOOL", report.tool, 1),
    cellBox("RUNS", report.runs, 1),
    cellBox("MACHINE", report.machine, 3.2),
    ...(ctx.mark ? [cellBox("DWG", "benchcard", 0.9)] : []),
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1, justifyContent: "space-between", border: `1px solid ${withAlpha(ink, 0.6)}`, padding: L.pad * 0.45, gap: 10 },
      box(
        { flexDirection: "column" },
        box({ fontFamily: "Mono", fontSize: L.footer, color: muted, letterSpacing: 2 }, `FIG. 1 — ${clip(report.title, 60).toUpperCase()}`),
        gap(L.pad * 0.3),
        headline(bp, Math.round(L.headline * 0.78), { emphasis: ink, rest: ink }),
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
  };
};

/** Poster stock, heavy rules, square boxes, capitals and one solid accent fill. */
const brutalStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const dark = isDark(ctx.p);
  const paper = dark ? "#0b0b0b" : "#f2efe6";
  const ink = dark ? "#f2efe6" : "#0b0b0b";
  const rule = `3px solid ${ink}`;
  const p: Palette = { ...ctx.p, bg: paper, fg: ink, muted: withAlpha(ink, 0.7), border: ink, track: withAlpha(ink, 0.08) };
  const bc = { ...ctx, p };
  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const cols = columns(bc);
  const h = report.headline;
  const big = Math.round(L.headline * 0.95);
  const row = (r: Row) =>
    box(
      { alignItems: "center", height: Math.round(L.row * 1.3), border: rule, borderTopWidth: 0, paddingLeft: 14, paddingRight: 14, fontFamily: "Mono", fontSize: L.font, color: ink },
      box({ width: cols.name - 14, flexShrink: 0, overflow: "hidden", whiteSpace: "nowrap", paddingRight: 14 }, `${r.variant.name.toUpperCase()}${r.isBaseline ? " (BASE)" : ""}`),
      box(
        { flexGrow: 1, height: Math.round(L.row * 0.55), border: `2px solid ${ink}` },
        box({ width: `${Math.max(0.6, (r.variant.mean / slowest) * 100)}%`, height: "100%", backgroundColor: isSubject(bc, r) ? ctx.p.accent : ink, borderRight: isSubject(bc, r) ? `2px solid ${ink}` : "0" }),
      ),
      valueCell(bc, cols.value - 14, ink, formatTime(r.variant.mean)),
    );
  return {
    main: box(
      { flexDirection: "column" },
      box(
        { border: rule, padding: "10px 14px", justifyContent: "space-between", alignItems: "center", fontFamily: "Mono", fontSize: L.footer, color: ink, letterSpacing: 2, gap: 20 },
        box({}, "BENCHMARK"),
        box({ fontFamily: "Inter", fontWeight: 700, letterSpacing: 0, fontSize: L.footer + 3, overflow: "hidden", whiteSpace: "nowrap" }, clip(report.title.toUpperCase(), 60)),
      ),
      box(
        { flexDirection: "column", border: rule, borderTopWidth: 0, backgroundColor: ctx.p.accent, color: ctx.p.ink, padding: "18px 16px 16px" },
        box({ fontSize: big, fontWeight: 700, letterSpacing: -big * 0.03, lineHeight: 0.95 }, h.text.toUpperCase()),
        box({ fontFamily: "Mono", fontSize: L.footer, marginTop: 12, letterSpacing: 1 }, clip(`${report.subject.name} VS ${report.baseline.name} · ${formatInterval(report.comparison)}`.toUpperCase(), 90)),
      ),
      ...shown.map(row),
      ...(hidden > 0 ? [box({ border: rule, borderTopWidth: 0, padding: "6px 14px", fontFamily: "Mono", fontSize: L.footer, color: ink }, `+${hidden} MORE NOT SHOWN`)] : []),
    ),
    footer: box({ border: rule, padding: "10px 14px", flexDirection: "column" }, footer(bc, { text: ink, border: "transparent", mark: ink, dot: ctx.p.accent })),
    hiddenRows: hidden,
    background: { backgroundColor: paper },
  };
};

/** A phosphor screen: scanlines, glow and block-segment bars. Always dark; --accent sets the phosphor color. */
const crtStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const screen = "#040804";
  let phos = ctx.p.accent;
  for (let i = 0; i < 6 && contrastOn(phos, screen) < 7; i++) phos = shade(phos, 0.3);
  const dim = withAlpha(phos, 0.62);
  const glow = (a = 0.7) => `0 0 12px ${withAlpha(phos, a)}`;
  const p: Palette = { ...ctx.p, bg: screen, fg: phos, muted: dim, border: withAlpha(phos, 0.25), track: withAlpha(phos, 0.08), accent: phos, ink: screen };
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
      box({ flexGrow: 1, gap: 4 }, ...Array.from({ length: segs }, (_, i) => box({ width: segW, height: Math.round(L.row * 0.5), backgroundColor: i < on ? (subj ? phos : dim) : withAlpha(phos, 0.08), boxShadow: i < on && subj ? glow(0.5) : "none" }))),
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
    footer: footer(cc, { text: dim, border: withAlpha(phos, 0.25), mark: phos, dot: phos }),
    hiddenRows: hidden,
    background: {
      backgroundColor: screen,
      backgroundImage: `repeating-linear-gradient(0deg, rgba(0,0,0,0.35) 0px, rgba(0,0,0,0.35) 1px, transparent 1px, transparent 4px), radial-gradient(ellipse at 50% 45%, ${withAlpha(phos, 0.13)} 0%, transparent 70%)`,
    },
  };
};

/** WCAG contrast, local copy so this module doesn't import card.ts (which imports it). */
function contrastOn(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Two halves: the baseline in grey, the headline result in the accent, the speedup on the seam. */
const splitStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const c = report.comparison;
  const big = Math.round(L.headline * (L.width === L.height ? 0.72 : 0.95));
  const chip = Math.round(L.headline * 1.45);
  const half = (v: typeof report.subject, after: boolean) =>
    box(
      { flexDirection: "column", flexGrow: 1, flexBasis: 0, minWidth: 0, padding: L.pad * 0.6, ...(after ? { paddingLeft: L.pad * 0.6 + chip / 2 } : { paddingRight: L.pad * 0.6 + chip / 2 }), gap: 10, backgroundColor: after ? p.accent : withAlpha(p.fg, 0.07), color: after ? p.ink : p.fg },
      box({ fontFamily: "Mono", fontSize: L.footer, letterSpacing: 2, opacity: 0.75 }, after ? "AFTER" : "BEFORE · BASELINE"),
      box({ fontFamily: "Mono", fontSize: L.font, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, v.name),
      box({ flexGrow: 1 }),
      box({ fontSize: big, fontWeight: 700, letterSpacing: -big * 0.035, lineHeight: 1, whiteSpace: "nowrap" }, formatTime(v.mean)),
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
      backgroundColor: p.bg,
      border: `3px solid ${c.clear ? p.accent : p.muted}`,
      justifyContent: "center",
      alignItems: "center",
      fontSize: Math.round(chip * (c.clear ? 0.3 : 0.38)),
      fontWeight: 700,
      color: p.fg,
      letterSpacing: -1,
    },
    c.clear ? formatSpeed(c.ratio).amount : "~1×",
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      header(ctx),
      gap(L.pad * 0.5),
      box(
        { position: "relative", flexGrow: 1, borderRadius: 26, overflow: "hidden", ...(L.height === undefined ? { height: 340 } : {}) },
        half(report.baseline, false),
        half(report.subject, true),
        seam,
      ),
      gap(L.pad * 0.4),
      box({ alignItems: "baseline", gap: 16, flexWrap: "wrap" }, box({ fontSize: L.sub * 1.15, fontWeight: 600, color: p.fg }, clip(report.headline.sentence, 70)), box({ fontSize: L.sub, color: p.muted }, formatInterval(c))),
      ...(report.rows.length > 2 ? [gap(8), moreNote(ctx, report.rows.length - 2, p.muted, "use --style bars to show every result")] : []),
    ),
    footer: footer(ctx),
    hiddenRows: report.rows.length - 2,
    background: { backgroundColor: p.bg },
  };
};

/** Swiss editorial: a thick rule, one enormous figure, and the results as a ruled list. */
const editorialStyle: StyleFn = (ctx) => {
  const { report, L } = ctx;
  const dark = isDark(ctx.p);
  const paper = dark ? "#121212" : "#f4f1ea";
  const ink = dark ? "#f4f1ea" : "#121212";
  const p: Palette = { ...ctx.p, bg: paper, fg: ink, muted: withAlpha(ink, 0.62), border: withAlpha(ink, 0.18) };
  const ec = { ...ctx, p };
  const square = L.width === L.height;
  const { shown, hidden } = pickRows(report, Math.min(L.maxRows, square ? 7 : 5));
  const h = report.headline;
  const giant = Math.round(L.headline * (square ? 2.9 : L.height === undefined ? 2.4 : 2.6));
  const figure =
    h.emphasis !== undefined
      ? box(
          { flexDirection: "column" },
          box({ fontSize: giant, fontWeight: 700, letterSpacing: -giant * 0.055, lineHeight: 0.86, color: ctx.p.accent }, h.emphasis),
          box({ fontSize: Math.round(giant * 0.24), fontWeight: 600, letterSpacing: -1, color: ink, marginTop: giant * 0.08 }, h.text.slice(h.emphasis.length).trim()),
        )
      : box({ fontSize: Math.round(L.headline * 1.1), fontWeight: 700, letterSpacing: -2, lineHeight: 1, color: ink }, h.text);
  const list = box(
    { flexDirection: "column", flexGrow: 1, flexBasis: 0, minWidth: 0, borderTop: `2px solid ${ink}` },
    ...shown.map((r) =>
      box(
        { justifyContent: "space-between", alignItems: "baseline", gap: 16, padding: "12px 0", borderBottom: `1px solid ${p.border}`, fontSize: L.font, color: ink },
        box({ fontWeight: isSubject(ec, r) ? 700 : 400, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, `${r.variant.name}${r.isBaseline ? " — baseline" : ""}`),
        box({ fontFamily: "Mono", color: isSubject(ec, r) ? ink : p.muted, flexShrink: 0 }, formatTime(r.variant.mean)),
      ),
    ),
    box({ fontFamily: "Mono", fontSize: L.footer, color: p.muted, marginTop: 12 }, `${formatInterval(report.comparison)}${hidden > 0 ? ` · +${hidden} more` : ""}`),
  );
  return {
    main: box(
      { flexDirection: "column", flexGrow: 1 },
      box({ height: 8, backgroundColor: ctx.p.accent, marginBottom: 14 }),
      box(
        { justifyContent: "space-between", fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 2 },
        box({}, "FIG. 1 — BENCHMARK"),
        box({ fontFamily: "Inter", fontWeight: 600, letterSpacing: 0, color: ink, fontSize: L.footer + 2 }, clip(report.title, 50)),
      ),
      box({ flexGrow: 1, flexDirection: square ? "column" : "row", alignItems: square ? "stretch" : "flex-end", gap: L.pad * 0.8, paddingTop: L.pad * 0.6 }, box({ flexGrow: square ? 0 : 1.25, flexBasis: 0, flexDirection: "column", justifyContent: "flex-end" }, figure), list),
    ),
    footer: footer(ec, { text: p.muted, border: withAlpha(ink, 0.3), mark: ink, dot: ctx.p.accent }),
    hiddenRows: hidden,
    background: { backgroundColor: paper },
  };
};

/** 8-bit: bars built from square blocks, a dotted screen and a hard drop shadow on the headline. */
const pixelStyle: StyleFn = (ctx) => {
  const { report, p, L } = ctx;
  const { shown, hidden } = pickRows(report, L.maxRows);
  const slowest = Math.max(...report.rows.map((r) => r.variant.mean));
  const cols = columns(ctx);
  const blocks = 24;
  const g = 4;
  const size = Math.min(Math.round(L.row * 0.7), Math.floor((L.width - 2 * L.pad - cols.name - cols.value - (blocks - 1) * g) / blocks));
  const row = (r: Row) => {
    const on = Math.max(1, Math.round((r.variant.mean / slowest) * blocks));
    const color = isSubject(ctx, r) ? p.accent : withAlpha(p.fg, r.isBaseline ? 0.6 : 0.35);
    return box(
      { alignItems: "center", height: L.row },
      nameCell(ctx, r, cols.name),
      box({ flexGrow: 1, gap: g }, ...Array.from({ length: blocks }, (_, i) => box({ width: size, height: size, backgroundColor: i < on ? color : withAlpha(p.fg, 0.07) }))),
      valueCell(ctx, cols.value, isSubject(ctx, r) ? p.fg : p.muted, formatTime(r.variant.mean)),
    );
  };
  const big = Math.round(L.headline * 0.78);
  return {
    main: box(
      { flexDirection: "column" },
      box({ alignItems: "center", gap: 14, fontFamily: "Mono", fontSize: L.footer, color: p.muted, letterSpacing: 2 }, box({ width: 12, height: 12, backgroundColor: p.accent }), `BENCHMARK  ·  ${clip(report.title, 60).toUpperCase()}`),
      gap(L.pad * 0.5),
      box({ fontFamily: "Mono", fontWeight: 500, fontSize: big, letterSpacing: -1, lineHeight: 1, color: p.fg, textShadow: `5px 5px 0 ${withAlpha(p.accent, 0.55)}` }, report.headline.text.toUpperCase()),
      box({ fontFamily: "Mono", fontSize: L.sub * 0.9, color: p.muted, marginTop: 14 }, clip(`${report.subject.name} vs ${report.baseline.name} · ${formatInterval(report.comparison)}`, 90)),
      gap(L.pad * 0.6),
      box({ flexDirection: "column", gap: L.rowGap }, ...shown.map(row), ...(hidden > 0 ? [moreNote(ctx, hidden, p.muted)] : [])),
    ),
    footer: footer(ctx, { text: p.muted, border: p.border, mark: p.fg, dot: p.accent }),
    hiddenRows: hidden,
    background: { backgroundColor: p.bg, backgroundImage: `radial-gradient(${withAlpha(p.fg, isDark(p) ? 0.09 : 0.12)} 1.5px, transparent 1.5px)`, backgroundSize: "18px 18px" },
  };
};

/** A frosted panel over soft color fields. */
const glassStyle: StyleFn = (ctx) => {
  const { p, L } = ctx;
  const dark = isDark(p);
  const { node, hiddenRows } = bars(ctx, { track: dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.6)" });
  return {
    main: box(
      {
        flexDirection: "column",
        padding: L.pad * 0.6,
        borderRadius: 30,
        backgroundColor: dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.55)",
        border: `1px solid ${dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.9)"}`,
        boxShadow: dark ? "0 30px 70px rgba(0,0,0,0.45)" : "0 30px 70px rgba(15,23,42,0.14)",
      },
      header(ctx),
      gap(L.pad * 0.4),
      headline(ctx, Math.round(L.headline * 0.85)),
      subline(ctx),
      gap(L.pad * 0.5),
      node,
    ),
    footer: footer(ctx),
    hiddenRows,
    background: {
      backgroundColor: p.bg,
      backgroundImage: [
        `radial-gradient(circle at 12% 18%, ${withAlpha(p.accent, 0.5)} 0%, transparent 38%)`,
        `radial-gradient(circle at 88% 85%, ${withAlpha(shade(p.accent, -0.35), 0.55)} 0%, transparent 42%)`,
        `radial-gradient(circle at 75% 8%, ${withAlpha(shade(p.accent, 0.45), 0.35)} 0%, transparent 32%)`,
      ].join(", "),
    },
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

