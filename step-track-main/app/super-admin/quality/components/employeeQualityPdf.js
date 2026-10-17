/**
 * Employee Quality report — PDF (A4 portrait, vector only, no screenshots).
 *
 *   buildEmployeeQualityPdf(jsPDF, report, opts) → jsPDF document
 *
 * `report` is the JSON from POST /quality/employees/report (same numbers as the
 * cards and the Excel). Text is kept to the built-in font's character set (no emojis),
 * so nothing prints as garbage.
 */

const BRAND = [79, 70, 229];
const INK = [17, 24, 39];
const MUTED = [107, 114, 128];
const LINE = [229, 231, 235];
const GOOD = [5, 150, 105];
const BAD = [220, 38, 38];
const SOFT = [243, 244, 246];
const PALETTE = [[79, 70, 229], [14, 165, 233], [16, 185, 129], [245, 158, 11], [236, 72, 153], [139, 92, 246], [20, 184, 166], [239, 68, 68]];

const PAGE_W = 210, PAGE_H = 297, M = 14;
const CONTENT_W = PAGE_W - M * 2;

/** Built-in fonts only cover Latin-1; map common symbols and drop the rest. */
export function safe(text) {
    return String(text ?? "")
        .replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/→/g, "->").replace(/[▲▴↑]/g, "+").replace(/[▼▾↓]/g, "-")
        .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
const val = (v, unit) => (v === null || v === undefined ? "-" : `${v}${unit === "%" ? "%" : unit === "h" ? "h" : ""}`);
const r1 = (n) => Math.round(n * 10) / 10;

