"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, RefreshCw, ChevronLeft, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAccent } from "@/app/components/survey/surveyUi";

/**
 * Error page for every /survey/* route — a friendly card instead of a blank screen.
 * Usually a stale browser tab after an update: "Try again" or a hard refresh fixes it.
 */
export default function SurveyError({ error, reset }) {
    const pathname = usePathname();
    const { accent } = useAccent();
    const [open, setOpen] = useState(false);
    useEffect(() => { console.error(`[survey] page error on ${pathname}`, error); }, [error, pathname]);
    // A chunk mismatch after a deploy can't be fixed by reset() — the page has to be reloaded.
    const staleBuild = /Loading chunk|ChunkLoadError|Unexpected token|Invalid or unexpected token/i.test(String(error?.message || ""));

    return (
        <div className="w-full px-3 py-10">
            <div className="mx-auto max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
                <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}>
                    <AlertTriangle className="h-7 w-7" />
                </span>
                <h2 className="text-lg font-semibold text-foreground">Something went wrong on this page</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    {staleBuild
                        ? "ProSync was just updated. Reload the page to get the latest version."
                        : "Your survey data is safe. Try again — if it keeps happening, reload the page or let IT know."}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Button variant="outline" asChild><Link href="/survey"><ChevronLeft className="h-4 w-4 mr-1" /> Back to surveys</Link></Button>
                    <Button className="text-white" style={{ background: accent }} onClick={() => (staleBuild ? window.location.reload() : reset())}>
                        <RefreshCw className="h-4 w-4 mr-1.5" /> {staleBuild ? "Reload page" : "Try again"}
                    </Button>
                </div>
                {error?.message && (
                    <div className="mt-5 text-left">
                        <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-expanded={open}>
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> Details
                        </button>
                        {open && <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-muted p-3 text-[11px] text-muted-foreground whitespace-pre-wrap">{String(error.message)}{error.digest ? `\nRef: ${error.digest}` : ""}</pre>}
                    </div>
                )}
            </div>
        </div>
    );
}
