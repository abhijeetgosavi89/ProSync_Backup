"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
    Plus,
    Edit,
    Trash2,
    RefreshCw,
    Search,
    Check,
    Users,
} from "lucide-react";

export default function TeamsPage() {
    const user = useSelector((state) => state.user.user);
    const queryClient = useQueryClient();
    // Assuming 'teams' permission exists or using general admin check
    const permissions = getPermissions(user?.userRole, "teams") || { canView: true, canAdd: true, canEdit: true, canDelete: true };

    // State
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingTeam, setEditingTeam] = useState(null);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [selectedTeam, setSelectedTeam] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [formData, setFormData] = useState({
        name: "",
        description: "",
    });

    // Fetch Teams
    const { teams, isLoading, refetch } = useTeams();

    // Add Team Mutation
    const addMutation = useMutation({
        mutationFn: async (newTeam) => {
            const res = await PostCall("v1/teams", newTeam, user.token);
            if (!res.data.success) {
                throw new Error(res.data.error || "Failed to add team");
            }
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["teams"]);
            toast.success("Team added successfully");
            setIsAddModalOpen(false);
            setFormData({ name: "", description: "" });
        },
        onError: (error) => {
            toast.error(error.message || "Failed to add team");
        },
    });

    // Edit Team Mutation
    const editMutation = useMutation({
        mutationFn: async ({ id, data }) => {
            const res = await PutCall(`v1/teams/${id}`, data, user.token);
            if (!res.data.success) {
                throw new Error(res.data.error || "Failed to update team");
            }
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["teams"]);
            toast.success("Team updated successfully");
            setEditingTeam(null);
            setFormData({ name: "", description: "" });
        },
        onError: (error) => {
            toast.error(error.message || "Failed to update team");
        },
    });

    // Delete Team Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await DeleteCall(`v1/teams/${id}`, {}, user.token);
            if (!res.data.success) {
                throw new Error(res.data.message || "Failed to delete team");
            }
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries(["teams"]);
            toast.success("Team deleted successfully");
            setDeleteConfirmOpen(false);
            setSelectedTeam(null);
        },
        onError: (error) => {
            toast.error(error.message || "Failed to delete team");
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
            description: formData.description.trim(),
            createdBy: user?._id,
        });
    };

    const handleEdit = () => {
        if (!formData.name.trim()) {
            toast.error("Please enter a name");
            return;
        }
        editMutation.mutate({
            id: editingTeam._id,
            data: {
                name: formData.name.trim(),
                description: formData.description.trim(),
                updatedBy: user?._id,
            },
        });
    };

    const handleDelete = () => {
        if (selectedTeam) {
            deleteMutation.mutate(selectedTeam._id);
        }
    };

    const openEditModal = (team) => {
        setEditingTeam(team);
        setFormData({
            name: team.name,
            description: team.description || "",
        });
    };

    const openDeleteConfirm = (team) => {
        setSelectedTeam(team);
        setDeleteConfirmOpen(true);
    };

    // Filter teams
    const filteredTeams = teams.filter((team) =>
        team.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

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
                        Teams Management
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Create and manage teams to organize tasks and order types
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
                                setFormData({ name: "", description: "" });
                                setIsAddModalOpen(true);
                            }}
                        >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Team
                        </Button>
                    )}
                </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                    placeholder="Search teams..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>

            {/* Teams Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {isLoading ? (
                    [1, 2, 3].map((i) => (
                        <Card key={i} className="p-4">
                            <Skeleton className="h-6 w-2/3 mb-2" />
                            <Skeleton className="h-4 w-full mb-4" />
                            <Skeleton className="h-20 w-full" />
                        </Card>
                    ))
                ) : filteredTeams.length === 0 ? (
                    <Card className="col-span-full p-8 text-center">
                        <Users className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                        <p className="text-gray-500">No teams found</p>
                    </Card>
                ) : (
                    filteredTeams.map((team) => (
                        <Card
                            key={team._id}
                            className="overflow-hidden hover:shadow-lg transition-shadow duration-200"
                        >
                            <CardHeader className="pb-2">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="bg-blue-100 p-2 rounded-full dark:bg-blue-900/20">
                                            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-lg">{team.name}</CardTitle>
                                            {team.description && (
                                                <CardDescription className="mt-1 line-clamp-2">
                                                    {team.description}
                                                </CardDescription>
                                            )}
                                        </div>
                                    </div>
                                    <Badge variant={team.isActive !== false ? "success" : "secondary"}>
                                        {team.isActive !== false ? "Active" : "Inactive"}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent>
                                {/* Actions */}
                                {(permissions?.canEdit || permissions?.canDelete) && (
                                    <div className="flex justify-end gap-2 mt-4 pt-4 border-t">
                                        {permissions?.canEdit && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openEditModal(team)}
                                            >
                                                <Edit className="w-4 h-4 mr-1" />
                                                Edit
                                            </Button>
                                        )}
                                        {permissions?.canDelete && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => openDeleteConfirm(team)}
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
                open={isAddModalOpen || !!editingTeam}
                onOpenChange={(open) => {
                    if (!open) {
                        setIsAddModalOpen(false);
                        setEditingTeam(null);
                    }
                }}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingTeam ? "Edit Team" : "Add Team"}
                        </DialogTitle>
                        <DialogDescription>
                            {editingTeam
                                ? "Update team details"
                                : "Create a new team to organize your workflow"}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div>
                            <label className="text-sm font-medium mb-2 block">Name *</label>
                            <Input
                                placeholder="e.g., Structural, Architectural, MEP"
                                value={formData.name}
                                onChange={(e) =>
                                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                                }
                            />
                        </div>

                        <div>
                            <label className="text-sm font-medium mb-2 block">Description</label>
                            <Textarea
                                placeholder="Describe the team's responsibility..."
                                value={formData.description}
                                onChange={(e) =>
                                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                                }
                                rows={3}
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setIsAddModalOpen(false);
                                setEditingTeam(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={editingTeam ? handleEdit : handleAdd}
                            disabled={addMutation.isPending || editMutation.isPending}
                        >
                            {addMutation.isPending || editMutation.isPending ? (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            ) : editingTeam ? (
                                <Check className="w-4 h-4 mr-2" />
                            ) : (
                                <Plus className="w-4 h-4 mr-2" />
                            )}
                            {editingTeam ? "Update" : "Add"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation */}
            <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Team</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete "{selectedTeam?.name}"? This
                            action cannot be undone. Order Types linked to this team may need updates.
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
