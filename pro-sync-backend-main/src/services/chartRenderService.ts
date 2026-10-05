import logger from "../utils/logger";

/**
 * Server-side chart rendering.
 *
 * Two reasons this exists rather than reusing the frontend charts:
 *
 *  1. Recharts is browser-only, so email digests have never been able to contain
 *     a chart at all.
 *  2. A generative image model asked to "draw a bar chart of Q3 errors" produces
 *     plausible axes with invented numbers. Every data-bearing visual in this app
 *     is rendered HERE, from real query results, so the figures are the figures.
 *
 * SVG is built by hand — no charting dependency, no native modules, deterministic
 * output. PNG conversion goes through Playwright (already a dependency) and is
 * only needed for email, since many clients won't render inline SVG.
 */

export type ChartType = "bar" | "line" | "pie" | "horizontalBar";

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

export interface ChartSpec {
  type: ChartType;
  title?: string;
  /** Rows keyed by `xKey` plus one field per series. */
  data: Array<Record<string, any>>;
  xKey: string;
  series: ChartSeries[];
  width?: number;
  height?: number;
  /** Provenance, rendered as a footnote so a reader can verify the numbers. */
  sourceNote?: string;
}

/**
 * Accessible categorical palette — distinguishable in both light and dark mail
 * clients, and still separable under the common forms of colour blindness.
 */
const PALETTE = [
  "#3b82f6", "#f59e0b", "#10b981", "#ef4444",
  "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16",
];

const esc = (s: any): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Compact axis labels: 1500 → 1.5k. */
const fmtNumber = (n: number): string => {
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
};

