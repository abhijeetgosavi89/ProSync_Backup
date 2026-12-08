"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Loader2, Trash2, Upload, ZoomIn } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { DeleteCall, PutCall } from "@/app/assets/apicall";

/**
 * Change / remove a profile photo. Crop happens in the browser (drag to position, zoom),
 * and only a 256×256 image is uploaded — fast, and the same size everywhere in the app.
 */
const OUT = 256;
const VIEW = 240;

function exportImage(img, zoom, offset) {
    const canvas = document.createElement("canvas");
    canvas.width = OUT;
    canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    const base = Math.max(VIEW / img.width, VIEW / img.height);
    const scale = base * zoom * (OUT / VIEW);
    const w = img.width * scale, h = img.height * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (OUT - w) / 2 + offset.x * (OUT / VIEW), (OUT - h) / 2 + offset.y * (OUT / VIEW), w, h);
    let url = canvas.toDataURL("image/webp", 0.86);
    if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", 0.88);
    return url;
}

export default function ProfilePhotoEditor({ employeeId, name, hasPhoto, open, onOpenChange, onSaved }) {
    const token = useSelector((s) => s?.user?.user?.token);
    const queryClient = useQueryClient();
    const inputRef = useRef(null);
    const [img, setImg] = useState(null);
    const [src, setSrc] = useState(null);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [busy, setBusy] = useState(false);
    const drag = useRef(null);

    useEffect(() => { if (!open) { setImg(null); setSrc(null); setZoom(1); setOffset({ x: 0, y: 0 }); } }, [open]);

    const pick = (file) => {
        if (!file) return;
        if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) { toast.error("Choose a JPG, PNG or WebP image"); return; }
        if (file.size > 15 * 1024 * 1024) { toast.error("That image is over 15 MB"); return; }
        const url = URL.createObjectURL(file);
        const im = new Image();
        im.onload = () => { setImg(im); setSrc(url); setZoom(1); setOffset({ x: 0, y: 0 }); };
        im.onerror = () => toast.error("Could not read that image");
        im.src = url;
    };

    const refresh = useCallback((profileImage) => {
        queryClient.invalidateQueries({ queryKey: ["employees"] });
        onSaved?.(profileImage);
    }, [queryClient, onSaved]);

    const save = async () => {
        if (!img) return;
        setBusy(true);
        try {
            const image = exportImage(img, zoom, offset);
            const res = await PutCall(`employee-photo/${employeeId}`, { image }, token);
            if (res?.status !== 200 || !res?.data?.success) throw new Error(res?.data?.message || "Upload failed");
            toast.success("Profile photo updated");
            refresh(res.data.profileImage);
            onOpenChange(false);
        } catch (e) {
            toast.error(e.message || "Could not save the photo");
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        setBusy(true);
        try {
            const res = await DeleteCall(`employee-photo/${employeeId}`, {}, token);
            if (res?.status !== 200) throw new Error(res?.data?.message || "Could not remove the photo");
            toast.success("Profile photo removed");
            refresh("");
            onOpenChange(false);
        } catch (e) {
            toast.error(e.message);
        } finally {
            setBusy(false);
        }
    };

    const base = img ? Math.max(VIEW / img.width, VIEW / img.height) : 1;
    const dispW = img ? img.width * base * zoom : 0;
    const dispH = img ? img.height * base * zoom : 0;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[420px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Camera className="w-4 h-4" /> Profile photo</DialogTitle>
                    <DialogDescription>{name ? `Shown next to ${name}'s name across ProSync.` : "Shown next to the name across ProSync."}</DialogDescription>
                </DialogHeader>

                {img ? (
                    <div className="flex flex-col items-center gap-4">
                        <div
                            className="relative rounded-full overflow-hidden bg-[repeating-conic-gradient(#e2e8f0_0_25%,#f8fafc_0_50%)] bg-[length:16px_16px] cursor-grab active:cursor-grabbing ring-4 ring-blue-500/20 touch-none"
                            style={{ width: VIEW, height: VIEW }}
                            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y }; }}
                            onPointerMove={(e) => { if (drag.current) setOffset({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }); }}
                            onPointerUp={() => { drag.current = null; }}
                            onWheel={(e) => setZoom((z) => Math.min(4, Math.max(1, z - e.deltaY * 0.0015)))}
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={src}
                                alt="Crop preview"
                                draggable={false}
                                className="absolute max-w-none select-none pointer-events-none"
                                style={{ width: dispW, height: dispH, left: (VIEW - dispW) / 2 + offset.x, top: (VIEW - dispH) / 2 + offset.y }}
                            />
                        </div>
                        <div className="flex items-center gap-3 w-full px-4">
                            <ZoomIn className="w-4 h-4 text-muted-foreground shrink-0" />
                            <Slider min={1} max={4} step={0.01} value={[zoom]} onValueChange={([z]) => setZoom(z)} aria-label="Zoom" />
                        </div>
                        <p className="text-[11px] text-muted-foreground -mt-2">Drag to position · scroll or slide to zoom</p>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}
                        className="w-full rounded-2xl border-2 border-dashed border-border hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors py-10 flex flex-col items-center gap-2 text-sm text-muted-foreground"
                    >
                        <Upload className="w-6 h-6" />
                        <span className="font-semibold text-foreground">Choose a photo or drop it here</span>
                        <span className="text-xs">JPG, PNG or WebP · a clear, front-facing photo works best</span>
                    </button>
                )}
                <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />

                <DialogFooter className="flex-row sm:justify-between gap-2">
                    {hasPhoto ? (
                        <Button variant="ghost" size="sm" onClick={remove} disabled={busy} className="text-red-600 hover:text-red-700 hover:bg-red-50">
                            <Trash2 className="w-4 h-4 mr-1" /> Remove
                        </Button>
                    ) : <span />}
                    <div className="flex gap-2">
                        {img && <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>Change</Button>}
                        <Button size="sm" onClick={save} disabled={!img || busy}>
                            {busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Save photo
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
