"use client";
import React, { useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
    MdAdd,
    MdEdit,
    MdDelete,
    MdSave,
    MdSettings,
    MdEmojiEvents,
} from "react-icons/md";
import {
    Trophy,
    Medal,
    Star,
    Award,
    Zap,
    Clock,
    CheckCircle,
    AlertTriangle,
    AlertCircle,
    Users,
    TrendingUp,
    Crown,
    Target,
    Plus,
    Trash2,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { DEFAULT_POINT_TYPES, DEFAULT_BADGES, usePointTypes, useBadges } from "@/hooks/useContributionPoints";

const ICONS = {
    Trophy,
    Medal,
    Star,
    Award,
    Zap,
    Clock,
    CheckCircle,
    AlertTriangle,
    AlertCircle,
    Users,
    TrendingUp,
    Crown,
    Target,
};

const CATEGORIES = [
    { value: "completion", label: "Completion", color: "#10B981" },
    { value: "overtime", label: "Overtime", color: "#F59E0B" },
    { value: "quality", label: "Quality", color: "#8B5CF6" },
    { value: "delivery", label: "Delivery", color: "#06B6D4" },
    { value: "penalty", label: "Penalty", color: "#EF4444" },
    { value: "teamwork", label: "Teamwork", color: "#3B82F6" },
    { value: "bonus", label: "Bonus", color: "#A855F7" },
];

function ContributionPointsPage() {
    const user = useSelector((state) => state.user.user);
    const [activeTab, setActiveTab] = useState("points");

    const { pointTypes, createPointType, updatePointType, deletePointType } = usePointTypes();
    const { badges, createBadge, updateBadge, deleteBadge } = useBadges();

    // Modal State
    const [isPointModalOpen, setIsPointModalOpen] = useState(false);
    const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
    const [editingPoint, setEditingPoint] = useState(null);
    const [editingBadge, setEditingBadge] = useState(null);

    // Form State
    const [pointForm, setPointForm] = useState({
        name: "",
        description: "",
        points: 0,
        category: "completion",
        icon: "CheckCircle",
        color: "#10B981",
        perUnit: false,
        unit: "",
    });

    const [badgeForm, setBadgeForm] = useState({
        name: "",
        description: "",
        icon: "Medal",
        color: "#CD7F32",
        requirementType: "total_points",
        threshold: 0,
        tier: 1,
    });

    // Calculate stats
    const stats = useMemo(() => {
        const positive = pointTypes.filter(p => p.points > 0).reduce((s, p) => s + p.points, 0);
        const negative = pointTypes.filter(p => p.points < 0).reduce((s, p) => s + p.points, 0);
        return {
            totalTypes: pointTypes.length,
            totalBadges: badges.length,
            positivePoints: positive,
            negativePoints: Math.abs(negative),
        };
    }, [pointTypes, badges]);

    // Point Type Actions
    const openAddPointModal = () => {
        setEditingPoint(null);
        setPointForm({
            name: "",
            description: "",
            points: 0,
            category: "completion",
            icon: "CheckCircle",
            color: "#10B981",
            perUnit: false,
            unit: "",
        });
        setIsPointModalOpen(true);
    };

    const openEditPointModal = (point) => {
        setEditingPoint(point);
        setPointForm({
            name: point.name,
            description: point.description || "",
            points: point.points,
            category: point.category || "completion",
            icon: point.icon || "CheckCircle",
            color: point.color || "#10B981",
            perUnit: point.perUnit || false,
            unit: point.unit || "",
        });
        setIsPointModalOpen(true);
    };

    const handleSavePoint = () => {
        if (!pointForm.name) {
            toast.error("Name is required");
            return;
        }

        if (editingPoint) {
            updatePointType({ id: editingPoint._id, data: pointForm });
        } else {
            createPointType(pointForm);
        }
        setIsPointModalOpen(false);
    };

    const handleDeletePoint = (pointId) => {
        if (confirm("Delete this point type?")) {
            deletePointType(pointId);
        }
    };

    // Badge Actions
    const openAddBadgeModal = () => {
        setEditingBadge(null);
        setBadgeForm({
            name: "",
            description: "",
            icon: "Medal",
            color: "#CD7F32",
            requirementType: "total_points",
            threshold: 0,
            tier: 1,
        });
        setIsBadgeModalOpen(true);
    };

    const openEditBadgeModal = (badge) => {
        setEditingBadge(badge);
        setBadgeForm({
            name: badge.name,
            description: badge.description || "",
            icon: badge.icon || "Medal",
            color: badge.color || "#CD7F32",
            requirementType: badge.requirement?.type || "total_points",
            threshold: badge.requirement?.threshold || 0,
            tier: badge.tier || 1,
        });
        setIsBadgeModalOpen(true);
    };

    const handleSaveBadge = () => {
        if (!badgeForm.name) {
            toast.error("Name is required");
            return;
        }

        const badgeData = {
            name: badgeForm.name,
            description: badgeForm.description,
            icon: badgeForm.icon,
            color: badgeForm.color,
            tier: badgeForm.tier,
            requirement: {
                type: badgeForm.requirementType,
                threshold: badgeForm.threshold,
            },
        };

        if (editingBadge) {
            updateBadge({ id: editingBadge._id, data: badgeData });
        } else {
            createBadge(badgeData);
        }
        setIsBadgeModalOpen(false);
    };

    const handleDeleteBadge = (badgeId) => {
        if (confirm("Delete this badge?")) {
            deleteBadge(badgeId);
        }
    };

    const getIcon = (iconName) => {
        const IconComponent = ICONS[iconName] || CheckCircle;
        return IconComponent;
    };

    return (
        <div className="p-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    <Trophy className="text-yellow-500" />
                    Contribution Points System
                </h1>
                <p className="text-muted-foreground mt-1">
                    Configure point types, badges, and employee rewards
                </p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold">{stats.totalTypes}</div>
                        <div className="text-sm text-muted-foreground">Point Types</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-green-500">+{stats.positivePoints}</div>
                        <div className="text-sm text-muted-foreground">Max Positive</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-red-500">-{stats.negativePoints}</div>
                        <div className="text-sm text-muted-foreground">Max Penalty</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-purple-500">{stats.totalBadges}</div>
                        <div className="text-sm text-muted-foreground">Badges</div>
                    </CardContent>
                </Card>
            </div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="mb-4">
                    <TabsTrigger value="points" className="flex items-center gap-2">
                        <Target className="w-4 h-4" /> Point Types
                    </TabsTrigger>
                    <TabsTrigger value="badges" className="flex items-center gap-2">
                        <Medal className="w-4 h-4" /> Badges
                    </TabsTrigger>
                </TabsList>

                {/* Point Types Tab */}
                <TabsContent value="points">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Point Types</CardTitle>
                                <CardDescription>
                                    Define how employees earn or lose points
                                </CardDescription>
                            </div>
                            <Button onClick={openAddPointModal}>
                                <Plus className="mr-2 h-4 w-4" /> Add Point Type
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4">
                                {pointTypes.map((point) => {
                                    const IconComponent = getIcon(point.icon);
                                    return (
                                        <div
                                            key={point._id}
                                            className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div
                                                    className="w-10 h-10 rounded-full flex items-center justify-center"
                                                    style={{ backgroundColor: `${point.color}20` }}
                                                >
                                                    <IconComponent
                                                        className="w-5 h-5"
                                                        style={{ color: point.color }}
                                                    />
                                                </div>
                                                <div>
                                                    <div className="font-medium flex items-center gap-2">
                                                        {point.name}
                                                        <Badge variant={point.points >= 0 ? "default" : "destructive"}>
                                                            {point.points > 0 ? "+" : ""}{point.points}
                                                            {point.perUnit && `/${point.unit}`}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-sm text-muted-foreground">
                                                        {point.description}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Badge variant="outline">{point.category}</Badge>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => openEditPointModal(point)}
                                                >
                                                    <MdEdit className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => handleDeletePoint(point._id)}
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
                </TabsContent>

                {/* Badges Tab */}
                <TabsContent value="badges">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Achievement Badges</CardTitle>
                                <CardDescription>
                                    Define milestones and achievements for employees
                                </CardDescription>
                            </div>
                            <Button onClick={openAddBadgeModal}>
                                <Plus className="mr-2 h-4 w-4" /> Add Badge
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {badges.map((badge) => {
                                    const IconComponent = getIcon(badge.icon);
                                    return (
                                        <div
                                            key={badge._id}
                                            className="p-4 border rounded-lg hover:shadow-md transition-all relative group"
                                        >
                                            <div className="flex items-start justify-between">
                                                <div
                                                    className="w-12 h-12 rounded-full flex items-center justify-center"
                                                    style={{ backgroundColor: `${badge.color}20` }}
                                                >
                                                    <IconComponent
                                                        className="w-6 h-6"
                                                        style={{ color: badge.color }}
                                                    />
                                                </div>
                                                <Badge variant="outline">Tier {badge.tier}</Badge>
                                            </div>
                                            <div className="mt-3">
                                                <h3 className="font-semibold">{badge.name}</h3>
                                                <p className="text-sm text-muted-foreground">
                                                    {badge.description}
                                                </p>
                                                <div className="mt-2 text-xs bg-muted p-2 rounded">
                                                    Requires: {badge.requirement?.threshold} {badge.requirement?.type?.replace(/_/g, " ")}
                                                </div>
                                            </div>
                                            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8"
                                                    onClick={() => openEditBadgeModal(badge)}
                                                >
                                                    <MdEdit className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-red-500"
                                                    onClick={() => handleDeleteBadge(badge._id)}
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
                </TabsContent>
            </Tabs>

            {/* Point Type Modal */}
            <Dialog open={isPointModalOpen} onOpenChange={setIsPointModalOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingPoint ? "Edit Point Type" : "Add Point Type"}
                        </DialogTitle>
                        <DialogDescription>
                            Configure how employees earn or lose points
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div>
                            <Label>Name</Label>
                            <Input
                                value={pointForm.name}
                                onChange={(e) => setPointForm({ ...pointForm, name: e.target.value })}
                                placeholder="e.g., Task Completion"
                            />
                        </div>
                        <div>
                            <Label>Description</Label>
                            <Textarea
                                value={pointForm.description}
                                onChange={(e) => setPointForm({ ...pointForm, description: e.target.value })}
                                placeholder="Describe when these points are awarded..."
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Points</Label>
                                <Input
                                    type="number"
                                    value={pointForm.points}
                                    onChange={(e) => setPointForm({ ...pointForm, points: parseInt(e.target.value) || 0 })}
                                />
                            </div>
                            <div>
                                <Label>Category</Label>
                                <Select
                                    value={pointForm.category}
                                    onValueChange={(v) => setPointForm({ ...pointForm, category: v })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CATEGORIES.map(c => (
                                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Icon</Label>
                                <Select
                                    value={pointForm.icon}
                                    onValueChange={(v) => setPointForm({ ...pointForm, icon: v })}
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
                            <div>
                                <Label>Color</Label>
                                <Input
                                    type="color"
                                    value={pointForm.color}
                                    onChange={(e) => setPointForm({ ...pointForm, color: e.target.value })}
                                    className="h-10"
                                />
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <Switch
                                checked={pointForm.perUnit}
                                onCheckedChange={(v) => setPointForm({ ...pointForm, perUnit: v })}
                            />
                            <Label>Points per unit</Label>
                            {pointForm.perUnit && (
                                <Input
                                    value={pointForm.unit}
                                    onChange={(e) => setPointForm({ ...pointForm, unit: e.target.value })}
                                    placeholder="e.g., hour"
                                    className="w-24"
                                />
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsPointModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button onClick={handleSavePoint}>
                            <MdSave className="mr-2 h-4 w-4" /> Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Badge Modal */}
            <Dialog open={isBadgeModalOpen} onOpenChange={setIsBadgeModalOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingBadge ? "Edit Badge" : "Add Badge"}
                        </DialogTitle>
                        <DialogDescription>
                            Define achievement milestones for employees
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div>
                            <Label>Name</Label>
                            <Input
                                value={badgeForm.name}
                                onChange={(e) => setBadgeForm({ ...badgeForm, name: e.target.value })}
                                placeholder="e.g., Gold OT"
                            />
                        </div>
                        <div>
                            <Label>Description</Label>
                            <Textarea
                                value={badgeForm.description}
                                onChange={(e) => setBadgeForm({ ...badgeForm, description: e.target.value })}
                                placeholder="Describe the achievement..."
                            />
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <Label>Icon</Label>
                                <Select
                                    value={badgeForm.icon}
                                    onValueChange={(v) => setBadgeForm({ ...badgeForm, icon: v })}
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
                            <div>
                                <Label>Color</Label>
                                <Input
                                    type="color"
                                    value={badgeForm.color}
                                    onChange={(e) => setBadgeForm({ ...badgeForm, color: e.target.value })}
                                    className="h-10"
                                />
                            </div>
                            <div>
                                <Label>Tier</Label>
                                <Select
                                    value={String(badgeForm.tier)}
                                    onValueChange={(v) => setBadgeForm({ ...badgeForm, tier: parseInt(v) })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="1">Tier 1 (Bronze)</SelectItem>
                                        <SelectItem value="2">Tier 2 (Silver)</SelectItem>
                                        <SelectItem value="3">Tier 3 (Gold)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <Separator />
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Requirement Type</Label>
                                <Select
                                    value={badgeForm.requirementType}
                                    onValueChange={(v) => setBadgeForm({ ...badgeForm, requirementType: v })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="total_points">Total Points</SelectItem>
                                        <SelectItem value="ot_hours">OT Hours</SelectItem>
                                        <SelectItem value="total_tasks">Total Tasks</SelectItem>
                                        <SelectItem value="zero_error_tasks">Zero Error Tasks</SelectItem>
                                        <SelectItem value="early_deliveries">Early Deliveries</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label>Threshold</Label>
                                <Input
                                    type="number"
                                    value={badgeForm.threshold}
                                    onChange={(e) => setBadgeForm({ ...badgeForm, threshold: parseInt(e.target.value) || 0 })}
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsBadgeModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button onClick={handleSaveBadge}>
                            <MdSave className="mr-2 h-4 w-4" /> Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default isAuth(ContributionPointsPage, ["admin", "super", "super developer"]);
