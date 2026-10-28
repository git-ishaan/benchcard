import { formatInterval, formatSpread, formatTime, relativeLabel, timeUnit } from "./format.js";
import type { Report } from "./report.js";

/**
 * A self-contained HTML snippet for docs sites and blogs: the card as inline, responsive SVG,
 * a caption, and the data as a real table inside <details>. No scripts, no external requests.
 */
export function renderHtml(report: Report, svg: string, opts: { width: number; rawUrl?: string | undefined }): string {
  const e = escapeHtml;
  // Make the inline SVG scale with its container while keeping its aspect ratio.
  const responsive = svg.replace(/^<svg([^>]*?)\swidth="[\d.]+"([^>]*?)\sheight="[\d.]+"/, '<svg$1$2 width="100%" style="height:auto;display:block"');
  const rows = report.rows
    .map((r) => {
      const v = r.variant;
      const rel = r.comparison ? relativeLabel(r.comparison) : "baseline";
      return `      <tr><th scope="row">${e(v.name)}</th><td>${formatTime(v.mean)}</td><td>${formatSpread(v.mean, v.stddev)} ${timeUnit(v.mean)}</td><td>${v.runs.toLocaleString("en-US")}</td><td>${e(rel)}</td></tr>`;
    })
    .join("\n");
  const method = [report.tool, report.runs, report.machine].map(e).join(" · ");
  const raw = opts.rawUrl ? ` · <a href="${e(opts.rawUrl)}">raw results</a>` : "";
  return `<!-- benchcard: ${e(report.headline.sentence)} -->
<figure class="benchcard" style="margin:0;max-width:${opts.width}px">
  ${responsive}
  <figcaption style="font:14px/1.5 system-ui,sans-serif;margin-top:8px">
    <strong>${e(report.headline.sentence)}</strong> (${e(formatInterval(report.comparison))})
  </figcaption>
  <details style="font:14px/1.5 system-ui,sans-serif;margin-top:4px">
    <summary>Benchmark data</summary>
    <table style="border-collapse:collapse;margin-top:8px">
      <thead><tr><th scope="col">Variant</th><th scope="col">Mean</th><th scope="col">± SD</th><th scope="col">Runs</th><th scope="col">vs ${e(report.baseline.name)}</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table>
    <p style="margin:8px 0 0;opacity:.75"><small>${method}${raw}</small></p>
  </details>
</figure>
`;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