/** "Nice" axis maximum so gridlines land on round numbers. */
const niceMax = (max: number): number => {
  if (max <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const normalised = max / magnitude;
  const step = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10;
  return step * magnitude;
};

const MARGIN = { top: 48, right: 24, bottom: 64, left: 56 };

/**
 * Render a chart spec to a standalone SVG string.
 *
 * Returns a readable "no data" card rather than an empty frame when there is
 * nothing to plot — a blank chart looks like a rendering bug.
 */
export const buildChartSvg = (spec: ChartSpec): string => {
  const width = spec.width ?? 720;
  const height = spec.height ?? 380;
  const rows = Array.isArray(spec.data) ? spec.data : [];

  if (rows.length === 0 || spec.series.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="120" viewBox="0 0 ${width} 120">
      <rect width="100%" height="100%" fill="#f8fafc" rx="8"/>
      <text x="${width / 2}" y="64" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#64748b">
        No data for this period
      </text>
    </svg>`;
  }

  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = height - MARGIN.top - MARGIN.bottom;

  const colourFor = (i: number, s: ChartSeries) => s.color || PALETTE[i % PALETTE.length];
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, -apple-system, sans-serif">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`
  );

  if (spec.title) {
    parts.push(
      `<text x="${MARGIN.left}" y="26" font-size="15" font-weight="600" fill="#0f172a">${esc(spec.title)}</text>`
    );
  }

  // Legend — only when more than one series, otherwise it is noise.
  if (spec.series.length > 1) {
    let lx = MARGIN.left;
    spec.series.forEach((s, i) => {
      parts.push(
        `<rect x="${lx}" y="${height - 22}" width="10" height="10" rx="2" fill="${colourFor(i, s)}"/>`,
        `<text x="${lx + 15}" y="${height - 13}" font-size="11" fill="#475569">${esc(s.label)}</text>`
      );
      lx += 22 + s.label.length * 6.2;
    });
  }

  if (spec.type === "pie") {
    const key = spec.series[0].key;
    const total = rows.reduce((sum, r) => sum + (Number(r[key]) || 0), 0);
    const cx = width / 2;
    const cy = MARGIN.top + plotH / 2;
    const radius = Math.min(plotW, plotH) / 2 - 8;

    if (total <= 0) {
      parts.push(
        `<text x="${cx}" y="${cy}" text-anchor="middle" font-size="13" fill="#64748b">All values are zero</text>`
      );
    } else {
      let angle = -Math.PI / 2;
      rows.forEach((row, i) => {
        const value = Number(row[key]) || 0;
        const slice = (value / total) * Math.PI * 2;
        const end = angle + slice;

        const x1 = cx + radius * Math.cos(angle);
        const y1 = cy + radius * Math.sin(angle);
        const x2 = cx + radius * Math.cos(end);
        const y2 = cy + radius * Math.sin(end);
        const largeArc = slice > Math.PI ? 1 : 0;

        parts.push(
          `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${PALETTE[i % PALETTE.length]}" stroke="#ffffff" stroke-width="2"/>`
        );

        // Only label slices with room for text.
        if (slice > 0.25) {
          const mid = angle + slice / 2;
          const lx = cx + radius * 0.65 * Math.cos(mid);
          const ly = cy + radius * 0.65 * Math.sin(mid);
          parts.push(
            `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="middle" font-size="11" font-weight="600" fill="#ffffff">${Math.round((value / total) * 100)}%</text>`
          );
        }
        angle = end;
      });

      // Category names beside the pie.
      rows.slice(0, 8).forEach((row, i) => {
        const y = MARGIN.top + 8 + i * 16;
        parts.push(
          `<rect x="${width - 150}" y="${y - 8}" width="9" height="9" rx="2" fill="${PALETTE[i % PALETTE.length]}"/>`,
          `<text x="${width - 136}" y="${y}" font-size="11" fill="#475569">${esc(String(row[spec.xKey]).slice(0, 18))}</text>`
        );
      });
    }
  } else {
    // Shared cartesian scaffolding for bar / horizontalBar / line.
    const maxValue = niceMax(
      Math.max(
        ...rows.flatMap((r) => spec.series.map((s) => Number(r[s.key]) || 0)),
        0
      )
    );

    const horizontal = spec.type === "horizontalBar";
    const GRID_LINES = 4;

    for (let g = 0; g <= GRID_LINES; g++) {
      const ratio = g / GRID_LINES;
      if (horizontal) {
        const x = MARGIN.left + plotW * ratio;
        parts.push(
          `<line x1="${x}" y1="${MARGIN.top}" x2="${x}" y2="${MARGIN.top + plotH}" stroke="#e2e8f0" stroke-width="1"/>`,
          `<text x="${x}" y="${MARGIN.top + plotH + 16}" text-anchor="middle" font-size="10" fill="#94a3b8">${fmtNumber(maxValue * ratio)}</text>`
        );
      } else {
        const y = MARGIN.top + plotH - plotH * ratio;
        parts.push(
          `<line x1="${MARGIN.left}" y1="${y}" x2="${MARGIN.left + plotW}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>`,
          `<text x="${MARGIN.left - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${fmtNumber(maxValue * ratio)}</text>`
        );
      }
    }

    const slot = (horizontal ? plotH : plotW) / rows.length;

    if (spec.type === "line") {
      spec.series.forEach((s, si) => {
        const points = rows.map((row, i) => {
          const value = Number(row[s.key]) || 0;
          const x = MARGIN.left + slot * i + slot / 2;
          const y = MARGIN.top + plotH - (value / maxValue) * plotH;
          return `${x.toFixed(2)},${y.toFixed(2)}`;
        });
        parts.push(
          `<polyline points="${points.join(" ")}" fill="none" stroke="${colourFor(si, s)}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
        );
        points.forEach((p) => {
          const [x, y] = p.split(",");
          parts.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="${colourFor(si, s)}"/>`);
        });
      });
    } else {
      const barGroupW = slot * 0.7;
      const barW = barGroupW / spec.series.length;

      rows.forEach((row, i) => {
        spec.series.forEach((s, si) => {
          const value = Number(row[s.key]) || 0;
          const ratio = maxValue > 0 ? value / maxValue : 0;

          if (horizontal) {
            const y = MARGIN.top + slot * i + (slot - barGroupW) / 2 + barW * si;
            const w = ratio * plotW;
            parts.push(
              `<rect x="${MARGIN.left}" y="${y.toFixed(2)}" width="${Math.max(w, 0).toFixed(2)}" height="${(barW * 0.85).toFixed(2)}" fill="${colourFor(si, s)}" rx="2"/>`
            );
          } else {
            const x = MARGIN.left + slot * i + (slot - barGroupW) / 2 + barW * si;
            const h = ratio * plotH;
            parts.push(
              `<rect x="${x.toFixed(2)}" y="${(MARGIN.top + plotH - h).toFixed(2)}" width="${(barW * 0.85).toFixed(2)}" height="${Math.max(h, 0).toFixed(2)}" fill="${colourFor(si, s)}" rx="2"/>`
            );
          }
        });
      });
    }

    // Category labels. Rotated when crowded, so they stay legible.
    const rotate = !horizontal && rows.length > 6;
    rows.forEach((row, i) => {
      const label = esc(String(row[spec.xKey] ?? "").slice(0, 16));
      if (horizontal) {
        const y = MARGIN.top + slot * i + slot / 2 + 4;
        parts.push(
          `<text x="${MARGIN.left - 8}" y="${y.toFixed(2)}" text-anchor="end" font-size="10" fill="#475569">${label}</text>`
        );
      } else {
        const x = MARGIN.left + slot * i + slot / 2;
        const y = MARGIN.top + plotH + 16;
        parts.push(
          rotate
            ? `<text x="${x.toFixed(2)}" y="${y}" text-anchor="end" font-size="10" fill="#475569" transform="rotate(-40 ${x.toFixed(2)} ${y})">${label}</text>`
            : `<text x="${x.toFixed(2)}" y="${y}" text-anchor="middle" font-size="10" fill="#475569">${label}</text>`
        );
      }
    });
  }

  if (spec.sourceNote) {
    parts.push(
      `<text x="${width - MARGIN.right}" y="16" text-anchor="end" font-size="9" fill="#94a3b8">${esc(spec.sourceNote)}</text>`
    );
  }

  parts.push(`</svg>`);
  return parts.join("\n");
};

