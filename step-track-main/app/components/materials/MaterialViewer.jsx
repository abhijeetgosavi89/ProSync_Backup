"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import dynamic from "next/dynamic";
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCw, Download, Maximize2, Scan, FileText, ExternalLink, Loader2 } from "lucide-react";
import { fileSrc, downloadSrc, fmtBytes, Tool, MaterialImg } from "./materialUtils";

const PdfStage = dynamic(() => import("./PdfStage"), {
    ssr: false,
    loading: () => <div className="flex h-full items-center justify-center text-white/70"><Loader2 className="h-6 w-6 animate-spin" /></div>,
});

/**
 * Full-screen viewer for a material's images and PDFs.
 *  Images: fit / 100%, wheel + pinch zoom, drag to pan, rotate, ← → between files.
 *  PDFs:   page thumbnails, search with highlights, page jump, fit width / page, zoom, rotate.
 * `files` are the item's files with signed links; `start` is the index to open.
 */
export default function MaterialViewer({ files = [], start = 0, page: startPage, title, onClose }) {
    const [idx, setIdx] = useState(Math.min(Math.max(0, start), Math.max(0, files.length - 1)));
    const f = files[idx];
    const go = useCallback((d) => setIdx((i) => (files.length ? (i + d + files.length) % files.length : 0)), [files.length]);

    // A Radix dialog (not a bare portal) so it stacks correctly over the task sheet / dialog it was opened from:
    // focus, pointer events, scroll lock and Esc are handled by the layer stack.
    useEffect(() => {
        const onKey = (e) => {
            if (e.target?.closest?.("input,textarea")) return;
            // ← → move between files for images; PDFs use them for pages (handled in PdfStage).
            if (f?.kind !== "pdf" && e.key === "ArrowRight") go(1);
            if (f?.kind !== "pdf" && e.key === "ArrowLeft") go(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [f?.kind, go, onClose]);

    if (!f) return null;
    return (
        <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onClose?.(); }}>
        <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[9998] bg-slate-950/95 backdrop-blur-sm" />
        <DialogPrimitive.Content aria-describedby={undefined} onEscapeKeyDown={(e) => { if (e.target?.closest?.("input,textarea")) { e.preventDefault(); e.target.blur(); } }}
            className="fixed inset-0 z-[9999] flex flex-col text-white outline-none">
            <DialogPrimitive.Title className="sr-only">{`Viewing ${f.name}`}</DialogPrimitive.Title>
            {/* Top bar */}
            <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2 sm:px-4">
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{f.name}</div>
                    <div className="truncate text-[11px] text-white/60">
                        {title ? `${title} · ` : ""}{f.kind === "pdf" ? `PDF${f.pages ? ` · ${f.pages} pages` : ""}` : `Image${f.width ? ` · ${f.width}×${f.height}` : ""}`}{f.size ? ` · ${fmtBytes(f.size)}` : ""}
                        {files.length > 1 ? ` · ${idx + 1} of ${files.length}` : ""}
                    </div>
                </div>
                <a href={fileSrc(f.url)} target="_blank" rel="noreferrer" className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white/80 hover:bg-white/10" title="Open in a new tab"><ExternalLink className="h-4 w-4" /> New tab</a>
                <a href={downloadSrc(f.url)} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white/80 hover:bg-white/10" title="Download"><Download className="h-4 w-4" /><span className="hidden sm:inline">Download</span></a>
                <button onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10" aria-label="Close viewer (Esc)" title="Close (Esc)"><X className="h-5 w-5" /></button>
            </div>

            {/* Stage */}
            <div className="relative min-h-0 flex-1">
                {f.kind === "pdf"
                    ? <PdfStage key={f._id} url={fileSrc(f.url)} startPage={idx === start ? startPage : 1} />
                    : <ImageStage key={f._id} file={f} />}
                {files.length > 1 && f.kind !== "pdf" && (
                    <>
                        <button onClick={() => go(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2.5 hover:bg-black/60" aria-label="Previous file (←)"><ChevronLeft className="h-6 w-6" /></button>
                        <button onClick={() => go(1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2.5 hover:bg-black/60" aria-label="Next file (→)"><ChevronRight className="h-6 w-6" /></button>
                    </>
                )}
            </div>

            {/* Caption + strip */}
            {(f.caption || files.length > 1) && (
                <div className="border-t border-white/10 px-3 py-2">
                    {f.caption && <div className="mb-2 text-center text-xs text-white/80">{f.caption}</div>}
                    {files.length > 1 && (
                        <div className="flex justify-center gap-2 overflow-x-auto pb-1">
                            {files.map((x, i) => (
                                <button key={x._id} onClick={() => setIdx(i)} title={x.name}
                                    className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-white/5 transition ${i === idx ? "border-white" : "border-transparent opacity-60 hover:opacity-100"}`}>
                                    {x.thumb ? <MaterialImg rel={x.thumb} alt="" className="h-full w-full object-cover" loading="lazy" /> : <FileText className="m-auto h-6 w-6 text-white/70" />}
                                    {x.kind === "pdf" && <span className="absolute bottom-0 left-0 right-0 bg-red-600/90 text-[9px] font-bold leading-4 text-white">PDF</span>}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

/** Zoomable, pannable, rotatable image. */
function ImageStage({ file }) {
    const box = useRef(null);
    const [fit, setFit] = useState(1); // scale that fits the image in the box
    const [z, setZ] = useState(null); // null = fit
    const [rot, setRot] = useState(0);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [loaded, setLoaded] = useState(false);
    const [nat, setNat] = useState({ w: file.width || 0, h: file.height || 0 });
    const drag = useRef(null);
    const pointers = useRef(new Map());
    const pinch = useRef(null);
    const scale = z ?? fit;

    const computeFit = useCallback(() => {
        const el = box.current;
        if (!el || !nat.w) return;
        const sideways = rot % 180 !== 0;
        const w = sideways ? nat.h : nat.w, h = sideways ? nat.w : nat.h;
        setFit(Math.min(1, (el.clientWidth - 32) / w, (el.clientHeight - 32) / h));
    }, [nat, rot]);
    useEffect(() => { computeFit(); window.addEventListener("resize", computeFit); return () => window.removeEventListener("resize", computeFit); }, [computeFit]);

    const zoomTo = useCallback((next, cx, cy) => {
        const s = Math.min(8, Math.max(Math.min(fit, 0.05), next));
        if (cx !== undefined && box.current) {
            // Keep the point under the cursor in place.
            const r = box.current.getBoundingClientRect();
            const px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2;
            const k = s / scale;
            setPan((p) => ({ x: px - (px - p.x) * k, y: py - (py - p.y) * k }));
        }
        if (Math.abs(s - fit) < 0.001) { setZ(null); setPan({ x: 0, y: 0 }); } else setZ(s);
    }, [fit, scale]);

    useEffect(() => {
        const el = box.current;
        if (!el) return;
        const onWheel = (e) => { e.preventDefault(); zoomTo(scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [scale, zoomTo]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.target?.closest?.("input,textarea")) return;
            if (e.key === "+" || e.key === "=") zoomTo(scale * 1.25);
            if (e.key === "-") zoomTo(scale / 1.25);
            if (e.key === "0") { setZ(null); setPan({ x: 0, y: 0 }); }
            if (e.key === "1") zoomTo(1);
            if (e.key.toLowerCase() === "r") setRot((r) => (r + 90) % 360);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [scale, zoomTo]);

    const onDown = (e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: scale };
            drag.current = null;
        } else drag.current = { x: e.clientX, y: e.clientY, p: pan };
    };
    const onMove = (e) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch.current && pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            zoomTo(pinch.current.s * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d), (a.x + b.x) / 2, (a.y + b.y) / 2);
        } else if (drag.current && z) {
            setPan({ x: drag.current.p.x + e.clientX - drag.current.x, y: drag.current.p.y + e.clientY - drag.current.y });
        }
    };
    const onUp = (e) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinch.current = null; if (!pointers.current.size) drag.current = null; };

    return (
        <div className="absolute inset-0 flex flex-col">
            <div ref={box} className={`relative flex-1 overflow-hidden touch-none select-none ${z ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                onDoubleClick={(e) => (z ? (setZ(null), setPan({ x: 0, y: 0 })) : zoomTo(Math.max(1, fit * 2.5), e.clientX, e.clientY))}>
                {!loaded && <div className="absolute inset-0 flex items-center justify-center">
                    {file.thumb ? <MaterialImg rel={file.thumb} alt="" className="max-h-[70%] max-w-[70%] opacity-40 blur-sm" /> : null}
                    <Loader2 className="absolute h-6 w-6 animate-spin text-white/70" />
                </div>}
                <MaterialImg rel={file.url} alt={file.caption || file.name} draggable={false}
                    onLoad={(e) => { setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }); setLoaded(true); }}
                    className="absolute left-1/2 top-1/2 max-w-none transition-opacity"
                    style={{
                        width: nat.w || undefined, height: nat.h || undefined, opacity: loaded ? 1 : 0,
                        transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${scale}) rotate(${rot}deg)`,
                        transition: drag.current || pinch.current ? "none" : "transform 120ms ease-out",
                    }} />
            </div>
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2">
                <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/10 bg-black/60 p-1 shadow-xl">
                    <Tool onClick={() => zoomTo(scale / 1.25)} label="Zoom out (−)"><ZoomOut className="h-4 w-4" /></Tool>
                    <span className="w-14 text-center text-xs tabular-nums text-white/80">{Math.round(scale * 100)}%</span>
                    <Tool onClick={() => zoomTo(scale * 1.25)} label="Zoom in (+)"><ZoomIn className="h-4 w-4" /></Tool>
                    <span className="mx-1 h-5 w-px bg-white/15" />
                    <Tool onClick={() => { setZ(null); setPan({ x: 0, y: 0 }); }} label="Fit to screen (0)" active={!z}><Scan className="h-4 w-4" /></Tool>
                    <Tool onClick={() => zoomTo(1)} label="Actual size (1)" active={z === 1}><Maximize2 className="h-4 w-4" /></Tool>
                    <Tool onClick={() => setRot((r) => (r + 90) % 360)} label="Rotate (R)"><RotateCw className="h-4 w-4" /></Tool>
                </div>
            </div>
        </div>
    );
}

