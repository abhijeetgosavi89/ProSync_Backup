"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    Search,
    X,
    Copy,
    Check,
    List,
    LayoutGrid,
    ShieldAlert,
    RefreshCw,
    Tags,
    Info,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * ReadOnlyErrorList - Read-only error codes directory for Employees and Admins.
 *
 * Features:
 * - Tabs for each error category + "All" tab at the end
 * - Displays Error Code and Description (only if description is added)
 * - Real-time search across Error Code, Description, and Category
 * - Card View (grid) & Table View (compact list)
 * - One-click Copy error code to clipboard
 * - Read-only (no Add/Edit/Delete actions)
 */
export default function ReadOnlyErrorList() {
    const user = useSelector((state) => state.user.user);
    const token = user?.token;

    const [errors, setErrors] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [activeTab, setActiveTab] = useState("all"); // 'all' or categoryId / categoryName
    const [viewMode, setViewMode] = useState("grid"); // 'grid' | 'table'
    const [copiedCode, setCopiedCode] = useState(null);

    // Fetch errors and categories
    const fetchData = useCallback(async (isRefresh = false) => {
        if (!token) return;

        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        try {
            // Fetch all active errors
            const [errorsRes, categoriesRes] = await Promise.all([
                PostCall("error/get-all-errors-v2", { page: 1, limit: 3000, filter: "active" }, token, { silent: true }),
                GetCall("error-category?includeInactive=true", null, token, { silent: true }).catch(() => null),
            ]);

            let rawErrors = [];
            if (errorsRes?.status === 200 && errorsRes?.data?.errors) {
                rawErrors = errorsRes.data.errors;
            }

            setErrors(rawErrors);

            let rawCategories = [];
            if (categoriesRes?.data?.data && Array.isArray(categoriesRes.data.data)) {
                rawCategories = categoriesRes.data.data.filter((c) => c.isActive !== false);
            }

            // Extract unique categories from error records to ensure all categories with errors are represented
            const categoryMap = new Map();

            // First add explicitly configured categories
            rawCategories.forEach((cat) => {
                const key = cat._id || cat.name;
                categoryMap.set(key, {
                    id: cat._id,
                    name: cat.name,
                    code: cat.code || "",
                    color: cat.color || "#6366F1",
                    description: cat.description || "",
                });
            });

            // Also check error records for any populated categories
            rawErrors.forEach((err) => {
                if (err.category && typeof err.category === "object" && err.category.name) {
                    const catId = err.category._id || err.category.name;
                    if (!categoryMap.has(catId)) {
                        categoryMap.set(catId, {
                            id: err.category._id || catId,
                            name: err.category.name,
                            code: err.category.code || "",
                            color: err.category.color || "#6366F1",
                            description: err.category.description || "",
                        });
                    }
                }
            });

            setCategories(Array.from(categoryMap.values()));
        } catch (error) {
            console.error("Failed to load error codes:", error);
            toast.error("Failed to load error codes");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [token]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Copy error code to clipboard
    const handleCopy = (code, e) => {
        e?.stopPropagation?.();
        if (!code) return;
        navigator.clipboard.writeText(code);
        setCopiedCode(code);
        toast.success(`Copied "${code}" to clipboard`);
        setTimeout(() => {
            setCopiedCode((prev) => (prev === code ? null : prev));
        }, 2000);
    };

    // Normalize error item for UI
    const normalizedErrors = useMemo(() => {
        return errors.map((err) => {
            let catName = "Uncategorized";
            let catColor = "#6B7280";
            let catId = "uncategorized";
            let catCode = "";

            if (err.category) {
                if (typeof err.category === "object") {
                    catName = err.category.name || "Uncategorized";
                    catColor = err.category.color || "#6366F1";
                    catId = err.category._id || err.category.name || "uncategorized";
                    catCode = err.category.code || "";
                } else if (typeof err.category === "string") {
                    const matchedCat = categories.find((c) => c.id === err.category || c.name === err.category);
                    if (matchedCat) {
                        catName = matchedCat.name;
                        catColor = matchedCat.color;
                        catId = matchedCat.id;
                        catCode = matchedCat.code;
                    }
                }
            }

            const cleanDescription = (err.description || "").trim();
            const hasDescription = cleanDescription.length > 0;

            return {
                _id: err._id,
                errorTypeId: err.errorTypeId || "",
                description: cleanDescription,
                hasDescription,
                categoryName: catName,
                categoryColor: catColor,
                categoryId: catId,
                categoryCode: catCode,
                textColor: err.textColor || catColor,
                original: err,
            };
        });
    }, [errors, categories]);

    // Categories list enriched with error counts
    const categoryTabs = useMemo(() => {
        // Group errors by categoryId / categoryName
        const counts = {};
        normalizedErrors.forEach((err) => {
            counts[err.categoryId] = (counts[err.categoryId] || 0) + 1;
            counts[err.categoryName] = (counts[err.categoryName] || 0) + 1;
        });

        // Built category list
        const list = categories.map((cat) => ({
            id: cat.id || cat.name,
            name: cat.name,
            color: cat.color || "#6366F1",
            code: cat.code,
            count: counts[cat.id] || counts[cat.name] || 0,
        }));

        // Check if there are any Uncategorized items not in categories
        const uncatCount = counts["uncategorized"] || counts["Uncategorized"] || 0;
        if (uncatCount > 0 && !list.some((c) => c.name.toLowerCase() === "uncategorized")) {
            list.push({
                id: "uncategorized",
                name: "Uncategorized",
                color: "#6B7280",
                code: "UNCAT",
                count: uncatCount,
            });
        }

        // Sort categories by name
        list.sort((a, b) => a.name.localeCompare(b.name));

        return list;
    }, [categories, normalizedErrors]);

    // Filter errors based on active tab and search query
    const filteredErrors = useMemo(() => {
        let result = normalizedErrors;

        // Filter by category tab (if not 'all')
        if (activeTab !== "all") {
            result = result.filter(
                (err) => err.categoryId === activeTab || err.categoryName.toLowerCase() === activeTab.toLowerCase()
            );
        }

        // Filter by search query
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase().trim();
            result = result.filter(
                (err) =>
                    err.errorTypeId.toLowerCase().includes(query) ||
                    (err.hasDescription && err.description.toLowerCase().includes(query)) ||
                    err.categoryName.toLowerCase().includes(query) ||
                    (err.categoryCode && err.categoryCode.toLowerCase().includes(query))
            );
        }

        // Sort alphabetically by error code
        return result.sort((a, b) =>
            a.errorTypeId.localeCompare(b.errorTypeId, undefined, { numeric: true, sensitivity: "base" })
        );
    }, [normalizedErrors, activeTab, searchQuery]);

    // Active category object for description/header info
    const currentCategoryInfo = useMemo(() => {
        if (activeTab === "all") return null;
        return categoryTabs.find((c) => c.id === activeTab || c.name.toLowerCase() === activeTab.toLowerCase());
    }, [activeTab, categoryTabs]);

    return (
        <div className="space-y-4">
            {/* Header Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 shadow-sm">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                            <ShieldAlert className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                Error Directory
                                <Badge variant="secondary" className="text-xs font-semibold">
                                    {errors.length} {errors.length === 1 ? "Code" : "Codes"}
                                </Badge>
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Standard error codes and descriptions categorized for quality tracking
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right actions: Search + View toggle + Refresh */}
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Search Input */}
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder="Search error code or description..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9 pr-8 h-9 text-xs bg-gray-50/80 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery("")}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5"
                                title="Clear search"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* View Mode Toggle */}
                    <div className="flex items-center p-1 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200/60 dark:border-gray-700">
                        <button
                            type="button"
                            onClick={() => setViewMode("grid")}
                            className={cn(
                                "p-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1",
                                viewMode === "grid"
                                    ? "bg-white dark:bg-gray-900 text-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                            title="Grid View"
                        >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Cards</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("table")}
                            className={cn(
                                "p-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1",
                                viewMode === "table"
                                    ? "bg-white dark:bg-gray-900 text-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                            title="Table View"
                        >
                            <List className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">List</span>
                        </button>
                    </div>

                    {/* Refresh Button */}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fetchData(true)}
                        disabled={refreshing}
                        className="h-9 px-3 gap-1.5 text-xs border-gray-200 dark:border-gray-700"
                    >
                        <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
                        <span className="hidden sm:inline">Refresh</span>
                    </Button>
                </div>
            </div>

            {/* Category Tabs: Categories first + "All" option at the very end */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-700">
                {categoryTabs.map((cat) => {
                    const isActive = activeTab === cat.id;
                    return (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => setActiveTab(cat.id)}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 border",
                                isActive
                                    ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm border-gray-300 dark:border-gray-600 ring-1 ring-black/5 dark:ring-white/5"
                                    : "bg-gray-50/70 dark:bg-gray-800/40 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 border-transparent"
                            )}
                        >
                            <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white dark:ring-gray-800 shadow-sm"
                                style={{ backgroundColor: cat.color }}
                            />
                            <span>{cat.name}</span>
                            <span
                                className={cn(
                                    "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                                    isActive
                                        ? "bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                                        : "bg-gray-200/80 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                                )}
                            >
                                {cat.count}
                            </span>
                        </button>
                    );
                })}

                {/* "All" Option at the end as explicitly requested */}
                <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className={cn(
                        "flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 border ml-auto sm:ml-0",
                        activeTab === "all"
                            ? "bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-md shadow-rose-500/20 border-transparent"
                            : "bg-gray-50/70 dark:bg-gray-800/40 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 border-dashed border-gray-300 dark:border-gray-700"
                    )}
                >
                    <Tags className="w-3.5 h-3.5" />
                    <span>All Errors</span>
                    <span
                        className={cn(
                            "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                            activeTab === "all"
                                ? "bg-white/20 text-white"
                                : "bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                        )}
                    >
                        {errors.length}
                    </span>
                </button>
            </div>

            {/* Content Area */}
            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 py-6">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <div
                            key={i}
                            className="h-28 rounded-2xl bg-gray-100 dark:bg-gray-800 animate-pulse border border-gray-200/60 dark:border-gray-700/60"
                        />
                    ))}
                </div>
            ) : filteredErrors.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center bg-white dark:bg-gray-900/60 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 p-6">
                    <div className="p-3 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400 mb-3">
                        <ShieldAlert className="w-8 h-8 opacity-40" />
                    </div>
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No error codes found</h3>
                    <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                        {searchQuery
                            ? `No error codes matching "${searchQuery}" in ${
                                  activeTab === "all" ? "any category" : currentCategoryInfo?.name || "this category"
                              }`
                            : "There are currently no active error codes in this category."}
                    </p>
                    {searchQuery && (
                        <Button
                            variant="link"
                            size="sm"
                            onClick={() => setSearchQuery("")}
                            className="mt-2 text-xs text-rose-600 dark:text-rose-400"
                        >
                            Clear search
                        </Button>
                    )}
                </div>
            ) : viewMode === "grid" ? (
                /* ── Card Grid View ────────────────────────────────────────── */
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                    {filteredErrors.map((err) => (
                        <div
                            key={err._id}
                            className="group relative flex flex-col justify-between p-3.5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200/80 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 hover:shadow-md transition-all duration-200 overflow-hidden"
                        >
                            {/* Top category accent bar */}
                            <div
                                className="absolute top-0 left-0 right-0 h-1 opacity-80 group-hover:opacity-100 transition-opacity"
                                style={{ backgroundColor: err.categoryColor }}
                            />

                            <div>
                                {/* Header: Error Code + Copy Button */}
                                <div className="flex items-center justify-between gap-2 mb-1.5 pt-0.5">
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ backgroundColor: err.textColor }}
                                        />
                                        <span className="font-mono font-bold text-sm text-gray-900 dark:text-white tracking-tight">
                                            {err.errorTypeId}
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={(e) => handleCopy(err.errorTypeId, e)}
                                        className="p-1 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                                        title="Copy error code"
                                    >
                                        {copiedCode === err.errorTypeId ? (
                                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                                        ) : (
                                            <Copy className="w-3.5 h-3.5" />
                                        )}
                                    </button>
                                </div>

                                {/* Description: ONLY RENDERED IF DESCRIPTION IS ADDED */}
                                {err.hasDescription ? (
                                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed break-words line-clamp-3">
                                        {err.description}
                                    </p>
                                ) : null}
                            </div>

                            {/* Footer: Category Pill (useful in 'All' tab or multi-category view) */}
                            <div className="mt-3 pt-2 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
                                <div className="flex items-center gap-1.5 truncate">
                                    <span
                                        className="w-1.5 h-1.5 rounded-full shrink-0"
                                        style={{ backgroundColor: err.categoryColor }}
                                    />
                                    <span className="truncate font-medium">{err.categoryName}</span>
                                </div>

                                {err.categoryCode && (
                                    <span className="text-[10px] font-mono text-gray-400 uppercase">
                                        {err.categoryCode}
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                /* ── Compact Table List View ───────────────────────────────── */
                <Card className="rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-sm overflow-hidden bg-white dark:bg-gray-900">
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-200/80 dark:border-gray-800 text-gray-600 dark:text-gray-300 font-semibold">
                                    <tr>
                                        <th className="py-3 px-4 w-36">Error Code</th>
                                        <th className="py-3 px-4 w-48">Category</th>
                                        <th className="py-3 px-4">Description</th>
                                        <th className="py-3 px-4 text-right w-20">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {filteredErrors.map((err) => (
                                        <tr
                                            key={err._id}
                                            className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30 transition-colors group"
                                        >
                                            <td className="py-2.5 px-4 font-mono font-bold text-gray-900 dark:text-white">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: err.textColor }}
                                                    />
                                                    <span>{err.errorTypeId}</span>
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-4">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: err.categoryColor }}
                                                    />
                                                    <span className="font-medium text-gray-700 dark:text-gray-300">
                                                        {err.categoryName}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-4 text-gray-600 dark:text-gray-300">
                                                {/* ONLY DISPLAY DESCRIPTION IF ADDED */}
                                                {err.hasDescription ? (
                                                    <span>{err.description}</span>
                                                ) : (
                                                    <span className="text-gray-400 italic text-[11px]">—</span>
                                                )}
                                            </td>
                                            <td className="py-2.5 px-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleCopy(err.errorTypeId, e)}
                                                    className="p-1 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                                    title="Copy code"
                                                >
                                                    {copiedCode === err.errorTypeId ? (
                                                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                                                    ) : (
                                                        <Copy className="w-3.5 h-3.5" />
                                                    )}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Results footer info */}
            {!loading && filteredErrors.length > 0 && (
                <div className="text-xs text-gray-400 dark:text-gray-500 text-center pt-2">
                    Showing {filteredErrors.length} of {errors.length} error codes
                    {activeTab !== "all" && ` in ${currentCategoryInfo?.name || "selected category"}`}
                    {searchQuery && ` matching "${searchQuery}"`}
                </div>
            )}
        </div>
    );
}
