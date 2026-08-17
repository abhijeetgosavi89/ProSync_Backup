"use client";
import React, { useRef, useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * VirtualizedTable - High-performance table for large datasets
 * Uses windowing to only render visible rows
 */
export function VirtualizedTable({
    data = [],
    columns = [],
    rowHeight = 48,
    headerHeight = 52,
    overscan = 5,
    className,
    onRowClick,
    isLoading = false,
    emptyMessage = "No data available",
    stickyHeader = true,
}) {
    const containerRef = useRef(null);
    const [scrollTop, setScrollTop] = useState(0);
    const [containerHeight, setContainerHeight] = useState(0);

    // Update container height on mount and resize
    useEffect(() => {
        const updateHeight = () => {
            if (containerRef.current) {
                setContainerHeight(containerRef.current.clientHeight);
            }
        };
        updateHeight();
        window.addEventListener("resize", updateHeight);
        return () => window.removeEventListener("resize", updateHeight);
    }, []);

    // Handle scroll
    const handleScroll = useCallback((e) => {
        setScrollTop(e.target.scrollTop);
    }, []);

    // Calculate visible range
    const totalHeight = data.length * rowHeight;
    const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const visibleCount = Math.ceil(containerHeight / rowHeight) + 2 * overscan;
    const endIndex = Math.min(data.length - 1, startIndex + visibleCount);

    // Get visible rows
    const visibleRows = data.slice(startIndex, endIndex + 1);
    const offsetY = startIndex * rowHeight;

    // Loading skeleton
    if (isLoading) {
        return (
            <div className={cn("border rounded-lg overflow-hidden", className)}>
                {/* Header skeleton */}
                <div className="bg-gray-50 dark:bg-gray-800 border-b p-3 flex gap-4">
                    {columns.map((_, i) => (
                        <Skeleton key={i} className="h-4 flex-1" />
                    ))}
                </div>
                {/* Row skeletons */}
                {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="p-3 border-b flex gap-4">
                        {columns.map((_, j) => (
                            <Skeleton key={j} className="h-4 flex-1" />
                        ))}
                    </div>
                ))}
            </div>
        );
    }

    // Empty state
    if (data.length === 0) {
        return (
            <div className={cn("border rounded-lg overflow-hidden", className)}>
                {/* Header */}
                <div
                    className="bg-gray-50 dark:bg-gray-800 border-b flex"
                    style={{ height: headerHeight }}
                >
                    {columns.map((col, i) => (
                        <div
                            key={i}
                            className="px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center"
                            style={{ width: col.width || "auto", flex: col.flex || 1 }}
                        >
                            {col.header}
                        </div>
                    ))}
                </div>
                {/* Empty message */}
                <div className="p-8 text-center text-gray-400">
                    {emptyMessage}
                </div>
            </div>
        );
    }

    return (
        <div className={cn("border rounded-lg overflow-hidden", className)}>
            {/* Sticky Header */}
            {stickyHeader && (
                <div
                    className="bg-gray-50 dark:bg-gray-800 border-b flex sticky top-0 z-10"
                    style={{ height: headerHeight }}
                >
                    {columns.map((col, i) => (
                        <div
                            key={i}
                            className="px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center"
                            style={{ width: col.width || "auto", flex: col.flex || 1 }}
                        >
                            {col.header}
                            {col.sortable && (
                                <span className="ml-1 text-gray-400">↕</span>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Scrollable body */}
            <div
                ref={containerRef}
                className="overflow-auto"
                style={{ height: `calc(100% - ${stickyHeader ? headerHeight : 0}px)` }}
                onScroll={handleScroll}
            >
                {/* Total height spacer */}
                <div style={{ height: totalHeight, position: "relative" }}>
                    {/* Visible rows */}
                    <div
                        style={{
                            position: "absolute",
                            top: offsetY,
                            left: 0,
                            right: 0,
                        }}
                    >
                        {visibleRows.map((row, i) => {
                            const actualIndex = startIndex + i;
                            return (
                                <div
                                    key={row._id || row.id || actualIndex}
                                    className={cn(
                                        "flex border-b hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors",
                                        onRowClick && "cursor-pointer"
                                    )}
                                    style={{ height: rowHeight }}
                                    onClick={() => onRowClick?.(row, actualIndex)}
                                >
                                    {columns.map((col, j) => (
                                        <div
                                            key={j}
                                            className="px-4 flex items-center text-sm text-gray-700 dark:text-gray-300"
                                            style={{ width: col.width || "auto", flex: col.flex || 1 }}
                                        >
                                            {col.render
                                                ? col.render(row[col.key], row, actualIndex)
                                                : row[col.key]}
                                        </div>
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Footer with row count */}
            <div className="bg-gray-50 dark:bg-gray-800 border-t px-4 py-2 text-xs text-gray-500">
                Showing {startIndex + 1} - {endIndex + 1} of {data.length} rows
            </div>
        </div>
    );
}

/**
 * useVirtualScroll - Hook for custom virtual scroll implementations
 */
export function useVirtualScroll({
    itemCount,
    itemHeight,
    containerHeight,
    overscan = 3,
}) {
    const [scrollTop, setScrollTop] = useState(0);

    const totalHeight = itemCount * itemHeight;
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const visibleCount = Math.ceil(containerHeight / itemHeight) + 2 * overscan;
    const endIndex = Math.min(itemCount - 1, startIndex + visibleCount);

    const handleScroll = useCallback((e) => {
        setScrollTop(e.target.scrollTop);
    }, []);

    return {
        totalHeight,
        startIndex,
        endIndex,
        offsetY: startIndex * itemHeight,
        handleScroll,
        visibleCount: endIndex - startIndex + 1,
    };
}

export default VirtualizedTable;
