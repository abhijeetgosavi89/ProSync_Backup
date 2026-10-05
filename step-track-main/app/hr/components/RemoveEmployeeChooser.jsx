"use client";

import React, { useState } from "react";
import { DoorOpen, Trash2, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import StartExitDialog from "./StartExitDialog";
import { useAccentColors } from "./HrShell";

/**
 * "Remove employee" for HR: offboard properly (exit checklist) or, for a
 * mistake/duplicate, fall through to the immediate delete.
 */
export default function RemoveEmployeeChooser({ open, onOpenChange, employee, onDeleteNow }) {
    const { accent } = useAccentColors();
    const [exitOpen, setExitOpen] = useState(false);
    const name = employee ? `${employee.firstName || ""} ${employee.lastName || ""}`.trim() : "";

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Remove {name}?</DialogTitle>
                        <DialogDescription>Choose how this person is leaving.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <button type="button" onClick={() => { onOpenChange(false); setExitOpen(true); }}
                            className="w-full flex items-center gap-3 rounded-xl border-2 p-3 text-left hover:bg-muted/40" style={{ borderColor: accent }}>
                            <DoorOpen className="h-5 w-5 shrink-0" style={{ color: accent }} />
                            <span className="flex-1">
                                <span className="block text-sm font-semibold text-foreground">Start exit <span className="text-xs font-normal text-muted-foreground">(recommended)</span></span>
                                <span className="block text-xs text-muted-foreground">Checklist for assets, licenses, access, exit interview, F&amp;F and letters. The account is deactivated when it&apos;s complete.</span>
                            </span>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </button>
                        <button type="button" onClick={() => { onOpenChange(false); onDeleteNow(); }}
                            className="w-full flex items-center gap-3 rounded-xl border border-border p-3 text-left hover:bg-muted/40">
                            <Trash2 className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                            <span className="flex-1">
                                <span className="block text-sm font-semibold text-foreground">Delete now</span>
                                <span className="block text-xs text-muted-foreground">Only for mistakes or duplicate accounts — skips the offboarding checklist.</span>
                            </span>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
            <StartExitDialog open={exitOpen} onOpenChange={setExitOpen} employeeId={employee?._id} employeeName={name} />
        </>
    );
}
