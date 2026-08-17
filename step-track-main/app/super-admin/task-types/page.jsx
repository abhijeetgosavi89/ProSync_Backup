"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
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
import { Switch } from "@/components/ui/switch";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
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
} from "lucide-react";

export default function TaskTypesPage() {
    const user = useSelector((state) => state.user.user);
    // Allow Super Admin and Admin to access this page
    const userRole = user?.userRole?.toLowerCase() || "";
    const hasAccess = userRole.includes("super") || userRole.includes("admin");
    const queryClient = useQueryClient();

    // States
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [formData, setFormData] = useState({ name: "", description: "" });
    const [searchQuery, setSearchQuery] = useState("");

    // Fetch Task Types
    const { data: taskTypesData, isLoading, error, refetch } = useQuery({
        queryKey: ["taskTypes"],
        queryFn: async () => {
            const res = await GetCall("task-types", "", user?.token);
            if (res.status === 200) {
                return res.data?.taskTypes || [];
            }
            throw new Error("Failed to fetch task types");
        },
        enabled: !!user?.token,
    });

    // Create Mutation
    const createMutation = useMutation({
        mutationFn: async (data) => {
            const res = await PostCall("task-types", data, user?.token);
            return res;
        },
        onSuccess: (res) => {
            if (res.status === 201) {
                toast.success("Task type created successfully");
                queryClient.invalidateQueries(["taskTypes"]);
                setIsAddDialogOpen(false);
                setFormData({ name: "", description: "" });
            } else {
                toast.error(res.data?.message || "Failed to create task type");
            }
        },
        onError: (error) => {
            toast.error(error?.message || "Failed to create task type");
        },
    });

    // Update Mutation
    const updateMutation = useMutation({
        mutationFn: async ({ id, data }) => {
            const res = await PutCall(`task-types/${id}`, data, user?.token);
            return res;
        },
        onSuccess: (res) => {
            if (res.status === 200) {
                toast.success("Task type updated successfully");
                queryClient.invalidateQueries(["taskTypes"]);
                setIsEditDialogOpen(false);
                setEditingItem(null);
            } else {
                toast.error(res.data?.message || "Failed to update task type");
            }
        },
        onError: (error) => {
            toast.error(error?.message || "Failed to update task type");
        },
    });

    // Toggle Active Status
    const toggleActiveMutation = useMutation({
        mutationFn: async ({ id, isActive }) => {
            const res = await PutCall(`task-types/${id}`, { isActive }, user?.token);
            return res;
        },
        onSuccess: (res) => {
            if (res.status === 200) {
                toast.success(`Task type ${res.data?.taskType?.isActive ? "activated" : "deactivated"}`);
                queryClient.invalidateQueries(["taskTypes"]);
            }
        },
        onError: (error) => {
            toast.error(error?.message || "Failed to update status");
        },
    });

    // Seed Default Task Types
    const seedMutation = useMutation({
        mutationFn: async () => {
            const res = await PostCall("task-types/seed", {}, user?.token);
            return res;
        },
        onSuccess: (res) => {
            if (res.status === 201) {
                toast.success("Default task types created");
                queryClient.invalidateQueries(["taskTypes"]);
            } else {
                toast.info(res.data?.message || "Task types already exist");
            }
        },
        onError: (error) => {
            toast.error(error?.message || "Failed to create default task types");
        },
    });

    // Handle Add
    const handleAdd = () => {
        if (!formData.name.trim()) {
            toast.error("Please enter a task type name");
            return;
        }
        createMutation.mutate(formData);
    };

    // Handle Edit
    const handleEdit = () => {
        if (!formData.name.trim()) {
            toast.error("Please enter a task type name");
            return;
        }
        updateMutation.mutate({ id: editingItem._id, data: formData });
    };

    // Open Edit Dialog
    const openEditDialog = (item) => {
        setEditingItem(item);
        setFormData({ name: item.name, description: item.description || "" });
        setIsEditDialogOpen(true);
    };

    // Filter task types
    const filteredTaskTypes = (taskTypesData || []).filter((item) =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (!hasAccess) {
        return (
            <div className="flex items-center justify-center h-full">
                <Card className="p-8">
                    <p className="text-muted-foreground">You do not have permission to view this page.</p>
                </Card>
            </div>
        );
    }

    return (
        <div className="container mx-auto p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Tag className="w-6 h-6 text-primary" />
                        Task Types Management
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Manage task types that appear in task creation dropdowns
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => refetch()}
                        disabled={isLoading}
                    >
                        <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                    {hasAccess && (
                        <Button
                            size="sm"
                            onClick={() => {
                                setFormData({ name: "", description: "" });
                                setIsAddDialogOpen(true);
                            }}
                        >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Task Type
                        </Button>
                    )}
                </div>
            </div>

            {/* Search & Stats */}
            <div className="flex gap-4">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        className="pl-10"
                        placeholder="Search task types..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span>
                        <Badge variant="outline">{filteredTaskTypes.length}</Badge> task types
                    </span>
                    <span>
                        <Badge variant="secondary">{filteredTaskTypes.filter(t => t.isActive).length}</Badge> active
                    </span>
                </div>
            </div>

            {/* Main Content */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">Task Types</CardTitle>
                    <CardDescription>
                        These types will appear in the Task Type dropdown when creating or editing tasks.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                                <Skeleton key={i} className="h-14 w-full" />
                            ))}
                        </div>
                    ) : error ? (
                        <div className="text-center py-8">
                            <p className="text-red-500 mb-4">Failed to load task types</p>
                            <Button variant="outline" onClick={() => refetch()}>
                                Try Again
                            </Button>
                        </div>
                    ) : filteredTaskTypes.length === 0 ? (
                        <div className="text-center py-8 space-y-4">
                            <p className="text-muted-foreground">
                                {searchQuery
                                    ? "No task types match your search"
                                    : "No task types found. Add some or seed defaults."}
                            </p>
                            {!searchQuery && hasAccess && (
                                <div className="flex gap-2 justify-center">
                                    <Button
                                        variant="outline"
                                        onClick={() => seedMutation.mutate()}
                                        disabled={seedMutation.isPending}
                                    >
                                        Seed Default Types (New, Revision, Legacy)
                                    </Button>
                                    <Button onClick={() => setIsAddDialogOpen(true)}>
                                        <Plus className="w-4 h-4 mr-2" />
                                        Add Custom Type
                                    </Button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead className="text-center">Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredTaskTypes.map((item) => (
                                    <TableRow key={item._id}>
                                        <TableCell className="font-medium">
                                            <div className="flex items-center gap-2">
                                                <Tag className="w-4 h-4 text-primary" />
                                                {item.name}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {item.description || "-"}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <Switch
                                                checked={item.isActive}
                                                onCheckedChange={(checked) =>
                                                    toggleActiveMutation.mutate({
                                                        id: item._id,
                                                        isActive: checked,
                                                    })
                                                }
                                                disabled={!hasAccess}
                                            />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                {hasAccess && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openEditDialog(item)}
                                                    >
                                                        <Edit className="w-4 h-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            {/* Add Dialog */}
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add Task Type</DialogTitle>
                        <DialogDescription>
                            Create a new task type that will appear in task creation forms.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Name *</label>
                            <Input
                                placeholder="e.g., Rush, Custom, Template"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Description</label>
                            <Textarea
                                placeholder="Optional description..."
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                rows={3}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            onClick={handleAdd}
                            disabled={createMutation.isPending}
                        >
                            {createMutation.isPending ? "Creating..." : "Create"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Dialog */}
            <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Task Type</DialogTitle>
                        <DialogDescription>
                            Update the task type details.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Name *</label>
                            <Input
                                placeholder="Task type name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Description</label>
                            <Textarea
                                placeholder="Optional description..."
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                rows={3}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            onClick={handleEdit}
                            disabled={updateMutation.isPending}
                        >
                            {updateMutation.isPending ? "Saving..." : "Save Changes"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
