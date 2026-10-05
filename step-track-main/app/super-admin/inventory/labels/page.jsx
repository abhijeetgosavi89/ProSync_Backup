"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Printer } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import InventoryShell from "../components/InventoryShell";
import useInventoryApi from "../components/useInventoryApi";

/**
 * Printable QR label sheet (A4, 3 columns). Each QR opens the asset's page,
 * so scanning with any phone camera shows the owner, status and quick actions.
 */
function LabelsView() {
    const api = useInventoryApi();
    const params = useSearchParams();
    const ids = params.get("ids") || "";
    const [assets, setAssets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [size, setSize] = useState("md");
    const origin = typeof window !== "undefined" ? window.location.origin : "";

    useEffect(() => {
        if (!api.token || !ids) { setLoading(false); return; }
        api.get("assets", { ids, limit: 500, sort: "tag" })
            .then((r) => setAssets(r?.items || []))
            .catch(() => setAssets([]))
            .finally(() => setLoading(false));
    }, [api, ids]);

    const qrSize = size === "sm" ? 64 : size === "lg" ? 110 : 84;
    const cols = size === "sm" ? "grid-cols-4" : size === "lg" ? "grid-cols-2" : "grid-cols-3";

    return (
        <InventoryShell
            title="Print QR labels"
            subtitle="Stick one on each device. Scanning it opens the asset page."
            hideTabs
            actions={
                <>
                    <Button variant="ghost" size="sm" asChild><Link href="/super-admin/inventory/assets"><ArrowLeft className="h-4 w-4 mr-1.5" /> Back</Link></Button>
                    <div className="flex rounded-md border border-border overflow-hidden text-xs">
                        {["sm", "md", "lg"].map((s) => (
                            <button key={s} onClick={() => setSize(s)} className={`px-3 py-1.5 ${size === s ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                                {s === "sm" ? "Small" : s === "md" ? "Medium" : "Large"}
                            </button>
                        ))}
                    </div>
                    <Button size="sm" onClick={() => window.print()} disabled={!assets.length}><Printer className="h-4 w-4 mr-1.5" /> Print</Button>
                </>
            }
        >
            <style>{`
                @media print {
                    @page { size: A4; margin: 10mm; }
                    body * { visibility: hidden !important; }
                    #label-sheet, #label-sheet * { visibility: visible !important; }
                    #label-sheet { position: absolute; left: 0; top: 0; width: 100%; background: white; }
                    .label-card { break-inside: avoid; }
                }
            `}</style>

            {loading ? (
                <Skeleton className="h-96 w-full" />
            ) : !assets.length ? (
                <p className="text-sm text-muted-foreground">No assets selected. Select rows on the Assets page and choose “Print QR labels”.</p>
            ) : (
                <div id="label-sheet" className={`grid ${cols} gap-3 bg-white p-4 rounded-lg border border-border`}>
                    {assets.map((a) => (
                        <div key={a._id} className="label-card flex items-center gap-3 rounded-md border border-dashed border-gray-400 p-2.5 text-black">
                            <QRCodeSVG value={`${origin}/super-admin/inventory/assets/${a._id}`} size={qrSize} level="M" />
                            <div className="min-w-0">
                                <p className="font-mono font-bold text-sm leading-tight">{a.assetTag}</p>
                                <p className="text-[11px] leading-tight truncate">{a.name}</p>
                                {a.serialNumber && <p className="text-[10px] leading-tight text-gray-600 truncate">SN {a.serialNumber}</p>}
                                <p className="text-[9px] leading-tight text-gray-500 mt-1">Company property · scan to view</p>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </InventoryShell>
    );
}

function LabelsPage() {
    return (
        <Suspense fallback={<div className="p-6"><Skeleton className="h-96 w-full" /></div>}>
            <LabelsView />
        </Suspense>
    );
}

export default isAuth(LabelsPage);
