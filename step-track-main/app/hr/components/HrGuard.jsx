"use client";

import React from "react";
import { useSelector } from "react-redux";
import { Lock } from "lucide-react";

export const isHrViewer = (user) =>
    !!user?.isHrAccess || String(user?.userRole || "").toLowerCase() === "super developer";

export const isSuperDeveloper = (user) => String(user?.userRole || "").toLowerCase() === "super developer";

/**
 * Friendly gate for HR screens. The backend enforces the same rule
 * (requireHrAccess) — this only avoids showing a page full of 403s.
 */
export default function HrGuard({ children, superDevOnly = false }) {
    const user = useSelector((s) => s.user?.user);
    const allowed = superDevOnly ? isSuperDeveloper(user) : isHrViewer(user);
    if (!user) return null;
    if (!allowed) {
        return (
            <div className="p-6">
                <div className="rounded-2xl border border-border bg-card py-14 px-6 text-center">
                    <Lock className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                    <h2 className="text-lg font-semibold text-foreground">{superDevOnly ? "Super Developer access required" : "HR access required"}</h2>
                    <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                        {superDevOnly
                            ? "Only the Super Developer account can manage who has HR access."
                            : "Employee records, shifts and onboarding data are visible to HR only. Ask the Super Developer to add you to the HR Access list."}
                    </p>
                </div>
            </div>
        );
    }
    return children;
}
