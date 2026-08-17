"use client";
import React, { useState, useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { toast } from "sonner";
import {
    MdAdd,
    MdEdit,
    MdDelete,
    MdSave,
    MdPerson,
} from "react-icons/md";
import {
    Users,
    Plus,
    Trash2,
    UserCheck,
    Briefcase,
    Shield,
    Crown,
    CheckCircle,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";

// Default Work Types
const DEFAULT_WORK_TYPES = [
    {
        _id: "1",
        name: "Designer",
        color: "#3B82F6",
        isActive: true,
        description: "Primary drafting and design work",
        pointsMultiplier: 1.0,
        icon: "Briefcase"
    },
    {
        _id: "2",
        name: "Record Owner",
        color: "#10B981",
        isActive: true,
        description: "Project owner and main coordinator",
        pointsMultiplier: 1.2,
        icon: "Crown"
    },
    {
        _id: "3",
        name: "Task Leader",
        color: "#F59E0B",
        isActive: true,
        description: "Leads task execution and coordination",
        pointsMultiplier: 1.3,
        icon: "UserCheck"
    },
    {
        _id: "4",
        name: "QC Member",
        color: "#8B5CF6",
        isActive: true,
        description: "Quality control review",
        pointsMultiplier: 1.1,
        icon: "Shield"
    },
    {
        _id: "5",
        name: "QC+Task Leader",
        color: "#EC4899",
        isActive: true,
        description: "Combined QC and task leadership role",
        pointsMultiplier: 1.4,
        icon: "UserCheck"
    },
    {
        _id: "6",
        name: "QC+Record Owner",
        color: "#14B8A6",
        isActive: true,
        description: "Combined QC and record ownership role",
        pointsMultiplier: 1.4,
        icon: "Shield"
    },
    {
        _id: "7",
        name: "Record Owner+Task Leader",
        color: "#F97316",
        isActive: true,
        description: "Combined record owner and task leader role",
        pointsMultiplier: 1.5,
        icon: "Crown"
    },
];

const ICONS = {
    Users,
    UserCheck,
    Briefcase,
    Shield,
    Crown,
};

function WorkTypesPage() {
    const user = useSelector((state) => state.user.user);

    const queryClient = useQueryClient();

    // Fetch Work Types
    const { data: workTypes = [], isLoading, error: queryError, isFetching } = useQuery({
        queryKey: ["workTypes", "v2-debug"], // Unique key to force refetch
        queryFn: async () => {
            console.log("⚛ [React Query] FETCH START");
            const endpoint = "work-types";
            try {
                const res = await GetCall(endpoint, {}, user?.token);
                console.log(`⚛ [React Query] FETCH SUCCESS: status=${res.status}, dataCount=${res.data?.workTypes?.length}`);

                if (res.status === 200 && res.data?.workTypes) {
                    return res.data.workTypes;
                }
                console.warn("⚛ [React Query] EMPTY DATA OR ERROR STATUS");
                return [];
            } catch (err) {
                console.error("⚛ [React Query] FETCH ERROR:", err.message);
                return [];
            }
        },
        enabled: !!user?.token, // Only fetch when token is available
        staleTime: 30000, // Keep data fresh for 30 seconds
        refetchOnWindowFocus: true // Auto-refresh on tab focus
    });

    useEffect(() => {
        console.log("🛠 [UI Debug] Rendering WorkTypesPage | isLoading:", isLoading, "| dataCount:", workTypes?.length);
    }, [isLoading, workTypes]);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingType, setEditingType] = useState(null);
    const [formData, setFormData] = useState({
        name: "",
        description: "",
        color: "#3B82F6",
        isActive: true,
        pointsMultiplier: 1.0,
        icon: "Briefcase",
    });

    const stats = useMemo(() => {
        const active = workTypes.filter(t => t.isActive).length;
        const avgMultiplier = workTypes.length > 0
            ? (workTypes.reduce((s, t) => s + (t.pointsMultiplier || 1), 0) / workTypes.length).toFixed(1)
            : "0.0";
        return {
            total: workTypes.length,
            active,
            avgMultiplier
        };
    }, [workTypes]);

    // Mutations
    const addMutation = useMutation({
        mutationFn: async (newType) => {
            const res = await PostCall("work-types", newType, user?.token);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["workTypes"]);
            toast.success("Work type created successfully");
            setIsModalOpen(false);
        },
        onError: (err) => toast.error(err.message)
    });

    const editMutation = useMutation({
        mutationFn: async ({ id, data }) => {
            const res = await PutCall(`work-types/${id}`, data, user?.token);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["workTypes"]);
            toast.success("Work type updated successfully");
            setIsModalOpen(false);
        },
        onError: (err) => toast.error(err.message)
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await DeleteCall(`work-types/${id}`, {}, user?.token);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["workTypes"]);
            toast.success("Work type deleted successfully");
        }
    });

    const toggleActiveMutation = useMutation({
        mutationFn: async ({ id, isActive }) => {
            const res = await PutCall(`work-types/${id}`, { isActive }, user?.token);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["workTypes"]);
            toast.success("Status updated");
        }
    });

    // Open Add Modal
    const openAddModal = () => {
        setEditingType(null);
        setFormData({
            name: "",
            description: "",
            color: "#3B82F6",
            isActive: true,
            pointsMultiplier: 1.0,
            icon: "Briefcase",
        });
        setIsModalOpen(true);
    };

    // Open Edit Modal
    const openEditModal = (workType) => {
        setEditingType(workType);
        setFormData({
            name: workType.name,
            description: workType.description || "",
            color: workType.color || "#3B82F6",
            isActive: workType.isActive !== false,
            pointsMultiplier: workType.pointsMultiplier || 1.0,
            icon: workType.icon || "Briefcase",
        });
        setIsModalOpen(true);
    };

    // Save Work Type
    const handleSave = () => {
        if (!formData.name) {
            toast.error("Name is required");
            return;
        }

        // Check for duplicate names
        const isDuplicate = workTypes.some(t =>
            t.name.toLowerCase() === formData.name.toLowerCase() &&
            t._id !== editingType?._id
        );

        if (isDuplicate) {
            toast.error("A work type with this name already exists");
            return;
        }

        const newType = {
            _id: editingType?._id || `custom_${Date.now()}`,
            ...formData,
        };

        if (editingType) {
            editMutation.mutate({ id: editingType._id, data: { ...formData } });
        } else {
            addMutation.mutate({ ...formData });
        }
    };

    // Delete Work Type
    const handleDelete = (typeId) => {
        if (workTypes.length <= 1) {
            toast.error("At least one work type is required");
            return;
        }
        if (confirm("Are you sure you want to delete this work type?")) {
            deleteMutation.mutate(typeId);
        }
    };

    // Toggle Active
    const toggleActive = (typeId, currentStatus) => {
        toggleActiveMutation.mutate({ id: typeId, isActive: !currentStatus });
    };

    const getIcon = (iconName) => {
        const IconComponent = ICONS[iconName] || Briefcase;
        return IconComponent;
    };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    <Users className="text-blue-500" />
                    Work Types (Employee Roles)
                </h1>
                <p className="text-muted-foreground mt-1">
                    Manage task roles assigned to employees during task creation. Add new roles, edit existing ones, or deactivate unused roles.
                </p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mb-6">
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold">{stats.total}</div>
                        <div className="text-sm text-muted-foreground">Total Work Types</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-green-500">{stats.active}</div>
                        <div className="text-sm text-muted-foreground">Active Types</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-purple-500">{stats.avgMultiplier}x</div>
                        <div className="text-sm text-muted-foreground">Avg. Points Multiplier</div>
                    </CardContent>
                </Card>
            </div>

            {/* Work Types List */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle>Work Type List</CardTitle>
                        <CardDescription>
                            These appear in task assignment dropdowns
                        </CardDescription>
                    </div>
                    <Button onClick={openAddModal}>
                        <Plus className="mr-2 h-4 w-4" /> Add Work Type
                    </Button>
                </CardHeader>
                <CardContent>
                    <div className="space-y-3">
                        {workTypes.map((workType) => {
                            const IconComponent = getIcon(workType.icon);
                            return (
                                <div
                                    key={workType._id}
                                    className={`flex items-center justify-between p-4 border rounded-lg transition-colors ${workType.isActive ? "hover:bg-muted/50" : "opacity-50 bg-muted/30"
                                        }`}
                                >
                                    <div className="flex items-center gap-4">
                                        <div
                                            className="w-10 h-10 rounded-full flex items-center justify-center text-white"
                                            style={{ backgroundColor: workType.color }}
                                        >
                                            <IconComponent className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div className="font-medium flex items-center gap-2">
                                                {workType.name}
                                                <Badge variant="outline">
                                                    {workType.pointsMultiplier || 1}x points
                                                </Badge>
                                                {!workType.isActive && (
                                                    <Badge variant="secondary">Inactive</Badge>
                                                )}
                                            </div>
                                            <div className="text-sm text-muted-foreground">
                                                {workType.description || "No description"}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Switch
                                            checked={workType.isActive !== false}
                                            onCheckedChange={() => toggleActive(workType._id, workType.isActive)}
                                        />
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => openEditModal(workType)}
                                        >
                                            <MdEdit className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleDelete(workType._id)}
                                            className="text-red-500 hover:text-red-600"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>

            {/* Add/Edit Modal */}
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingType ? "Edit Work Type" : "Add Work Type"}
                        </DialogTitle>
                        <DialogDescription>
                            Configure employee role for task assignments
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div>
                            <Label>Name *</Label>
                            <Input
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g., Senior Designer"
                            />
                        </div>
                        <div>
                            <Label>Description</Label>
                            <Textarea
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                placeholder="Describe this work type..."
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Color</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={formData.color}
                                        onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                        className="w-14 h-10 p-1"
                                    />
                                    <Input
                                        value={formData.color}
                                        onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                                        className="flex-1"
                                    />
                                </div>
                            </div>
                            <div>
                                <Label>Icon</Label>
                                <Select
                                    value={formData.icon}
                                    onValueChange={(v) => setFormData({ ...formData, icon: v })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.keys(ICONS).map(icon => (
                                            <SelectItem key={icon} value={icon}>{icon}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div>
                            <Label>Points Multiplier</Label>
                            <Input
                                type="number"
                                step="0.1"
                                min="0.1"
                                max="3"
                                value={formData.pointsMultiplier}
                                onChange={(e) => setFormData({ ...formData, pointsMultiplier: parseFloat(e.target.value) || 1 })}
                            />
                            <p className="text-xs text-muted-foreground mt-1">
                                Contribution points earned are multiplied by this value
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <Switch
                                checked={formData.isActive}
                                onCheckedChange={(v) => setFormData({ ...formData, isActive: v })}
                            />
                            <Label>Active (show in dropdowns)</Label>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button onClick={handleSave}>
                            <MdSave className="mr-2 h-4 w-4" /> Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default isAuth(WorkTypesPage, ["admin", "super", "super developer"]);
