"use client";
import React, { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Search,
    MoreVertical,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    Filter,
    RefreshCw,
} from "lucide-react";
import { EmptyState } from "@/components/ui/stat-components";

/**
 * EnhancedDataTable - Modern data table with sorting, filtering, pagination
 * Replacement for HeroUI CustomTable using shadcn/ui
 */
export default function EnhancedDataTable({
    data = [],
    columns = [],
    isLoading = false,
    onRowClick,
    onEdit,
    onDelete,
    onRefresh,
    searchPlaceholder = "Search...",
    searchKeys = [],
    showPagination = true,
    pageSize: defaultPageSize = 10,
    selectable = false,
    onSelectionChange,
    actions = [],
    emptyMessage = "No data found",
    emptyIcon,
    className,
}) {
    const [search, setSearch] = useState("");
    const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(defaultPageSize);
    const [selectedRows, setSelectedRows] = useState(new Set());

    // Filter and sort data
    const processedData = useMemo(() => {
        let result = [...data];

        // Search filter
        if (search && searchKeys.length > 0) {
            const lowerSearch = search.toLowerCase();
            result = result.filter((item) =>
                searchKeys.some((key) =>
                    String(item[key] || "").toLowerCase().includes(lowerSearch)
                )
            );
        }

        // Sorting
        if (sortConfig.key) {
            result.sort((a, b) => {
                const aVal = a[sortConfig.key] ?? "";
                const bVal = b[sortConfig.key] ?? "";

                if (aVal < bVal) return sortConfig.direction === "asc" ? -1 : 1;
                if (aVal > bVal) return sortConfig.direction === "asc" ? 1 : -1;
                return 0;
            });
        }

        return result;
    }, [data, search, searchKeys, sortConfig]);

    // Pagination
    const totalPages = Math.ceil(processedData.length / pageSize);
    const paginatedData = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return processedData.slice(start, start + pageSize);
    }, [processedData, currentPage, pageSize]);

    // Handle sort
    const handleSort = (key) => {
        setSortConfig((prev) => ({
            key,
            direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
        }));
    };

    // Handle selection
    const handleSelectAll = () => {
        if (selectedRows.size === paginatedData.length) {
            setSelectedRows(new Set());
        } else {
            setSelectedRows(new Set(paginatedData.map((_, i) => i)));
        }
        onSelectionChange?.(selectedRows);
    };

    const handleSelectRow = (index) => {
        const newSelected = new Set(selectedRows);
        if (newSelected.has(index)) {
            newSelected.delete(index);
        } else {
            newSelected.add(index);
        }
        setSelectedRows(newSelected);
        onSelectionChange?.(newSelected);
    };

    // Get sort icon
    const getSortIcon = (key) => {
        if (sortConfig.key !== key) return <ArrowUpDown className="w-4 h-4 opacity-50" />;
        return sortConfig.direction === "asc"
            ? <ArrowUp className="w-4 h-4" />
            : <ArrowDown className="w-4 h-4" />;
    };

    // Loading skeleton
    if (isLoading) {
        return (
            <div className={cn("border rounded-lg overflow-hidden", className)}>
                {/* Search skeleton */}
                <div className="p-4 border-b flex gap-4">
                    <Skeleton className="h-10 w-64" />
                    <Skeleton className="h-10 w-32" />
                </div>
                {/* Header skeleton */}
                <div className="bg-gray-50 dark:bg-gray-800 p-3 flex gap-4">
                    {columns.map((_, i) => (
                        <Skeleton key={i} className="h-4 flex-1" />
                    ))}
                </div>
                {/* Row skeletons */}
                {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="p-3 border-b flex gap-4">
                        {columns.map((_, j) => (
                            <Skeleton key={j} className="h-4 flex-1" />
                        ))}
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className={cn("border rounded-lg overflow-hidden bg-white dark:bg-gray-900", className)}>
            {/* Toolbar */}
            <div className="p-4 border-b flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <div className="flex gap-2 flex-1">
                    {/* Search */}
                    <div className="relative flex-1 max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder={searchPlaceholder}
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="pl-9"
                        />
                    </div>
                </div>

                <div className="flex gap-2">
                    {/* Refresh button */}
                    {onRefresh && (
                        <Button variant="outline" size="icon" onClick={onRefresh}>
                            <RefreshCw className="w-4 h-4" />
                        </Button>
                    )}

                    {/* Custom actions */}
                    {actions.map((action, i) => (
                        <Button key={i} variant={action.variant || "default"} onClick={action.onClick}>
                            {action.icon && <action.icon className="w-4 h-4 mr-2" />}
                            {action.label}
                        </Button>
                    ))}
                </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-gray-50 dark:bg-gray-800 border-b">
                        <tr>
                            {selectable && (
                                <th className="w-12 px-4 py-3">
                                    <input
                                        type="checkbox"
                                        checked={selectedRows.size === paginatedData.length && paginatedData.length > 0}
                                        onChange={handleSelectAll}
                                        className="rounded border-gray-300"
                                    />
                                </th>
                            )}
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    className={cn(
                                        "px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide",
                                        col.sortable && "cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                                    )}
                                    style={{ width: col.width }}
                                    onClick={() => col.sortable && handleSort(col.key)}
                                >
                                    <div className="flex items-center gap-2">
                                        {col.header}
                                        {col.sortable && getSortIcon(col.key)}
                                    </div>
                                </th>
                            ))}
                            {(onEdit || onDelete) && (
                                <th className="w-20 px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                                    Actions
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                        {paginatedData.length > 0 ? (
                            paginatedData.map((row, index) => (
                                <tr
                                    key={row._id || row.id || index}
                                    className={cn(
                                        "hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors",
                                        onRowClick && "cursor-pointer",
                                        selectedRows.has(index) && "bg-blue-50 dark:bg-blue-900/20"
                                    )}
                                    onClick={() => onRowClick?.(row, index)}
                                >
                                    {selectable && (
                                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                            <input
                                                type="checkbox"
                                                checked={selectedRows.has(index)}
                                                onChange={() => handleSelectRow(index)}
                                                className="rounded border-gray-300"
                                            />
                                        </td>
                                    )}
                                    {columns.map((col) => (
                                        <td key={col.key} className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                                            {col.render ? col.render(row[col.key], row, index) : row[col.key]}
                                        </td>
                                    ))}
                                    {(onEdit || onDelete) && (
                                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8">
                                                        <MoreVertical className="w-4 h-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    {onEdit && (
                                                        <DropdownMenuItem onClick={() => onEdit(row)}>
                                                            Edit
                                                        </DropdownMenuItem>
                                                    )}
                                                    {onDelete && (
                                                        <DropdownMenuItem
                                                            onClick={() => onDelete(row)}
                                                            className="text-red-600"
                                                        >
                                                            Delete
                                                        </DropdownMenuItem>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </td>
                                    )}
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={columns.length + (selectable ? 1 : 0) + (onEdit || onDelete ? 1 : 0)}>
                                    <EmptyState title={emptyMessage} icon={emptyIcon} />
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {showPagination && processedData.length > 0 && (
                <div className="px-4 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-gray-500">
                    <div className="flex items-center gap-2">
                        <span>Rows per page:</span>
                        <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setCurrentPage(1); }}>
                            <SelectTrigger className="w-16 h-8">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="5">5</SelectItem>
                                <SelectItem value="10">10</SelectItem>
                                <SelectItem value="25">25</SelectItem>
                                <SelectItem value="50">50</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex items-center gap-4">
                        <span>
                            {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, processedData.length)} of {processedData.length}
                        </span>
                        <div className="flex gap-1">
                            <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setCurrentPage(1)}
                                disabled={currentPage === 1}
                            >
                                <ChevronsLeft className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                            >
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setCurrentPage(totalPages)}
                                disabled={currentPage === totalPages}
                            >
                                <ChevronsRight className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