/**
 * Rasterise a chart to PNG for email.
 *
 * Playwright is imported lazily: it is a heavy module and most requests never
 * need a raster, so loading it at startup would slow every boot for nothing.
 * Callers should treat a null result as "send without the chart" rather than
 * failing the whole digest — a missing image is not worth losing the email over.
 */
/**
 * Shared headless browser.
 *
 * Launching Chromium per chart dominated render time. Measured on this repo:
 * first chart 2343ms, subsequent charts 379ms once the browser is reused — so a
 * digest with several charts was paying that overhead again for every one, and
 * a cold first launch is slower still.
 *
 * One instance is kept alive and closed after a period of inactivity, so a burst
 * of renders pays the launch cost once and an idle server doesn't hold a browser
 * process forever.
 */
const BROWSER_IDLE_MS = 60 * 1000;

let sharedBrowser: any = null;
let launching: Promise<any> | null = null;
let idleTimer: NodeJS.Timeout | null = null;

const releaseBrowserLater = () => {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    const browser = sharedBrowser;
    sharedBrowser = null;
    idleTimer = null;
    if (browser) {
      await browser.close().catch(() => { /* already gone */ });
      logger.info("[chartRender] Idle — headless browser closed");
    }
  }, BROWSER_IDLE_MS);
  // Never hold the process open just for the cleanup timer.
  idleTimer.unref?.();
};

const getBrowser = async (): Promise<any> => {
  if (sharedBrowser?.isConnected?.()) return sharedBrowser;
  // Concurrent callers share one launch rather than racing to start several.
  if (launching) return launching;

  launching = (async () => {
    const { chromium } = await import("playwright");
    const started = Date.now();
    sharedBrowser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    logger.info(`[chartRender] Headless browser launched in ${Date.now() - started}ms`);
    return sharedBrowser;
  })();

  try {
    return await launching;
  } finally {
    launching = null;
  }
};

/**
 * Render a full HTML document to an A4 PDF with the same shared headless
 * browser (used for HR letters). Returns null if the browser is unavailable.
 */
export const renderHtmlPdf = async (html: string): Promise<Buffer | null> => {
  let page: any = null;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle", timeout: 20000 });
    const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" } });
    return Buffer.from(pdf);
  } catch (err: any) {
    logger.error(`[chartRender] PDF render failed: ${err?.message || err}`);
    return null;
  } finally {
    if (page) await page.close().catch(() => undefined);
    releaseBrowserLater();
  }
};

export const renderChartPng = async (spec: ChartSpec): Promise<Buffer | null> => {
  let page: any = null;
  try {
    const browser = await getBrowser();

    const width = spec.width ?? 720;
    const height = spec.height ?? 380;
    page = await browser.newPage({
      viewport: { width, height },
      // 2x so charts stay sharp on high-DPI screens and in print.
      deviceScaleFactor: 2,
    });

    await page.setContent(
      `<!DOCTYPE html><html><body style="margin:0;background:#fff">${buildChartSvg(spec)}</body></html>`,
      { waitUntil: "load" }
    );

    return await page.screenshot({ type: "png", clip: { x: 0, y: 0, width, height } });
  } catch (error: any) {
    logger.error(`[chartRender] PNG rendering failed: ${error?.message}`);
    // A crashed browser must not poison every later render, so drop the handle
    // and let the next call launch a fresh one.
    sharedBrowser = null;
    return null;
  } finally {
    // Close the page but keep the browser — the page is the cheap part.
    if (page) await page.close().catch(() => { /* already gone */ });
    releaseBrowserLater();
  }
};

/** Close the shared browser now. For graceful shutdown. */
export const closeChartBrowser = async (): Promise<void> => {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  const browser = sharedBrowser;
  sharedBrowser = null;
  if (browser) await browser.close().catch(() => { /* already gone */ });
};

/** Inline data URI, for embedding directly in digest HTML. */
export const renderChartDataUri = async (spec: ChartSpec): Promise<string | null> => {
  const png = await renderChartPng(spec);
  return png ? `data:image/png;base64,${png.toString("base64")}` : null;
};

export default { buildChartSvg, renderChartPng, renderChartDataUri, closeChartBrowser };
