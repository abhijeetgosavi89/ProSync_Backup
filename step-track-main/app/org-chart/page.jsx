"use client";

import React from "react";
import OrgChartView from "@/app/components/hr/OrgChartView";

/** Company org chart for everyone (read-only; names and roles only). */
export default function OrgChartPage() {
    return (
        <div className="p-3 md:p-6 space-y-5">
            <div>
                <h1 className="text-2xl font-bold text-foreground">Org chart</h1>
                <p className="text-sm text-muted-foreground mt-1">Who reports to whom. Ask HR if your reporting line looks wrong.</p>
            </div>
            <OrgChartView />
        </div>
    );
}
