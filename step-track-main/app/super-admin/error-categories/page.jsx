"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Tags,
    Plus,
    Pencil,
    Trash2,
    RefreshCw,
    Search,
    Sparkles,
    ShieldAlert,
    ListChecks,
} from "lucide-react";
import ErrorManagementTab from "@/app/super-admin/error/components/Error";

// ─── Color palette for category picker ────────────────────────────────────────
const COLOR_OPTIONS = [
    "#EF4444", "#F59E0B", "#10B981", "#3B82F6",
    "#8B5CF6", "#EC4899", "#6366F1", "#14B8A6",
];

// ─── Tab IDs ──────────────────────────────────────────────────────────────────
const TAB_CODES = "codes";
const TAB_CATEGORIES = "categories";

function ErrorManagementPage() {
    const user = useSelector((state) => state.user.user);

    // ── Tab state ──────────────────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState(TAB_CODES);

    // ── Category state ─────────────────────────────────────────────────────────
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null);
    const [formData, setFormData] = useState({
        name: "", code: "", description: "", color: "#6366F1", isActive: true,
    });
    const [saving, setSaving] = useState(false);

    // ── Error Codes: expose trigger for "Add Error Code" header button ─────────
    const [triggerAddError, setTriggerAddError] = useState(false);

    // ── Fetch categories ───────────────────────────────────────────────────────
    const fetchCategories = async () => {
        try {
            setLoading(true);
            const response = await GetCall("error-category?includeInactive=true", null, user?.token);
            if (response?.data?.success) {
                setCategories(response.data.data);
            }
        } catch (error) {
            console.error("Error fetching categories:", error);
            toast.error("Failed to load error categories");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (user?.token) fetchCategories();
    }, [user?.token]);

    // ── Filtered categories ────────────────────────────────────────────────────
    const filteredCategories = useMemo(() => {
        if (!searchQuery) return categories;
        const query = searchQuery.toLowerCase();
        return categories.filter(
            (cat) =>
                cat.name.toLowerCase().includes(query) ||
                cat.code.toLowerCase().includes(query) ||
                cat.description?.toLowerCase().includes(query)
        );
    }, [categories, searchQuery]);

    // ── Open category modal ────────────────────────────────────────────────────
    const openCategoryModal = (category = null) => {
        if (category) {
            setEditingCategory(category);
            setFormData({
                name: category.name,
                code: category.code,
                description: category.description || "",
                color: category.color,
                isActive: category.isActive,
            });
        } else {
            setEditingCategory(null);
            setFormData({ name: "", code: "", description: "", color: "#6366F1", isActive: true });
        }
        setShowCategoryModal(true);
    };

    // ── Save category ──────────────────────────────────────────────────────────
    const handleCategorySubmit = async (e) => {
        e.preventDefault();
        if (!formData.name.trim() || !formData.code.trim()) {
            toast.error("Name and Code are required");
            return;
        }
        setSaving(true);
        try {
            const payload = {
                ...formData,
                code: formData.code.toUpperCase(),
                createdBy: user?._id,
                updatedBy: user?._id,
            };
            if (editingCategory) {
                await PutCall(`error-category/${editingCategory._id}`, payload, user?.token);
                toast.success("Category updated successfully");
            } else {
                await PostCall("error-category", payload, user?.token);
                toast.success("Category created successfully");
            }
            setShowCategoryModal(false);
            fetchCategories();
        } catch (error) {
            console.error("Error saving category:", error);
            toast.error(error.response?.data?.message || "Failed to save category");
        } finally {
            setSaving(false);
        }
    };

    // ── Delete category ────────────────────────────────────────────────────────
    const handleCategoryDelete = async (category) => {
        if (!confirm(`Delete category "${category.name}"?`)) return;
        try {
            await DeleteCall(`error-category/${category._id}`, { updatedBy: user?._id }, user?.token);
            toast.success("Category deleted successfully");
            fetchCategories();
        } catch (error) {
            console.error("Error deleting category:", error);
            toast.error("Failed to delete category");
        }
    };

    // ── Seed defaults ──────────────────────────────────────────────────────────
    const seedCategories = async () => {
        try {
            await PostCall("error-category/seed", { createdBy: user?._id }, user?.token);
            toast.success("Default categories created");
            fetchCategories();
        } catch (error) {
            toast.error("Failed to seed categories");
        }
    };

    // ── Dynamic header action ──────────────────────────────────────────────────
    const handleAddAction = () => {
        if (activeTab === TAB_CODES) {
            setTriggerAddError(true);
        } else {
            openCategoryModal();
        }
    };

    const tabs = [
        {
            id: TAB_CODES,
            label: "Error Codes",
            icon: <ListChecks className="w-4 h-4" />,
            description: "Create and manage individual error codes",
        },
        {
            id: TAB_CATEGORIES,
            label: "Error Categories",
            icon: <Tags className="w-4 h-4" />,
            description: "Manage error category types",
        },
    ];

    return (
        <div className="p-4 lg:p-6 space-y-5 max-w-[1400px] mx-auto">

            {/* ── Header ────────────────────────────────────────────────────── */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-gradient-to-r from-rose-500/10 via-red-500/10 to-orange-500/10 dark:from-rose-900/20 dark:via-red-900/20 dark:to-orange-900/20 p-5 rounded-2xl border border-rose-200/40 dark:border-rose-800/30">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-lg shadow-rose-500/30">
                        <ShieldAlert className="w-7 h-7" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            Error Management
                            <Badge className="bg-gradient-to-r from-rose-500 to-red-600 text-white border-0 text-xs">
                                <Sparkles className="w-3 h-3 mr-1" />
                                Admin
                            </Badge>
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                            {activeTab === TAB_CODES
                                ? "Create, edit and manage individual error codes for quality tracking"
                                : "Manage error category labels used across the system"
                            }
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {activeTab === TAB_CATEGORIES && (
                        <Button variant="outline" onClick={fetchCategories} className="gap-2">
                            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </Button>
                    )}
                    {activeTab === TAB_CATEGORIES && categories.length === 0 && (
                        <Button variant="outline" onClick={seedCategories} className="gap-2">
                            <Sparkles className="w-4 h-4" />
                            Add Defaults
                        </Button>
                    )}
                    <Button
                        onClick={handleAddAction}
                        className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white gap-2 shadow-md shadow-rose-500/20"
                    >
                        <Plus className="w-4 h-4" />
                        {activeTab === TAB_CODES ? "Add Error Code" : "Add Category"}
                    </Button>
                </div>
            </div>

            {/* ── Premium Tabs ───────────────────────────────────────────────── */}
            <div className="flex gap-1 p-1 bg-gray-100/80 dark:bg-gray-800/60 rounded-xl w-fit border border-gray-200/60 dark:border-gray-700/50">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                            activeTab === tab.id
                                ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm border border-gray-200/60 dark:border-gray-700"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                        }`}
                    >
                        <span className={activeTab === tab.id ? "text-rose-500" : ""}>{tab.icon}</span>
                        {tab.label}
                        {tab.id === TAB_CATEGORIES && categories.length > 0 && (
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                activeTab === tab.id
                                    ? "bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
                                    : "bg-gray-200 dark:bg-gray-700 text-gray-500"
                            }`}>
                                {categories.length}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            {/* ── Tab Content ────────────────────────────────────────────────── */}
            <div className="min-h-[400px]">

                {/* Tab 1: Error Codes */}
                <div className={activeTab === TAB_CODES ? "block" : "hidden"}>
                    <ErrorManagementTab
                        externalAddTrigger={triggerAddError}
                        onAddTriggered={() => setTriggerAddError(false)}
                    />
                </div>

                {/* Tab 2: Error Categories */}
                <div className={activeTab === TAB_CATEGORIES ? "block" : "hidden"}>
                    {/* Search */}
                    <div className="relative max-w-md mb-4">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder="Search categories..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-10"
                        />
                    </div>

                    <Card className="border border-gray-200/60 dark:border-gray-700/50 shadow-sm">
                        <CardContent className="p-0">
                            {loading ? (
                                <div className="p-6 space-y-4">
                                    {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
                                </div>
                            ) : filteredCategories.length === 0 ? (
                                <div className="p-12 text-center text-gray-500">
                                    <Tags className="w-12 h-12 mx-auto mb-4 opacity-30" />
                                    <p className="font-medium">No categories found</p>
                                    {categories.length === 0 && (
                                        <Button variant="link" onClick={seedCategories} className="mt-2">
                                            Create default categories
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-gray-50/60 dark:bg-gray-800/40">
                                            <TableHead className="font-semibold">Category</TableHead>
                                            <TableHead className="font-semibold">Code</TableHead>
                                            <TableHead className="font-semibold">Description</TableHead>
                                            <TableHead className="font-semibold">Status</TableHead>
                                            <TableHead className="text-right font-semibold">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredCategories.map((category) => (
                                            <TableRow key={category._id} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30 transition-colors">
                                                <TableCell>
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className="w-3.5 h-3.5 rounded-full ring-2 ring-offset-1 ring-white dark:ring-gray-800 shadow-sm"
                                                            style={{ backgroundColor: category.color }}
                                                        />
                                                        <span className="font-medium text-gray-900 dark:text-white">{category.name}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="font-mono text-xs">{category.code}</Badge>
                                                </TableCell>
                                                <TableCell className="max-w-[300px] truncate text-gray-500 text-sm">
                                                    {category.description || "—"}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        className={category.isActive
                                                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 border-0"
                                                            : "bg-gray-100 text-gray-500 dark:bg-gray-800 border-0"
                                                        }
                                                    >
                                                        {category.isActive ? "Active" : "Inactive"}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                            onClick={() => openCategoryModal(category)}
                                                        >
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                            onClick={() => handleCategoryDelete(category)}
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ── Create/Edit Category Modal ─────────────────────────────────── */}
            <Dialog open={showCategoryModal} onOpenChange={setShowCategoryModal}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {editingCategory ? <Pencil className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                            {editingCategory ? "Edit Category" : "New Error Category"}
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleCategorySubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="cat-name">Name *</Label>
                            <Input
                                id="cat-name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g. Dimensional Error"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="cat-code">Code * (2–10 chars)</Label>
                            <Input
                                id="cat-code"
                                value={formData.code}
                                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                placeholder="e.g. DIM"
                                maxLength={10}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="cat-desc">Description</Label>
                            <Textarea
                                id="cat-desc"
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                placeholder="Brief description of when this category applies"
                                rows={3}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Color</Label>
                            <div className="flex flex-wrap gap-2 items-center">
                                {COLOR_OPTIONS.map((color) => (
                                    <button
                                        key={color}
                                        type="button"
                                        className={`w-7 h-7 rounded-full border-2 transition-all ${
                                            formData.color === color
                                                ? "border-gray-800 dark:border-white scale-110 shadow-md"
                                                : "border-transparent hover:scale-105"
                                        }`}
                                        style={{ backgroundColor: color }}
                                        onClick={() => setFormData({ ...formData, color })}
                                    />
                                ))}
                                <Input
                                    type="color"
                                    value={formData.color}
                                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                    className="w-7 h-7 p-0 border-0 cursor-pointer rounded-full overflow-hidden"
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-between py-1">
                            <Label htmlFor="cat-active" className="cursor-pointer">Active</Label>
                            <Switch
                                id="cat-active"
                                checked={formData.isActive}
                                onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                            />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setShowCategoryModal(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={saving}
                                className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white"
                            >
                                {saving ? "Saving..." : editingCategory ? "Update Category" : "Create Category"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default isAuth(ErrorManagementPage, ["admin", "super", "super developer", "Admin", "Super", "Super Developer"]);
