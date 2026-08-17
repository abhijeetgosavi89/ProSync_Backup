"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import { useOrderTypes } from "@/hooks/useOrderTypes";
import { useTeams } from "@/hooks/useTeams";
import { getPermissions } from "@/app/utilities/permissions";
import { toast } from "sonner";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Plus,
    Edit,
    Trash2,
    Tag,
    RefreshCw,
    Search,
    Check,
    X,
    Clock,
    ListTodo,
    GripVertical,
    Users
} from "lucide-react";

// Task Category Editor Component
function TaskCategoryEditor({ categories, onChange, disabled = false }) {
    const [newCategory, setNewCategory] = useState({ name: "", defaultHours: 0 });

    const addCategory = () => {
        if (!newCategory.name.trim()) {
            toast.error("Please enter a category name");
            return;
        }
        const updated = [...(categories || []), {
            name: newCategory.name.trim(),
            defaultHours: parseFloat(newCategory.defaultHours) || 0
        }];
        onChange(updated);
        setNewCategory({ name: "", defaultHours: 0 });
    };

    const removeCategory = (index) => {
        const updated = categories.filter((_, i) => i !== index);
        onChange(updated);
    };

    const updateCategory = (index, field, value) => {
        const updated = [...categories];
        updated[index] = {
            ...updated[index],
            [field]: field === "defaultHours" ? (parseFloat(value) || 0) : value
        };
        onChange(updated);
    };

    const totalHours = (categories || []).reduce((sum, cat) => sum + (parseFloat(cat.defaultHours) || 0), 0);

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <label className="text-sm font-medium flex items-center gap-2">
                    <ListTodo className="w-4 h-4" />
                    Task Categories
                </label>
                <Badge variant="outline" className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Total: {totalHours.toFixed(1)}h
                </Badge>
            </div>

            {/* Existing Categories */}
            <div className="space-y-2 max-h-[200px] overflow-y-auto">
                {(categories || []).map((cat, index) => (
                    <div
                        key={index}
                        className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-lg group"
                    >
                        <GripVertical className="w-4 h-4 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        <Input
                            value={cat.name}
                            onChange={(e) => updateCategory(index, "name", e.target.value)}
                            placeholder="Category name"
                            className="flex-1"
                            disabled={disabled}
                        />
                        <Input
                            type="number"
                            value={cat.defaultHours}
                            onChange={(e) => updateCategory(index, "defaultHours", e.target.value)}
                            className="w-20"
                            step="0.5"
                            min="0"
                            disabled={disabled}
                        />
                        <span className="text-xs text-gray-500 w-6">hrs</span>
                        {!disabled && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removeCategory(index)}
                                className="text-red-500 hover:text-red-700 p-1 h-auto"
                            >
                                <X className="w-4 h-4" />
                            </Button>
                        )}
                    </div>
                ))}
            </div>

            {/* Add New Category */}
            {!disabled && (
                <div className="flex items-center gap-2 p-2 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                    <Input
                        value={newCategory.name}
                        onChange={(e) => setNewCategory(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="New category name"
                        className="flex-1"
                        onKeyDown={(e) => e.key === "Enter" && addCategory()}
                    />
                    <Input
                        type="number"
                        value={newCategory.defaultHours}
                        onChange={(e) => setNewCategory(prev => ({ ...prev, defaultHours: e.target.value }))}
                        className="w-20"
                        placeholder="0"
                        step="0.5"
                        min="0"
                    />
                    <span className="text-xs text-gray-500 w-6">hrs</span>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={addCategory}
                        className="p-1 h-auto"
                    >
                        <Plus className="w-4 h-4" />
                    </Button>
                </div>
            )}

            {(!categories || categories.length === 0) && (
                <p className="text-xs text-gray-500 text-center py-2">
                    No task categories defined. Add categories to break down work into trackable items.
                </p>
            )}
        </div>
    );
}

