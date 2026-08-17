import React from "react";
import { TableRow, TableCell } from "@/components/ui/table";
import { Skeleton } from "@heroui/react";

/**
 * TableRowSkeleton
 * A pulsing skeletal representation of a Data Table row.
 */
export default function TableRowSkeleton({ isMobile = false }) {
    if (isMobile) {
        return (
            <div className="bg-card w-full shadow-sm rounded-lg p-4 border border-default-200/50 mb-3 space-y-3">
                <div className="flex justify-between items-start gap-2">
                    <div className="space-y-2 w-3/4">
                        <Skeleton className="w-full h-4 rounded-lg bg-default-200" />
                        <Skeleton className="w-1/2 h-3 rounded-lg bg-default-200" />
                    </div>
                    <Skeleton className="w-16 h-5 rounded-full bg-default-200" />
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                    <Skeleton className="w-full h-8 rounded-lg bg-default-200" />
                    <Skeleton className="w-full h-8 rounded-lg bg-default-200" />
                </div>
            </div>
        );
    }

    return (
        <TableRow className="border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted">
            {/* Project / Title */}
            <TableCell className="min-w-[200px] w-[250px] p-4">
                <div className="space-y-2">
                    <Skeleton className="w-3/4 h-4 rounded-lg bg-default-200" />
                    <Skeleton className="w-1/2 h-3 rounded-lg bg-default-200" />
                </div>
            </TableCell>

            {/* Client */}
            <TableCell className="min-w-[120px]">
                <Skeleton className="w-24 h-4 rounded-lg bg-default-200" />
            </TableCell>

            {/* Type */}
            <TableCell className="min-w-[100px]">
                <Skeleton className="w-20 h-4 rounded-lg bg-default-200" />
            </TableCell>

            {/* Status */}
            <TableCell className="min-w-[100px]">
                <Skeleton className="w-16 h-6 rounded-full bg-default-200" />
            </TableCell>

            {/* Priority */}
            <TableCell className="min-w-[90px]">
                <Skeleton className="w-14 h-5 rounded-full bg-default-200" />
            </TableCell>

            {/* Deadline */}
            <TableCell className="min-w-[120px]">
                <Skeleton className="w-20 h-4 rounded-lg bg-default-200" />
            </TableCell>

            {/* Team */}
            <TableCell className="min-w-[130px]">
                <div className="flex -space-x-2">
                    {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="w-6 h-6 rounded-full bg-default-200 border-2 border-background" />
                    ))}
                </div>
            </TableCell>

            {/* Actions */}
            <TableCell className="w-[80px]">
                <div className="flex gap-1 justify-end">
                    <Skeleton className="w-6 h-6 rounded-md bg-default-200" />
                    <Skeleton className="w-6 h-6 rounded-md bg-default-200" />
                </div>
            </TableCell>
        </TableRow>
    );
}
