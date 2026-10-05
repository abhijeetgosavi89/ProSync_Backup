"use client";

import React, { useRef, useState } from "react";
import { Download, FileSpreadsheet, CheckCircle2, XCircle, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import useInventoryApi from "./useInventoryApi";

/**
 * Three steps: download the template → upload for a dry-run preview with
 * per-row errors → confirm to import the valid rows.
 */
export default function ImportDialog({ open, onOpenChange, onImported }) {
    const api = useInventoryApi();
    const inputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(null);
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);

    const reset = () => { setFile(null); setPreview(null); setResult(null); if (inputRef.current) inputRef.current.value = ""; };

    const send = async (dryRun) => {
        if (!file) return;
        const fd = new FormData();
        fd.append("file", file);
        setBusy(true);
        const res = await api.upload("assets/import", fd, { params: { dryRun: String(dryRun) }, error: dryRun ? "Couldn't read the file" : "Import failed" });
        setBusy(false);
        if (!res) return;
        if (dryRun) setPreview(res);
        else { setResult(res); onImported?.(); }
    };

    const rows = (result || preview)?.rows || [];

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Import assets from Excel</DialogTitle>
                    <DialogDescription>Nothing is saved until you confirm. Rows with errors are skipped.</DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="flex items-start gap-3 rounded-lg border border-border p-3">
                        <span className="h-7 w-7 shrink-0 rounded-full bg-primary/10 text-primary text-sm font-semibold flex items-center justify-center">1</span>
                        <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">Download the template</p>
                            <p className="text-xs text-muted-foreground">One sheet per category, with that category&apos;s spec columns.</p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => api.download("assets/template", {}, "ProSync_Asset_Import_Template.xlsx")}>
                            <Download className="h-4 w-4 mr-1.5" /> Template
                        </Button>
                    </div>

                    <div className="flex items-start gap-3 rounded-lg border border-border p-3">
                        <span className="h-7 w-7 shrink-0 rounded-full bg-primary/10 text-primary text-sm font-semibold flex items-center justify-center">2</span>
                        <div className="flex-1 space-y-2">
                            <p className="text-sm font-medium text-foreground">Upload the filled file</p>
                            <label className="flex items-center gap-2 rounded-md border border-dashed border-border px-3 py-3 cursor-pointer hover:bg-muted/50">
                                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                                <span className="text-sm text-muted-foreground truncate">{file ? file.name : "Choose .xlsx file…"}</span>
                                <input
                                    ref={inputRef}
                                    type="file"
                                    accept=".xlsx"
                                    className="hidden"
                                    onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); setResult(null); }}
                                />
                            </label>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => send(true)} disabled={!file || busy}>
                            <Upload className="h-4 w-4 mr-1.5" /> {busy && !preview ? "Checking…" : "Check file"}
                        </Button>
                    </div>

                    {(preview || result) && (
                        <div className="rounded-lg border border-border">
                            <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/40">
                                <p className="text-sm font-medium text-foreground">
                                    {result ? "Import finished" : "Preview"} — {(result || preview).ok} ready
                                    {(result || preview).failed > 0 && <span className="text-red-600">, {(result || preview).failed} with errors</span>}
                                </p>
                            </div>
                            <div className="max-h-72 overflow-y-auto divide-y divide-border">
                                {rows.length === 0 && <p className="p-4 text-sm text-muted-foreground text-center">No rows found. Fill at least one category sheet.</p>}
                                {rows.map((r, i) => (
                                    <div key={i} className="flex items-start gap-2 px-3 py-2 text-sm">
                                        {r.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" /> : <XCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />}
                                        <div className="min-w-0">
                                            <p className="text-foreground">
                                                <span className="text-muted-foreground">{r.sheet} · row {r.row}</span>
                                                {r.name ? ` — ${r.name}` : ""}
                                                {r.assetTag && <span className="ml-1 font-mono text-xs text-emerald-700">{r.assetTag}</span>}
                                            </p>
                                            {r.errors?.length > 0 && <p className="text-xs text-red-600">{r.errors.join(" · ")}</p>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => { reset(); onOpenChange(false); }}>{result ? "Close" : "Cancel"}</Button>
                    {preview && !result && (
                        <Button onClick={() => send(false)} disabled={busy || !preview.ok}>
                            {busy ? "Importing…" : `Import ${preview.ok} asset(s)`}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