export default function OrderTypesPage() {
    const user = useSelector((state) => state.user.user);
    const queryClient = useQueryClient();
    const permissions = getPermissions(user?.userRole, "orderTypes") || { canView: true, canAdd: true, canEdit: true, canDelete: true };

    // State
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingType, setEditingType] = useState(null);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [selectedType, setSelectedType] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [formData, setFormData] = useState({
        name: "",
        color: "#3B82F6",
        description: "",
        taskCategories: [],
        teams: [] // Updated to support multiple teams
    });

    // Fetch Order Types (Real Backend)
    const { orderTypes, isLoading, refetch } = useOrderTypes(null, user?.token);

    // Fetch Teams for Selection
    const { teams: availableTeams } = useTeams();

    // Add Order Type Mutation
    const addMutation = useMutation({
        mutationFn: async (newType) => {
            const res = await PostCall("v1/order-types", newType, user.token);
            if (!res.data.success) {
                throw new Error(res.data.error || "Failed to add order type");
            }
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["orderTypes"]);
            toast.success("Order Type added successfully");
            setIsAddModalOpen(false);
            setFormData({ name: "", color: "#3B82F6", description: "", taskCategories: [], teams: [] });
        },
        onError: (error) => {
            const msg = error.response?.data?.message || error.message || "Failed to add order type";
            toast.error(msg);
        },
    });

    // Edit Order Type Mutation
    const editMutation = useMutation({
        mutationFn: async ({ id, data }) => {
            const res = await PutCall(`v1/order-types/${id}`, data, user.token);
            if (!res.data.success) {
                throw new Error(res.data.error || "Failed to update order type");
            }
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["orderTypes"]);
            toast.success("Order Type updated successfully");
            setEditingType(null);
            setFormData({ name: "", color: "#3B82F6", description: "", taskCategories: [], teams: [] });
        },
        onError: (error) => {
            const msg = error.response?.data?.message || error.message || "Failed to update order type";
            toast.error(msg);
        },
    });

    // Delete Order Type Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await DeleteCall(`v1/order-types/${id}`, {}, user.token);
            if (!res.data.success) {
                throw new Error(res.data.message || "Failed to delete order type");
            }
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["orderTypes"]);
            toast.success("Order Type deleted successfully");
            setDeleteConfirmOpen(false);
            setSelectedType(null);
        },
        onError: (error) => {
            toast.error(error.message || "Failed to delete order type");
        },
    });

    // Handlers
    const handleAdd = () => {
        if (!formData.name.trim()) {
            toast.error("Please enter a name");
            return;
        }
        addMutation.mutate({
            name: formData.name.trim(),
            color: formData.color,
            description: formData.description.trim(),
            taskCategories: formData.taskCategories,
            teams: formData.teams,
            isActive: true,
            createdBy: user?._id,
        });
    };

    const handleEdit = () => {
        if (!formData.name.trim()) {
            toast.error("Please enter a name");
            return;
        }
        editMutation.mutate({
            id: editingType._id,
            data: {
                name: formData.name.trim(),
                color: formData.color,
                description: formData.description.trim(),
                taskCategories: formData.taskCategories,
                teams: formData.teams,
                updatedBy: user?._id,
            },
        });
    };

    const handleDelete = () => {
        if (selectedType) {
            deleteMutation.mutate(selectedType._id);
        }
    };

    const openEditModal = (type) => {
        setEditingType(type);
        setFormData({
            name: type.name,
            color: type.color || "#3B82F6",
            description: type.description || "",
            taskCategories: type.taskCategories || [],
            teams: type.teams ? type.teams.map(t => t._id || t) : []
        });
    };

    const openDeleteConfirm = (type) => {
        setSelectedType(type);
        setDeleteConfirmOpen(true);
    };

    // Filter order types
    const filteredTypes = orderTypes.filter((type) =>
        type.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // Calculate total default hours for a type
    const getTotalHours = (type) => {
        return (type.taskCategories || []).reduce((sum, cat) => sum + (parseFloat(cat.defaultHours) || 0), 0);
    };

    // Toggle Team Selection
    const toggleTeam = (teamId) => {
        setFormData(prev => {
            const currentTeams = prev.teams || [];
            if (currentTeams.includes(teamId)) {
                return { ...prev, teams: currentTeams.filter(id => id !== teamId) };
            } else {
                return { ...prev, teams: [...currentTeams, teamId] };
            }
        });
    };

    if (!permissions?.canView) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <Card className="p-6">
                    <p className="text-gray-500">
                        You don't have permission to view this page.
                    </p>
                </Card>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                        Order Types
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Manage order types and link them to teams for organized workflows
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => refetch()}
                        disabled={isLoading}
                    >
                        <RefreshCw
                            className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </Button>

                    {permissions?.canAdd && (
                        <Button
                            size="sm"
                            onClick={() => {
                                setFormData({ name: "", color: "#3B82F6", description: "", taskCategories: [], teams: [] });
                                setIsAddModalOpen(true);
                            }}
                        >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Order Type
                        </Button>
                    )}
                </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                    placeholder="Search order types..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>

            {/* Order Types Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {isLoading ? (
                    [1, 2, 3, 4].map((i) => (
                        <Card key={i} className="p-4">
                            <Skeleton className="h-6 w-2/3 mb-2" />
                            <Skeleton className="h-4 w-full mb-4" />
                            <Skeleton className="h-20 w-full" />
                        </Card>
                    ))
                ) : filteredTypes.length === 0 ? (
                    <Card className="col-span-full p-8 text-center">
                        <Tag className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                        <p className="text-gray-500">No order types found</p>
                    </Card>
                ) : (
                    filteredTypes.map((type) => (
                        <Card
                            key={type._id}
                            className="overflow-hidden hover:shadow-lg transition-shadow duration-200 flex flex-col"
                        >
                            <CardHeader className="pb-2">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <div
                                            className="w-4 h-4 rounded-full flex-shrink-0"
                                            style={{ backgroundColor: type.color || "#3B82F6" }}
                                        />
                                        <div>
                                            <CardTitle className="text-lg">{type.name}</CardTitle>
                                            {type.description && (
                                                <CardDescription className="mt-1 line-clamp-2">
                                                    {type.description}
                                                </CardDescription>
                                            )}
                                        </div>
                                    </div>
                                    <Badge variant={type.isActive !== false ? "success" : "secondary"}>
                                        {type.isActive !== false ? "Active" : "Inactive"}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="flex-1 flex flex-col">
                                {/* Teams Badges */}
                                <div className="mb-4">
                                    <div className="flex items-center gap-2 mb-2">
                                        <Users className="w-3 h-3 text-gray-500" />
                                        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Linked Teams</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1">
                                        {type.teams && type.teams.length > 0 ? (
                                            type.teams.map((t, idx) => (
                                                <Badge key={idx} variant="secondary" className="text-xs font-normal">
                                                    {t.name || t}
                                                </Badge>
                                            ))
                                        ) : (
                                            <span className="text-xs text-gray-400 italic">No specific teams linked</span>
                                        )}
                                    </div>
                                </div>

                                {/* Task Categories Summary */}
                                <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 mb-4 mt-auto">
                                    <div className="flex items-center justify-between text-sm mb-2">
                                        <span className="text-gray-600 dark:text-gray-400 flex items-center gap-1">
                                            <ListTodo className="w-4 h-4" />
                                            Categories
                                        </span>
                                        <Badge variant="outline" className="flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {getTotalHours(type).toFixed(1)}h
                                        </Badge>
                                    </div>

                                    {(type.taskCategories || []).length > 0 ? (
                                        <div className="space-y-1">
                                            {(type.taskCategories || []).slice(0, 3).map((cat, idx) => (
                                                <div key={idx} className="flex items-center justify-between text-xs">
                                                    <span className="text-gray-700 dark:text-gray-300 truncate">
                                                        {cat.name}
                                                    </span>
                                                    <span className="text-gray-500 ml-2">
                                                        {cat.defaultHours}h
                                                    </span>
                                                </div>
                                            ))}
                                            {(type.taskCategories || []).length > 3 && (
                                                <p className="text-xs text-gray-500 text-center pt-1">
                                                    +{(type.taskCategories || []).length - 3} more
                                                </p>
                                            )}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-gray-500 text-center">
                                            No categories defined
                                        </p>
                                    )}
                                </div>

                                {/* Actions */}
                                {(permissions?.canEdit || permissions?.canDelete) && (
                                    <div className="flex justify-end gap-2 pt-2 border-t mt-2">
                                        {permissions?.canEdit && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openEditModal(type)}
                                            >
                                                <Edit className="w-4 h-4 mr-1" />
                                                Edit
                                            </Button>
                                        )}
                                        {permissions?.canDelete && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => openDeleteConfirm(type)}
                                                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>

            {/* Add/Edit Modal */}
            <Dialog
                open={isAddModalOpen || !!editingType}
                onOpenChange={(open) => {
                    if (!open) {
                        setIsAddModalOpen(false);
                        setEditingType(null);
                    }
                }}
            >
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>
                            {editingType ? "Edit Order Type" : "Add Order Type"}
                        </DialogTitle>
                        <DialogDescription>
                            {editingType
                                ? "Update the order type details and task categories"
                                : "Create a new order type with task category breakdowns"}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-6 py-4">
                        {/* Basic Info */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="text-sm font-medium mb-2 block">Name *</label>
                                <Input
                                    placeholder="e.g., Takeoff, Review, Inspection"
                                    value={formData.name}
                                    onChange={(e) =>
                                        setFormData((prev) => ({ ...prev, name: e.target.value }))
                                    }
                                />
                            </div>

                            <div>
                                <label className="text-sm font-medium mb-2 block">Color</label>
                                <div className="flex items-center gap-3">
                                    <input
                                        type="color"
                                        value={formData.color}
                                        onChange={(e) =>
                                            setFormData((prev) => ({ ...prev, color: e.target.value }))
                                        }
                                        className="w-12 h-10 rounded cursor-pointer border"
                                    />
                                    <Input
                                        value={formData.color}
                                        onChange={(e) =>
                                            setFormData((prev) => ({ ...prev, color: e.target.value }))
                                        }
                                        className="flex-1"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Team Selection */}
                        <div>
                            <label className="text-sm font-medium mb-2 block">Linked Teams</label>
                            <div className="flex flex-wrap gap-2 p-3 border rounded-lg bg-gray-50 dark:bg-gray-800">
                                {availableTeams && availableTeams.length > 0 ? (
                                    availableTeams.map((team) => (
                                        <div
                                            key={team._id}
                                            onClick={() => toggleTeam(team._id)}
                                            className={`
                                                cursor-pointer px-3 py-1 rounded-full text-sm border transition-all
                                                ${formData.teams.includes(team._id)
                                                    ? "bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/40 dark:border-blue-700 dark:text-blue-300 ring-2 ring-blue-500/20"
                                                    : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-400"}
                                            `}
                                        >
                                            <div className="flex items-center gap-1">
                                                {formData.teams.includes(team._id) && <Check className="w-3 h-3" />}
                                                {team.name}
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-sm text-gray-500 italic w-full text-center">
                                        No teams available. Create teams in the Teams Management page first.
                                    </p>
                                )}
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                                Select which teams use this order type. It will prevent clutter in other teams' workflows.
                            </p>
                        </div>

                        <div>
                            <label className="text-sm font-medium mb-2 block">Description</label>
                            <Textarea
                                placeholder="Describe what this order type is used for..."
                                value={formData.description}
                                onChange={(e) =>
                                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                                }
                                rows={2}
                            />
                        </div>

                        {/* Task Categories */}
                        <div className="border-t pt-4">
                            <TaskCategoryEditor
                                categories={formData.taskCategories}
                                onChange={(cats) => setFormData((prev) => ({ ...prev, taskCategories: cats }))}
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setIsAddModalOpen(false);
                                setEditingType(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={editingType ? handleEdit : handleAdd}
                            disabled={addMutation.isPending || editMutation.isPending}
                        >
                            {addMutation.isPending || editMutation.isPending ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : editingType ? (
                                <Check className="w-4 h-4 mr-2" />
                            ) : (
                                <Plus className="w-4 h-4 mr-2" />
                            )}
                            {editingType ? "Update" : "Add"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation */}
            <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Order Type</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete "{selectedType?.name}"? This
                            action cannot be undone. All associated task categories will also be removed.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteConfirmOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Trash2 className="w-4 h-4 mr-2" />
                            )}
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