export function buildEmployeeQualityPdf(JsPDF, report, opts = {}) {
    const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const people = report.employees || [];
    const team = report.team || {};
    const prevTeam = report.previousTeam || null;
    const metrics = report.metrics || [];
    const M_ = Object.fromEntries(metrics.map((m) => [m.key, m]));
    const compareTeam = opts.compareTeam !== false;
    const comparePrev = !!opts.comparePrevious && !!report.previousRange;
    const sideBySide = opts.sideBySide !== false && people.length > 1;
    const period = `${fmtDate(report.range?.from)} - ${fmtDate(report.range?.to)}`;
    const prevPeriod = report.previousRange ? `${fmtDate(report.previousRange.from)} - ${fmtDate(report.previousRange.to)}` : "";
    let y = M;

    // ── primitives ──
    const text = (s, x, yy, o = {}) => {
        pdf.setFont("helvetica", o.bold ? "bold" : o.italic ? "italic" : "normal");
        pdf.setFontSize(o.size || 9);
        pdf.setTextColor(...(o.color || INK));
        pdf.text(safe(s), x, yy, { align: o.align || "left", maxWidth: o.maxWidth });
    };
    const fit = (s, w, size) => { pdf.setFontSize(size || 9); let t = safe(s); while (t.length > 1 && pdf.getTextWidth(t) > w) t = t.slice(0, -2) + "."; return t; };
    const rect = (x, yy, w, h, fill, r = 0) => { pdf.setFillColor(...fill); r ? pdf.roundedRect(x, yy, w, h, r, r, "F") : pdf.rect(x, yy, w, h, "F"); };
    const ensure = (h) => { if (y + h > PAGE_H - 18) { pdf.addPage(); pageHeader(); } };
    const pageHeader = () => {
        rect(0, 0, PAGE_W, 10, BRAND);
        text("Employee Quality Report", M, 6.6, { bold: true, color: [255, 255, 255], size: 9 });
        text(period, PAGE_W - M, 6.6, { color: [255, 255, 255], size: 8, align: "right" });
        y = 18;
    };
    const section = (title, sub) => {
        ensure(14);
        text(title, M, y, { bold: true, size: 13, color: BRAND });
        if (sub) text(sub, M, y + 5, { size: 8, color: MUTED });
        y += sub ? 10 : 7;
    };
    /** Delta text with colour: good/bad by metric direction. */
    const delta = (v, base, better) => {
        if (typeof v !== "number" || typeof base !== "number") return null;
        const d = r1(v - base);
        if (d === 0) return { s: "0", color: MUTED };
        const good = better === "high" ? d > 0 : d < 0;
        return { s: `${d > 0 ? "+" : ""}${d}`, color: good ? GOOD : BAD };
    };
    /** Simple table with header, zebra rows and automatic page breaks. */
    const table = (cols, rows, o = {}) => {
        const rowH = o.rowH || 6.5;
        const drawHead = () => {
            rect(M, y, CONTENT_W, rowH + 0.5, BRAND);
            let x = M;
            for (const c of cols) { text(fit(c.label, c.w - 2, 7.5), c.align === "right" ? x + c.w - 1.5 : x + 1.5, y + 4.4, { bold: true, color: [255, 255, 255], size: 7.5, align: c.align || "left" }); x += c.w; }
            y += rowH + 0.5;
        };
        ensure(rowH * 3);
        drawHead();
        rows.forEach((row, i) => {
            if (y + rowH > PAGE_H - 18) { pdf.addPage(); pageHeader(); drawHead(); }
            if (row.__fill) rect(M, y, CONTENT_W, rowH, row.__fill);
            else if (i % 2) rect(M, y, CONTENT_W, rowH, [249, 250, 251]);
            let x = M;
            for (const c of cols) {
                const cell = row[c.key];
                const v = cell && typeof cell === "object" && "s" in cell ? cell : { s: cell };
                text(fit(v.s ?? "", c.w - 2, 7.5), c.align === "right" ? x + c.w - 1.5 : x + 1.5, y + 4.4, { size: 7.5, color: v.color || INK, bold: v.bold || row.__bold });
                x += c.w;
            }
            y += rowH;
        });
        pdf.setDrawColor(...LINE); pdf.line(M, y, M + CONTENT_W, y);
        y += 4;
    };
    /** Horizontal bar chart: one bar per person + dashed team line. */
    const barChart = (title, metricKey, x0, y0, w, h) => {
        const m = M_[metricKey] || { label: title, better: "high" };
        text(title, x0, y0, { bold: true, size: 9 });
        text(m.better === "high" ? "higher is better" : "lower is better", x0 + w, y0, { size: 6.5, color: MUTED, align: "right" });
        const vals = people.map((p) => (typeof p[metricKey] === "number" ? p[metricKey] : 0));
        const tv = typeof team[metricKey] === "number" ? team[metricKey] : null;
        const max = Math.max(1, ...vals, tv || 0);
        const labelW = 30, barX = x0 + labelW, barW = w - labelW - 12;
        const rowH = Math.min(7, (h - 6) / Math.max(1, people.length));
        const bestV = m.better === "high" ? Math.max(...vals) : Math.min(...vals);
        people.forEach((p, i) => {
            const yy = y0 + 4 + i * rowH;
            text(fit(p.name, labelW - 2, 7), x0, yy + rowH * 0.65, { size: 7, color: MUTED });
            const bw = (vals[i] / max) * barW;
            rect(barX, yy + 1, Math.max(0.6, bw), rowH - 2, vals[i] === bestV && people.length > 1 ? GOOD : PALETTE[i % PALETTE.length], 0.8);
            text(val(p[metricKey], m.unit), barX + bw + 1.5, yy + rowH * 0.65, { size: 7, bold: vals[i] === bestV && people.length > 1 });
        });
        if (tv !== null && compareTeam) {
            const tx = barX + (tv / max) * barW;
            pdf.setDrawColor(...BAD); pdf.setLineDashPattern([1, 1], 0);
            pdf.line(tx, y0 + 3, tx, y0 + 4 + people.length * rowH);
            pdf.setLineDashPattern([], 0);
            text(`team ${val(tv, m.unit)}`, tx, y0 + 6 + people.length * rowH, { size: 6.5, color: BAD, align: "center" });
        }
    };
    /** KPI tile with optional vs-team / vs-previous lines. */
    const tile = (x, yy, w, h, label, value, unit, better, teamV, prevV) => {
        rect(x, yy, w, h, SOFT, 2);
        text(label.toUpperCase(), x + 3, yy + 5, { size: 6.5, color: MUTED, bold: true });
        text(val(value, unit), x + 3, yy + 12.5, { size: 15, bold: true });
        let ly = yy + 17.5;
        if (compareTeam && teamV !== undefined) { const d = delta(value, teamV, better); if (d) { text(`${d.s} vs team`, x + 3, ly, { size: 6.8, color: d.color }); ly += 3.6; } }
        if (comparePrev && prevV !== undefined) { const d = delta(value, prevV, better); if (d) text(`${d.s} vs previous`, x + 3, ly, { size: 6.8, color: d.color }); }
    };

    // ── Cover ──
    rect(0, 0, PAGE_W, 62, BRAND);
    text("Employee Quality Report", M, 24, { bold: true, size: 24, color: [255, 255, 255] });
    text(sideBySide ? "Comparison of selected employees" : people.length === 1 ? people[0].name : "Selected employees", M, 33, { size: 12, color: [224, 231, 255] });
    text(`Period: ${period}${comparePrev ? `   |   compared with ${prevPeriod}` : ""}`, M, 44, { size: 9, color: [255, 255, 255] });
    text(`Generated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}${opts.generatedBy ? ` by ${opts.generatedBy}` : ""}`, M, 50, { size: 8, color: [224, 231, 255] });
    y = 72;
    text("Employees in this report", M, y, { bold: true, size: 10 }); y += 5;
    let cx = M;
    people.forEach((p, i) => {
        const label = fit(`${p.name}${p.designation ? ` - ${p.designation}` : ""}`, 80, 8);
        const w = Math.min(90, pdf.getTextWidth(label) + 10);
        if (cx + w > M + CONTENT_W) { cx = M; y += 8; }
        rect(cx, y, w, 6.5, SOFT, 3);
        pdf.setFillColor(...PALETTE[i % PALETTE.length]); pdf.circle(cx + 3.5, y + 3.25, 1.4, "F");
        text(label, cx + 6.5, y + 4.4, { size: 8 });
        cx += w + 2.5;
    });
    y += 14;
    text(`Team averages${prevTeam && comparePrev ? " (vs previous period)" : ""}`, M, y, { bold: true, size: 10 });
    text(`${team.count || 0} people with work in the period`, M + CONTENT_W, y, { size: 7.5, color: MUTED, align: "right" });
    y += 4;
    const coverKpis = ["score", "totalHours", "tasksCompleted", "errorsPer10Tasks", "onTimeRate"];
    const tw = (CONTENT_W - 4 * 3) / 5;
    coverKpis.forEach((k, i) => {
        const m = M_[k] || { label: k, better: "high" };
        rect(M + i * (tw + 3), y, tw, 24, SOFT, 2);
        text(m.label.toUpperCase(), M + i * (tw + 3) + 3, y + 5, { size: 6.5, color: MUTED, bold: true });
        text(val(team[k], m.unit), M + i * (tw + 3) + 3, y + 13, { size: 14, bold: true });
        if (prevTeam && comparePrev) { const d = delta(team[k], prevTeam[k], m.better); if (d) text(`${d.s} vs previous`, M + i * (tw + 3) + 3, y + 19, { size: 6.8, color: d.color }); }
    });
    y += 32;

    // ── Comparison ──
    if (sideBySide) {
        pdf.addPage(); pageHeader();
        section("Side-by-side comparison", `Ranked by score. Green = better, red = worse${compareTeam ? "; last row is the team average" : ""}.`);
        const keys = ["score", "tasksWorked", "tasksCompleted", "totalHours", "qcHours", "errors", "errorsPer10Tasks", "onTimeRate"];
        const best = {};
        for (const k of keys) { const m = M_[k]; const v = people.map((p) => p[k]).filter((x) => typeof x === "number"); if (v.length && m) best[k] = m.better === "high" ? Math.max(...v) : Math.min(...v); }
        const cols = [{ key: "rank", label: "#", w: 7 }, { key: "name", label: "Employee", w: 43 }, ...keys.map((k) => ({ key: k, label: M_[k]?.label || k, w: (CONTENT_W - 50) / keys.length, align: "right" }))];
        const sorted = [...people].sort((a, b) => (b.score || 0) - (a.score || 0));
        const rows = sorted.map((p, i) => {
            const r = { rank: String(i + 1), name: p.name };
            for (const k of keys) {
                const m = M_[k] || {};
                const d = compareTeam ? delta(p[k], team[k], m.better) : null;
                r[k] = { s: val(p[k], m.unit), color: d && d.s !== "0" ? d.color : INK, bold: p[k] === best[k] };
            }
            return r;
        });
        if (compareTeam) { const tr = { rank: "", name: "Team average", __fill: SOFT, __bold: true }; for (const k of keys) tr[k] = val(team[k], M_[k]?.unit); rows.push(tr); }
        table(cols, rows);

        if (comparePrev) {
            section("Change vs previous period", prevPeriod);
            const pk = ["score", "totalHours", "tasksCompleted", "errorsPer10Tasks", "onTimeRate"];
            const pc = [{ key: "name", label: "Employee", w: 46 }, ...pk.map((k) => ({ key: k, label: `${M_[k]?.label || k} (now / before)`, w: (CONTENT_W - 46) / pk.length, align: "right" }))];
            table(pc, sorted.map((p) => {
                const r = { name: p.name };
                for (const k of pk) { const m = M_[k] || {}; const d = delta(p[k], p.previous?.[k], m.better); r[k] = { s: `${val(p[k], m.unit)} / ${val(p.previous?.[k], m.unit)}${d ? `  (${d.s})` : ""}`, color: d?.color || INK }; }
                return r;
            }));
        }

        // Charts: 2 per row
        section("Metric charts", compareTeam ? "Dashed red line = team average. Green bar = best in the group." : "Green bar = best in the group.");
        const charts = [["Score", "score"], ["Total hours", "totalHours"], ["Tasks completed", "tasksCompleted"], ["Errors per 10 tasks", "errorsPer10Tasks"], ["On-time %", "onTimeRate"], ["QC hours", "qcHours"]];
        const cw = (CONTENT_W - 8) / 2;
        const ch = Math.max(26, 10 + people.length * 6.5);
        for (let i = 0; i < charts.length; i += 2) {
            ensure(ch + 6);
            barChart(charts[i][0], charts[i][1], M, y, cw, ch);
            if (charts[i + 1]) barChart(charts[i + 1][0], charts[i + 1][1], M + cw + 8, y, cw, ch);
            y += ch + 8;
        }

        // Best in group
        ensure(30);
        section("Best in group");
        for (const k of ["score", "tasksCompleted", "totalHours", "errorsPer10Tasks", "onTimeRate"]) {
            const m = M_[k]; if (!m) continue;
            const withV = people.filter((p) => typeof p[k] === "number");
            if (!withV.length) continue;
            const b = [...withV].sort((a, c) => (m.better === "high" ? c[k] - a[k] : a[k] - c[k]))[0];
            ensure(6);
            text(`- ${m.label}: ${b.name} (${val(b[k], m.unit)})`, M + 2, y, { size: 9 });
            y += 5.5;
        }
    }

    // ── One page per employee ──
    people.forEach((p, idx) => {
        pdf.addPage(); pageHeader();
        const color = PALETTE[idx % PALETTE.length];
        pdf.setFillColor(...color); pdf.circle(M + 7, y + 5, 7, "F");
        text(safe(p.initials || p.name?.slice(0, 2) || "").slice(0, 3), M + 7, y + 7, { bold: true, size: 9, color: [255, 255, 255], align: "center" });
        text(p.name, M + 17, y + 4, { bold: true, size: 15 });
        text(`${p.designation || ""}${sideBySide && p.ranks?.score ? `   |   rank #${p.ranks.score} of ${people.length} by score` : ""}`, M + 17, y + 10, { size: 8.5, color: MUTED });
        y += 18;

        const kp = [["score", "Score"], ["tasksWorked", "Tasks worked"], ["tasksCompleted", "Completed"], ["totalHours", "Total hours"], ["qcHours", "QC hours"], ["errors", "Errors"], ["errorsPer10Tasks", "Errors / 10 tasks"], ["onTimeRate", "On-time %"]];
        const w4 = (CONTENT_W - 9) / 4, th = 26;
        kp.forEach(([k, label], i) => {
            const m = M_[k] || { better: "high" };
            tile(M + (i % 4) * (w4 + 3), y + Math.floor(i / 4) * (th + 3), w4, th, label, p[k], m.unit, m.better, team[k], p.previous ? p.previous[k] : undefined);
        });
        y += 2 * (th + 3) + 4;

        // Highlights & watch items (simple, explainable rules)
        const hi = [], watch = [];
        if (typeof p.errorsPer10Tasks === "number" && typeof team.errorsPer10Tasks === "number") {
            if (p.tasksWorked >= 3 && p.errors === 0) hi.push("No errors recorded in the period.");
            else if (p.errorsPer10Tasks <= team.errorsPer10Tasks * 0.75) hi.push(`Error rate well below the team (${p.errorsPer10Tasks} vs ${team.errorsPer10Tasks} per 10 tasks).`);
            else if (p.errorsPer10Tasks > team.errorsPer10Tasks * 1.25 && p.errors > 0) watch.push(`Error rate above the team (${p.errorsPer10Tasks} vs ${team.errorsPer10Tasks} per 10 tasks).`);
        }
        if (typeof p.onTimeRate === "number") { if (p.onTimeRate >= 90) hi.push(`Delivers on time (${p.onTimeRate}%).`); else if (p.onTimeRate < 80) watch.push(`On-time delivery ${p.onTimeRate}% (target 80%+).`); }
        if (typeof team.totalHours === "number" && team.totalHours > 0) { if (p.totalHours >= team.totalHours * 1.25) hi.push(`High output: ${p.totalHours}h vs team ${team.totalHours}h.`); else if (p.totalHours < team.totalHours * 0.5) watch.push(`Low logged hours: ${p.totalHours}h vs team ${team.totalHours}h.`); }
        if (p.errorsOpen > 0) watch.push(`${p.errorsOpen} error(s) not yet rectified.`);
        if (comparePrev && p.previous && typeof p.previous.score === "number") { const d = p.score - p.previous.score; if (d >= 5) hi.push(`Score up ${d} points vs the previous period.`); else if (d <= -5) watch.push(`Score down ${Math.abs(d)} points vs the previous period.`); }
        const colW = (CONTENT_W - 6) / 2;
        const box = (title, items, x, col) => {
            rect(x, y, colW, 6, col); text(title, x + 2, y + 4.2, { bold: true, size: 8.5, color: [255, 255, 255] });
            let yy = y + 10;
            (items.length ? items : ["Nothing to flag."]).slice(0, 5).forEach((s) => { const lines = pdf.splitTextToSize(safe(`- ${s}`), colW - 4); pdf.setFontSize(8); pdf.setTextColor(...INK); pdf.setFont("helvetica", "normal"); pdf.text(lines, x + 2, yy); yy += lines.length * 3.8 + 1; });
            return yy;
        };
        const h1 = box("Highlights", hi, M, GOOD), h2 = box("Watch items", watch, M + colW + 6, BAD);
        y = Math.max(h1, h2) + 3;

        // Weekly hours column chart
        if (p.weekly?.length) {
            ensure(42);
            text("Hours per week", M, y, { bold: true, size: 9.5 }); y += 3;
            const cH = 28, cW = CONTENT_W, n = p.weekly.length, bw = Math.min(14, (cW - 4) / n - 2);
            const max = Math.max(1, ...p.weekly.map((w) => w.hours));
            pdf.setDrawColor(...LINE); pdf.line(M, y + cH, M + cW, y + cH);
            p.weekly.forEach((w, i) => {
                const x = M + 2 + i * ((cW - 4) / n) + ((cW - 4) / n - bw) / 2;
                const hh = (w.hours / max) * (cH - 6);
                rect(x, y + cH - hh, bw, Math.max(0.3, hh), color, 0.8);
                text(String(w.hours), x + bw / 2, y + cH - hh - 1, { size: 6.5, align: "center" });
                text(new Date(w.week).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), x + bw / 2, y + cH + 3.5, { size: 6.2, color: MUTED, align: "center" });
            });
            y += cH + 8;
        }

        // Roles + difficulty side by side
        if ((p.roles || []).length || p.tasksWorked) {
            ensure(30);
            const startY = y;
            text("Roles", M, y, { bold: true, size: 9.5 }); y += 2;
            const half = (CONTENT_W - 6) / 2;
            (p.roles || []).slice(0, 6).forEach((r) => { y += 5; text(fit(r.role, half - 30, 8), M, y, { size: 8 }); text(`${r.count} task(s) | ${r.hours}h`, M + half, y, { size: 8, color: MUTED, align: "right" }); });
            const rolesEnd = y;
            y = startY;
            text("Difficulty", M + half + 6, y, { bold: true, size: 9.5 }); y += 2;
            const tot = Math.max(1, (p.difficulty?.Easy || 0) + (p.difficulty?.Moderate || 0) + (p.difficulty?.Complex || 0));
            [["Easy", [16, 185, 129]], ["Moderate", [245, 158, 11]], ["Complex", [239, 68, 68]]].forEach(([k, c]) => {
                y += 5;
                const n = p.difficulty?.[k] || 0;
                text(k, M + half + 6, y, { size: 8 });
                rect(M + half + 26, y - 2.6, (half - 34) * (n / tot), 3, c, 0.8);
                text(String(n), M + CONTENT_W, y, { size: 8, align: "right" });
            });
            y = Math.max(rolesEnd, y) + 6;
        }

        // Top error types
        if ((p.errorTypes || []).length) {
            section("Top error types");
            table([{ key: "code", label: "Code", w: 22 }, { key: "name", label: "Error", w: 104 }, { key: "cat", label: "Category", w: 38 }, { key: "n", label: "Count", w: 18, align: "right" }],
                p.errorTypes.slice(0, 8).map((e) => ({ code: e.code, name: e.name, cat: e.category, n: String(e.count) })));
        }
        if (opts.details !== false && (p.tasks || []).length) {
            section("Tasks in the period", `${p.tasks.length} task(s)`);
            table([
                { key: "proj", label: "Project", w: 62 }, { key: "role", label: "Role", w: 28 }, { key: "st", label: "Status", w: 22 },
                { key: "h", label: "Hours", w: 15, align: "right" }, { key: "q", label: "QC h", w: 14, align: "right" }, { key: "e", label: "Errors", w: 14, align: "right" }, { key: "ot", label: "On time", w: 27, align: "right" },
            ], p.tasks.slice(0, 60).map((t) => ({
                proj: `${t.projectNumber ? `${t.projectNumber} - ` : ""}${t.projectName}`, role: t.role, st: t.status, h: String(t.draftingHours), q: String(t.qcHours),
                e: t.errors ? { s: String(t.errors), color: BAD, bold: true } : "0",
                ot: t.onTime === null ? "-" : t.onTime ? { s: "Yes", color: GOOD } : { s: "No", color: BAD },
            })));
            if (p.tasks.length > 60) { text(`+ ${p.tasks.length - 60} more task(s) - see the Excel export for the full list.`, M, y, { size: 7.5, color: MUTED, italic: true }); y += 5; }
        }
    });

    // ── Definitions ──
    pdf.addPage(); pageHeader();
    section("How these numbers are calculated");
    const defs = [
        ["Period", "Only work logged on days inside the period (India time) is counted."],
        ["Tasks worked / completed", "Tasks where the employee logged hours in the period; completed = now Completed or Delivered."],
        ["Hours", "Drafting + QC hours logged in the period."],
        ["Errors", "Errors recorded against the employee in the period. Errors / 10 tasks = errors / tasks worked x 10."],
        ["On-time %", "Completed tasks delivered on or before the client due date / completed tasks with both dates."],
        ["Team average", "Average per person over everyone with work in the period."],
        ["Previous period", "Whole months -> the previous whole months; other ranges -> the same number of days just before."],
        ["Score", report.scoreFormula || ""],
    ];
    for (const [k, v] of defs) {
        const lines = pdf.splitTextToSize(safe(v), CONTENT_W - 42);
        ensure(lines.length * 4 + 3);
        text(k, M, y, { bold: true, size: 8.5 });
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(8.5); pdf.setTextColor(...INK); pdf.text(lines, M + 42, y);
        y += lines.length * 4 + 3;
    }

    // ── Footer on every page ──
    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
        pdf.setPage(i);
        pdf.setDrawColor(...LINE); pdf.line(M, PAGE_H - 12, PAGE_W - M, PAGE_H - 12);
        text("ProSync | Confidential - internal use", M, PAGE_H - 7, { size: 7, color: MUTED });
        text(`Page ${i} of ${pages}`, PAGE_W - M, PAGE_H - 7, { size: 7, color: MUTED, align: "right" });
    }
    return pdf;
}
