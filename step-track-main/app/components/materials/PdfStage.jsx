"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { ChevronUp, ChevronDown, ZoomIn, ZoomOut, RotateCw, Search, PanelLeft, MoveHorizontal, Scan, Loader2, AlertTriangle, X } from "lucide-react";
import { setupPdfWorker, Tool } from "./materialUtils";

setupPdfWorker(pdfjs);

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rxEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const GAP = 16;

/**
 * In-app PDF reader (Mozilla PDF.js via react-pdf).
 * Pages near the viewport are rendered; the rest are sized placeholders, so 200-page
 * data sheets stay fast. Search runs over the text layer and highlights every hit.
 */
export default function PdfStage({ url, startPage = 1 }) {
    const [doc, setDoc] = useState(null);
    const [num, setNum] = useState(0);
    const [aspect, setAspect] = useState(0.7727); // width / height (Letter until known)
    const [natW, setNatW] = useState(612);
    const [err, setErr] = useState(null);
    const [mode, setMode] = useState("width"); // width | page | zoom
    const [zoom, setZoom] = useState(1);
    const [rot, setRot] = useState(0);
    const [cur, setCur] = useState(1);
    const [pageInput, setPageInput] = useState("1");
    const [thumbs, setThumbs] = useState(typeof window !== "undefined" ? window.innerWidth >= 900 : true);
    const [box, setBox] = useState({ w: 800, h: 600 });
    const scroller = useRef(null);
    const pageEls = useRef({});

    // Search
    const [q, setQ] = useState("");
    const [showSearch, setShowSearch] = useState(false);
    const [texts, setTexts] = useState(null); // per-page text items
    const [hitIdx, setHitIdx] = useState(0);
    const searchRef = useRef(null);

    const options = useMemo(() => ({ disableAutoFetch: false, isEvalSupported: false }), []);

    useEffect(() => {
        const el = scroller.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const sideways = rot % 180 !== 0;
    const a = sideways ? 1 / aspect : aspect;
    const pageW = Math.max(120, Math.round(
        mode === "width" ? Math.min(box.w - 48, 1400)
            : mode === "page" ? Math.min(box.w - 48, (box.h - 32) * a)
                : (sideways ? natW / aspect : natW) * zoom * (96 / 72)
    ));
    const pageH = Math.round(pageW / a);
    const scalePct = Math.round((pageW / ((sideways ? natW / aspect : natW) * (96 / 72))) * 100);

    const onLoad = async (pdf) => {
        setDoc(pdf);
        setNum(pdf.numPages);
        try {
            const p = await pdf.getPage(1);
            const vp = p.getViewport({ scale: 1 });
            setAspect(vp.width / vp.height);
            setNatW(vp.width);
        } catch { /* keep defaults */ }
    };

    const scrollToPage = useCallback((p, smooth = true) => {
        const n = Math.min(Math.max(1, p), num || 1);
        const el = pageEls.current[n];
        if (el && scroller.current) scroller.current.scrollTo({ top: el.offsetTop - 12, behavior: smooth ? "smooth" : "auto" });
        setCur(n);
        setPageInput(String(n));
    }, [num]);

    // Jump to the requested start page once laid out.
    const jumped = useRef(false);
    useEffect(() => {
        if (!num || jumped.current) return;
        jumped.current = true;
        if (startPage > 1) setTimeout(() => scrollToPage(startPage, false), 50);
    }, [num, startPage, scrollToPage]);

    const onScroll = () => {
        const el = scroller.current;
        if (!el || !num) return;
        const y = el.scrollTop + el.clientHeight / 3;
        let p = 1;
        for (let i = 1; i <= num; i++) { const pe = pageEls.current[i]; if (pe && pe.offsetTop <= y) p = i; else break; }
        if (p !== cur) { setCur(p); setPageInput(String(p)); }
    };

    // Keep the same page in view when the zoom changes.
    const keep = useRef(cur);
    useEffect(() => { keep.current = cur; }, [cur]);
    useEffect(() => { if (num) requestAnimationFrame(() => scrollToPage(keep.current, false)); }, [pageW, rot]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Search ──
    const loadTexts = useCallback(async () => {
        if (!doc || texts) return;
        const out = [];
        for (let i = 1; i <= doc.numPages; i++) {
            try { const tc = await (await doc.getPage(i)).getTextContent(); out.push(tc.items.map((it) => it.str || "")); }
            catch { out.push([]); }
        }
        setTexts(out);
    }, [doc, texts]);

    const hits = useMemo(() => {
        const s = q.trim();
        if (!s || !texts) return [];
        const rx = new RegExp(rxEsc(s), "gi");
        const out = [];
        texts.forEach((items, pi) => { let n = 0; items.forEach((str) => { const m = str.match(rx); if (m) for (let k = 0; k < m.length; k++) out.push({ page: pi + 1, n: n++ }); }); });
        return out;
    }, [q, texts]);
    useEffect(() => { setHitIdx(0); }, [q]);

    const goHit = useCallback((i) => {
        if (!hits.length) return;
        const k = (i + hits.length) % hits.length;
        setHitIdx(k);
        const h = hits[k];
        scrollToPage(h.page);
        // After the page renders, centre the exact match.
        let tries = 0;
        const find = () => {
            const marks = pageEls.current[h.page]?.querySelectorAll("mark.pdf-hit");
            if (marks?.[h.n]) {
                document.querySelectorAll("mark.pdf-hit-active").forEach((m) => m.classList.remove("pdf-hit-active"));
                marks[h.n].classList.add("pdf-hit-active");
                marks[h.n].scrollIntoView({ block: "center", behavior: "smooth" });
            } else if (tries++ < 20) setTimeout(find, 120);
        };
        setTimeout(find, 150);
    }, [hits, scrollToPage]);
    useEffect(() => { if (hits.length) goHit(0); }, [hits]); // eslint-disable-line react-hooks/exhaustive-deps

    const renderText = useCallback(({ str }) => {
        const s = q.trim();
        if (!s) return esc(str);
        return esc(str).replace(new RegExp(rxEsc(esc(s)), "gi"), (m) => `<mark class="pdf-hit">${m}</mark>`);
    }, [q]);

    // Keyboard
    useEffect(() => {
        const onKey = (e) => {
            const inField = e.target?.closest?.("input,textarea");
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); setShowSearch(true); setTimeout(() => searchRef.current?.focus(), 0); loadTexts(); return; }
            if (inField) return;
            if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); scrollToPage(cur + 1); }
            if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); scrollToPage(cur - 1); }
            if (e.key === "Home") scrollToPage(1);
            if (e.key === "End") scrollToPage(num);
            if (e.key === "+" || e.key === "=") { setMode("zoom"); setZoom(Math.min(4, +(scalePct / 100 * 1.2).toFixed(2))); }
            if (e.key === "-") { setMode("zoom"); setZoom(Math.max(0.25, +(scalePct / 100 / 1.2).toFixed(2))); }
            if (e.key.toLowerCase() === "r") setRot((r) => (r + 90) % 360);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [cur, num, scalePct, scrollToPage, loadTexts]);

    const near = (i) => Math.abs(i - cur) <= 2;

    return (
        <div className="absolute inset-0 flex flex-col">
            <style>{`.pdf-hit{background:rgba(250,204,21,.55);color:transparent;border-radius:2px}.pdf-hit-active{background:rgba(249,115,22,.75);outline:2px solid #f97316}`}</style>
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-1 border-b border-white/10 bg-black/30 px-2 py-1.5">
                <Tool onClick={() => setThumbs((t) => !t)} label="Page thumbnails" active={thumbs}><PanelLeft className="h-4 w-4" /></Tool>
                <span className="mx-1 h-5 w-px bg-white/15" />
                <Tool onClick={() => scrollToPage(cur - 1)} label="Previous page (←)" disabled={cur <= 1}><ChevronUp className="h-4 w-4" /></Tool>
                <form onSubmit={(e) => { e.preventDefault(); scrollToPage(Number(pageInput) || 1); }} className="flex items-center gap-1 text-xs text-white/80">
                    <input value={pageInput} onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))} onBlur={() => setPageInput(String(cur))}
                        aria-label="Page number" className="h-7 w-11 rounded-md border border-white/15 bg-white/10 text-center text-xs text-white outline-none focus:border-white/40" />
                    <span className="tabular-nums">/ {num || "…"}</span>
                </form>
                <Tool onClick={() => scrollToPage(cur + 1)} label="Next page (→)" disabled={cur >= num}><ChevronDown className="h-4 w-4" /></Tool>
                <span className="mx-1 h-5 w-px bg-white/15" />
                <Tool onClick={() => { setMode("zoom"); setZoom(Math.max(0.25, +(scalePct / 100 / 1.2).toFixed(2))); }} label="Zoom out (−)"><ZoomOut className="h-4 w-4" /></Tool>
                <span className="w-12 text-center text-xs tabular-nums text-white/80">{scalePct}%</span>
                <Tool onClick={() => { setMode("zoom"); setZoom(Math.min(4, +(scalePct / 100 * 1.2).toFixed(2))); }} label="Zoom in (+)"><ZoomIn className="h-4 w-4" /></Tool>
                <Tool onClick={() => setMode("width")} label="Fit to width" active={mode === "width"}><MoveHorizontal className="h-4 w-4" /></Tool>
                <Tool onClick={() => setMode("page")} label="Fit whole page" active={mode === "page"}><Scan className="h-4 w-4" /></Tool>
                <Tool onClick={() => setRot((r) => (r + 90) % 360)} label="Rotate (R)"><RotateCw className="h-4 w-4" /></Tool>
                <div className="ml-auto flex items-center gap-1">
                    {showSearch ? (
                        <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 pl-2">
                            <Search className="h-3.5 w-3.5 text-white/60" />
                            <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in PDF…" aria-label="Search in PDF"
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); goHit(hitIdx + (e.shiftKey ? -1 : 1)); } if (e.key === "Escape") { setShowSearch(false); setQ(""); } }}
                                className="h-7 w-36 bg-transparent text-xs text-white outline-none placeholder:text-white/40 sm:w-48" />
                            <span className="min-w-[52px] text-right text-[11px] tabular-nums text-white/60">
                                {!q.trim() ? "" : !texts ? <Loader2 className="ml-auto h-3 w-3 animate-spin" /> : hits.length ? `${hitIdx + 1} of ${hits.length}` : "No match"}
                            </span>
                            <Tool onClick={() => goHit(hitIdx - 1)} label="Previous match (Shift+Enter)" disabled={!hits.length}><ChevronUp className="h-3.5 w-3.5" /></Tool>
                            <Tool onClick={() => goHit(hitIdx + 1)} label="Next match (Enter)" disabled={!hits.length}><ChevronDown className="h-3.5 w-3.5" /></Tool>
                            <Tool onClick={() => { setShowSearch(false); setQ(""); }} label="Close search"><X className="h-3.5 w-3.5" /></Tool>
                        </div>
                    ) : (
                        <Tool onClick={() => { setShowSearch(true); setTimeout(() => searchRef.current?.focus(), 0); loadTexts(); }} label="Search in PDF (Ctrl+F)"><Search className="h-4 w-4" /></Tool>
                    )}
                </div>
            </div>

            <Document file={url} options={options} onLoadSuccess={onLoad} onLoadError={(e) => setErr(e?.message || "Couldn't open this PDF.")}
                loading={<div className="flex flex-1 items-center justify-center gap-2 text-sm text-white/70"><Loader2 className="h-5 w-5 animate-spin" /> Opening PDF…</div>}
                error={<div />} className="flex min-h-0 flex-1">
                {/* Thumbnails */}
                {thumbs && num > 0 && (
                    <div className="hidden w-[148px] shrink-0 overflow-y-auto border-r border-white/10 bg-black/20 p-2 sm:block">
                        {Array.from({ length: num }, (_, i) => i + 1).map((p) => (
                            <Thumb key={p} p={p} active={p === cur} aspect={aspect} rot={rot} onClick={() => scrollToPage(p)} hasHit={hits.some((h) => h.page === p)} />
                        ))}
                    </div>
                )}
                {/* Pages */}
                <div ref={scroller} onScroll={onScroll} className="relative min-w-0 flex-1 overflow-auto">
                    <div className="mx-auto py-3" style={{ width: pageW }}>
                        {Array.from({ length: num }, (_, i) => i + 1).map((p) => (
                            <div key={p} ref={(el) => { pageEls.current[p] = el; }} data-page={p} className="relative mb-4 bg-white shadow-2xl" style={{ width: pageW, minHeight: pageH, marginBottom: GAP }}>
                                {near(p) ? (
                                    <Page pageNumber={p} width={pageW} rotate={rot} customTextRenderer={renderText} renderAnnotationLayer
                                        loading={<div style={{ height: pageH }} className="flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>} />
                                ) : (
                                    <div style={{ height: pageH }} className="flex items-center justify-center text-xs text-slate-400">Page {p}</div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </Document>

            {err && (
                <div className="absolute inset-0 flex items-center justify-center p-6">
                    <div className="max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-6 text-center">
                        <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-amber-400" />
                        <div className="text-sm font-semibold text-white">Couldn&apos;t open this PDF here</div>
                        <div className="mt-1 text-xs text-white/60">{/expired|403/i.test(err) ? "The link has expired — close and reopen the file." : "Use “New tab” or “Download” above to open it."}</div>
                    </div>
                </div>
            )}
        </div>
    );
}

/** Page thumbnail — rendered only once it scrolls into view. */
function Thumb({ p, active, aspect, rot, onClick, hasHit }) {
    const ref = useRef(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || seen) return;
        const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "200px" });
        io.observe(el);
        return () => io.disconnect();
    }, [seen]);
    useEffect(() => { if (active) ref.current?.scrollIntoView({ block: "nearest" }); }, [active]);
    const w = 112, a = rot % 180 ? 1 / aspect : aspect;
    return (
        <button ref={ref} onClick={onClick} className={`mb-2 block w-full rounded-lg p-1.5 text-center transition ${active ? "bg-white/15 ring-2 ring-white/70" : "hover:bg-white/10"}`} aria-label={`Go to page ${p}`}>
            <div className="relative mx-auto overflow-hidden bg-white" style={{ width: w, height: Math.round(w / a) }}>
                {seen && <Page pageNumber={p} width={w} rotate={rot} renderTextLayer={false} renderAnnotationLayer={false} loading={null} />}
                {hasHit && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-white" />}
            </div>
            <div className="mt-1 text-[10px] tabular-nums text-white/70">{p}</div>
        </button>
    );
}
