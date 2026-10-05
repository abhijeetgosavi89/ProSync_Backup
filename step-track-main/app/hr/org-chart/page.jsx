"use client";

import React from "react";
import OrgChartView from "@/app/components/hr/OrgChartView";
import HrShell from "../components/HrShell";

/** HR org chart — click anyone to change who they report to. */
export default function HrOrgChartPage() {
    return (
        <HrShell title="Org chart" subtitle="Built from each employee's “Reports to”. Click a person to change their manager.">
            <OrgChartView editable />
        </HrShell>
    );
}
