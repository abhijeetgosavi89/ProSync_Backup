"use client";
import React, { useState, useEffect, useMemo } from "react";
import {
    Card,
    CardBody,
    Button,
    Input,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Chip,
    Spinner,
    Tooltip,
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Switch,
    useDisclosure
} from "@heroui/react";
import {
    Plus,
    Search,
    Edit2,
    Trash2,
    Users,
    Briefcase,
    RefreshCw,
    AlertTriangle,
    TrendingUp,
    Layers
} from "lucide-react";
import { useSelector } from "react-redux";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import toast from "react-hot-toast";
import { useTheme } from "@/app/components/ThemeProvider";

// Default color palette for designations
const COLOR_PALETTE = [
    "#E74C3C", "#E67E22", "#F39C12", "#F1C40F", "#2ECC71",
    "#3498DB", "#9B59B6", "#1ABC9C", "#16A085", "#95A5A6",
    "#34495E", "#8E44AD", "#27AE60", "#2980B9", "#C0392B"
];

const DesignationsPage = () => {
    const user = useSelector((state) => state.user.user);
    const { theme, currentColors } = useTheme();
    const isDark = theme === "dark";

    const [designations, setDesignations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [stats, setStats] = useState({ totalDesignations: 0, totalEmployees: 0 });

    // Modal states
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [isEditing, setIsEditing] = useState(false);
    const [selectedDesignation, setSelectedDesignation] = useState(null);
    const [formData, setFormData] = useState({
        name: "",
        code: "",
        level: 5,
        description: "",
        color: "#3498DB"
    });
    const [saving, setSaving] = useState(false);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

    // Fetch designations
    const fetchDesignations = async () => {
        if (!user?.token) return;
        setLoading(true);
        try {
            const res = await GetCall("designation?includeInactive=true", "", user.token);
            if (res.status === 200 && res.data.success) {
                setDesignations(res.data.designations || []);
                const total = res.data.designations?.reduce((sum, d) => sum + (d.employeeCount || 0), 0) || 0;
                setStats({
                    totalDesignations: res.data.designations?.length || 0,
                    totalEmployees: total
                });
            }
        } catch (error) {
            console.error("Error fetching designations:", error);
            toast.error("Failed to load designations");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDesignations();
    }, [user?.token]);

    // Seed default designations
    const handleSeedDefaults = async () => {
        try {
            const res = await PostCall("designation/seed", {}, user.token);
            if (res.status === 200 && res.data.success) {
                toast.success("Default designations created!");
                fetchDesignations();
            }
        } catch (error) {
            toast.error("Failed to seed defaults");
        }
    };

    // Open add modal
    const handleAdd = () => {
        setIsEditing(false);
        setSelectedDesignation(null);
        setFormData({
            name: "",
            code: "",
            level: 5,
            description: "",
            color: COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)]
        });
        onOpen();
    };

    // Open edit modal
    const handleEdit = (designation) => {
        setIsEditing(true);
        setSelectedDesignation(designation);
        setFormData({
            name: designation.name,
            code: designation.code,
            level: designation.level,
            description: designation.description || "",
            color: designation.color || "#3498DB"
        });
        onOpen();
    };

    // Save designation
    const handleSave = async () => {
        if (!formData.name?.trim() || !formData.code?.trim()) {
            toast.error("Name and code are required");
            return;
        }

        setSaving(true);
        try {
            const payload = {
                ...formData,
                code: formData.code.toUpperCase(),
                updatedBy: user._id,
                createdBy: user._id
            };

            let res;
            if (isEditing && selectedDesignation) {
                res = await PutCall(`designation/${selectedDesignation._id}`, payload, user.token);
            } else {
                res = await PostCall("designation", payload, user.token);
            }

            if (res.status === 200 || res.status === 201) {
                toast.success(isEditing ? "Designation updated!" : "Designation created!");
                onClose();
                fetchDesignations();
            } else {
                toast.error(res.data?.message || "Failed to save");
            }
        } catch (error) {
            toast.error("Failed to save designation");
        } finally {
            setSaving(false);
        }
    };

    // Delete designation
    const handleDelete = async () => {
        if (!selectedDesignation) return;

        try {
            const res = await DeleteCall(`designation/${selectedDesignation._id}`, user.token);
            if (res.status === 200 && res.data.success) {
                toast.success("Designation deleted!");
                setDeleteConfirmOpen(false);
                setSelectedDesignation(null);
                fetchDesignations();
            } else {
                toast.error(res.data?.message || "Cannot delete designation");
            }
        } catch (error) {
            toast.error("Failed to delete");
        }
    };

    // Confirm delete
    const confirmDelete = (designation) => {
        setSelectedDesignation(designation);
        setDeleteConfirmOpen(true);
    };

    // Filter designations
    const filteredDesignations = useMemo(() => {
        if (!searchQuery) return designations;
        const query = searchQuery.toLowerCase();
        return designations.filter(d =>
            d.name?.toLowerCase().includes(query) ||
            d.code?.toLowerCase().includes(query) ||
            d.description?.toLowerCase().includes(query)
        );
    }, [designations, searchQuery]);

    // Get level badge color
    const getLevelColor = (level) => {
        if (level <= 2) return "danger";
        if (level <= 4) return "warning";
        if (level <= 6) return "primary";
        return "default";
    };

    // Theme-aware styles
    const styles = {
        container: isDark
            ? "bg-transparent"
            : "bg-gray-50",
        card: isDark
            ? "bg-white/5 border-white/10"
            : "bg-white border-gray-200 shadow-sm",
        cardHover: isDark
            ? "hover:bg-white/10"
            : "hover:bg-gray-50",
        text: isDark
            ? "text-white"
            : "text-gray-900",
        textSecondary: isDark
            ? "text-gray-400"
            : "text-gray-600",
        textMuted: isDark
            ? "text-gray-500"
            : "text-gray-400",
        input: isDark
            ? "bg-white/5 border-white/10"
            : "bg-white border-gray-300",
        table: isDark
            ? "bg-white/5"
            : "bg-white",
        tableHeader: isDark
            ? "bg-white/10 text-gray-300"
            : "bg-gray-100 text-gray-700",
        tableRow: isDark
            ? "border-white/5 hover:bg-white/5"
            : "border-gray-100 hover:bg-gray-50",
        modal: isDark
            ? "bg-gray-900 border-white/10"
            : "bg-white border-gray-200",
        iconBg: (color) => isDark
            ? `${color}/20`
            : `${color}/10`,
    };

    // Get primary color from theme
    const primaryColor = currentColors?.primary
        ? `hsl(${currentColors.primary})`
        : "#3B82F6";

    return (
        <div className={`p-6 min-h-screen ${styles.container}`}>
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className={`text-2xl font-bold ${styles.text} flex items-center gap-3`}>
                        <div
                            className="p-2 rounded-lg"
                            style={{
                                background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`
                            }}
                        >
                            <Briefcase className="w-6 h-6 text-white" />
                        </div>
                        Designations
                    </h1>
                    <p className={`${styles.textSecondary} mt-1`}>
                        Manage employee designations and hierarchy levels
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <Button
                        variant="flat"
                        size="sm"
                        className={isDark ? "bg-white/10 text-white" : "bg-gray-100 text-gray-700"}
                        onPress={handleSeedDefaults}
                        startContent={<Layers className="w-4 h-4" />}
                    >
                        Seed Defaults
                    </Button>
                    <Button
                        size="sm"
                        onPress={handleAdd}
                        startContent={<Plus className="w-4 h-4" />}
                        style={{
                            background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`,
                            color: "white"
                        }}
                    >
                        Add Designation
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-row items-center gap-4 p-4">
                        <div
                            className="p-3 rounded-xl"
                            style={{ backgroundColor: `${primaryColor}20` }}
                        >
                            <Briefcase className="w-6 h-6" style={{ color: primaryColor }} />
                        </div>
                        <div>
                            <p className={`text-sm ${styles.textSecondary}`}>Total Designations</p>
                            <p className={`text-2xl font-bold ${styles.text}`}>{stats.totalDesignations}</p>
                        </div>
                    </CardBody>
                </Card>
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-row items-center gap-4 p-4">
                        <div
                            className="p-3 rounded-xl"
                            style={{ backgroundColor: isDark ? "rgba(59, 130, 246, 0.2)" : "rgba(59, 130, 246, 0.1)" }}
                        >
                            <Users className="w-6 h-6 text-blue-500" />
                        </div>
                        <div>
                            <p className={`text-sm ${styles.textSecondary}`}>Total Employees</p>
                            <p className={`text-2xl font-bold ${styles.text}`}>{stats.totalEmployees}</p>
                        </div>
                    </CardBody>
                </Card>
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-row items-center gap-4 p-4">
                        <div
                            className="p-3 rounded-xl"
                            style={{ backgroundColor: isDark ? "rgba(34, 197, 94, 0.2)" : "rgba(34, 197, 94, 0.1)" }}
                        >
                            <TrendingUp className="w-6 h-6 text-green-500" />
                        </div>
                        <div>
                            <p className={`text-sm ${styles.textSecondary}`}>Active Designations</p>
                            <p className={`text-2xl font-bold ${styles.text}`}>
                                {designations.filter(d => d.isActive).length}
                            </p>
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Search & Filters */}
            <div className="flex items-center gap-3 mb-6">
                <div className="relative flex-1 max-w-md">
                    <Search className={`absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 ${styles.textMuted}`} />
                    <Input
                        placeholder="Search designations..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        classNames={{
                            input: "pl-9",
                            inputWrapper: styles.input
                        }}
                        isClearable
                        onClear={() => setSearchQuery("")}
                    />
                </div>
                <Button
                    isIconOnly
                    variant="flat"
                    className={isDark ? "bg-white/10" : "bg-gray-100"}
                    onPress={fetchDesignations}
                    isLoading={loading}
                >
                    <RefreshCw className={`w-4 h-4 ${styles.textSecondary}`} />
                </Button>
            </div>

            {/* Designations Table */}
            {loading ? (
                <div className="flex items-center justify-center h-64">
                    <Spinner size="lg" color="primary" />
                </div>
            ) : filteredDesignations.length === 0 ? (
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-col items-center justify-center py-16">
                        <Briefcase className={`w-16 h-16 ${styles.textMuted} mb-4`} />
                        <p className={`text-lg font-medium ${styles.textSecondary}`}>No designations found</p>
                        <p className={`text-sm ${styles.textMuted} mt-1`}>
                            {searchQuery ? "Try adjusting your search" : "Click 'Add Designation' or 'Seed Defaults' to get started"}
                        </p>
                    </CardBody>
                </Card>
            ) : (
                <Card className={`${styles.card} border overflow-hidden`}>
                    <Table
                        aria-label="Designations table"
                        classNames={{
                            wrapper: "bg-transparent",
                            th: styles.tableHeader,
                            td: styles.text,
                            tr: styles.tableRow
                        }}
                    >
                        <TableHeader>
                            <TableColumn>DESIGNATION</TableColumn>
                            <TableColumn>CODE</TableColumn>
                            <TableColumn>LEVEL</TableColumn>
                            <TableColumn>EMPLOYEES</TableColumn>
                            <TableColumn>STATUS</TableColumn>
                            <TableColumn>ACTIONS</TableColumn>
                        </TableHeader>
                        <TableBody>
                            {filteredDesignations.map((designation) => (
                                <TableRow key={designation._id} className={styles.tableRow}>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <div
                                                className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm"
                                                style={{ backgroundColor: designation.color || "#3498DB" }}
                                            >
                                                {designation.code?.substring(0, 2) || "??"}
                                            </div>
                                            <div>
                                                <p className={`font-medium ${styles.text}`}>{designation.name}</p>
                                                {designation.description && (
                                                    <p className={`text-xs ${styles.textMuted} truncate max-w-[200px]`}>
                                                        {designation.description}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            variant="flat"
                                            className={isDark ? "bg-white/10 text-white" : "bg-gray-100 text-gray-700"}
                                        >
                                            {designation.code}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            color={getLevelColor(designation.level)}
                                            variant="flat"
                                        >
                                            Level {designation.level}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <div className={`flex items-center gap-2 ${styles.textSecondary}`}>
                                            <Users className="w-4 h-4" />
                                            <span className={`font-medium ${styles.text}`}>{designation.employeeCount || 0}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Switch
                                            size="sm"
                                            isSelected={designation.isActive}
                                            color="success"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Tooltip content="Edit">
                                                <Button
                                                    isIconOnly
                                                    size="sm"
                                                    variant="light"
                                                    onPress={() => handleEdit(designation)}
                                                >
                                                    <Edit2 className={`w-4 h-4 ${styles.textSecondary}`} />
                                                </Button>
                                            </Tooltip>
                                            <Tooltip content={designation.employeeCount > 0 ? "Cannot delete - has employees" : "Delete"}>
                                                <Button
                                                    isIconOnly
                                                    size="sm"
                                                    variant="light"
                                                    color="danger"
                                                    onPress={() => confirmDelete(designation)}
                                                    isDisabled={designation.employeeCount > 0}
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
                                            </Tooltip>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}

            {/* Add/Edit Modal */}
            <Modal isOpen={isOpen} onClose={onClose} size="lg">
                <ModalContent className={`${styles.modal} border`}>
                    <ModalHeader className={`border-b ${isDark ? "border-white/10" : "border-gray-200"}`}>
                        <div className="flex items-center gap-3">
                            <div
                                className="p-2 rounded-lg"
                                style={{ backgroundColor: `${primaryColor}20` }}
                            >
                                <Briefcase className="w-5 h-5" style={{ color: primaryColor }} />
                            </div>
                            <span className={styles.text}>
                                {isEditing ? "Edit Designation" : "Add New Designation"}
                            </span>
                        </div>
                    </ModalHeader>
                    <ModalBody className="py-6">
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    label="Designation Name"
                                    placeholder="e.g., Senior Design Engineer"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    isRequired
                                    classNames={{
                                        inputWrapper: styles.input,
                                        label: styles.textSecondary
                                    }}
                                />
                                <Input
                                    label="Code"
                                    placeholder="e.g., SDE"
                                    value={formData.code}
                                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                    isRequired
                                    maxLength={10}
                                    classNames={{
                                        inputWrapper: styles.input,
                                        label: styles.textSecondary
                                    }}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    label="Hierarchy Level"
                                    type="number"
                                    min={1}
                                    max={10}
                                    value={formData.level}
                                    onChange={(e) => setFormData({ ...formData, level: parseInt(e.target.value) || 5 })}
                                    description="1 = Highest (e.g., Manager)"
                                    classNames={{
                                        inputWrapper: styles.input,
                                        label: styles.textSecondary
                                    }}
                                />
                                <div>
                                    <label className={`text-sm ${styles.textSecondary} mb-2 block`}>Color</label>
                                    <div className="flex flex-wrap gap-2">
                                        {COLOR_PALETTE.map((color) => (
                                            <button
                                                key={color}
                                                className={`w-8 h-8 rounded-lg transition-all ${formData.color === color ? 'ring-2 ring-offset-2' : ''}`}
                                                style={{
                                                    backgroundColor: color,
                                                    ringColor: primaryColor,
                                                    ringOffsetColor: isDark ? "#1f2937" : "#ffffff"
                                                }}
                                                onClick={() => setFormData({ ...formData, color })}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <Input
                                label="Description"
                                placeholder="Brief description of this designation..."
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                classNames={{
                                    inputWrapper: styles.input,
                                    label: styles.textSecondary
                                }}
                            />

                            {/* Preview */}
                            <div className={`p-4 rounded-lg border ${isDark ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"}`}>
                                <p className={`text-xs ${styles.textMuted} mb-2`}>Preview</p>
                                <div className="flex items-center gap-3">
                                    <div
                                        className="w-12 h-12 rounded-lg flex items-center justify-center text-white font-bold"
                                        style={{ backgroundColor: formData.color }}
                                    >
                                        {formData.code?.substring(0, 2) || "??"}
                                    </div>
                                    <div>
                                        <p className={`font-medium ${styles.text}`}>{formData.name || "Designation Name"}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <Chip size="sm" variant="flat" className={isDark ? "bg-white/10" : "bg-gray-100"}>
                                                {formData.code || "CODE"}
                                            </Chip>
                                            <Chip size="sm" color={getLevelColor(formData.level)} variant="flat">
                                                Level {formData.level}
                                            </Chip>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter className={`border-t ${isDark ? "border-white/10" : "border-gray-200"}`}>
                        <Button variant="light" onPress={onClose} className={styles.textSecondary}>
                            Cancel
                        </Button>
                        <Button
                            onPress={handleSave}
                            isLoading={saving}
                            isDisabled={!formData.name?.trim() || !formData.code?.trim()}
                            style={{
                                background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`,
                                color: "white"
                            }}
                        >
                            {isEditing ? "Update" : "Create"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal isOpen={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} size="sm">
                <ModalContent className={`${styles.modal} border`}>
                    <ModalHeader className="text-red-500 flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5" />
                        Delete Designation
                    </ModalHeader>
                    <ModalBody>
                        <p className={styles.textSecondary}>
                            Are you sure you want to delete <span className={`font-bold ${styles.text}`}>{selectedDesignation?.name}</span>?
                        </p>
                        {selectedDesignation?.employeeCount > 0 && (
                            <div className={`p-3 rounded-lg ${isDark ? "bg-red-500/10 border-red-500/30" : "bg-red-50 border-red-200"} border mt-3`}>
                                <p className="text-sm text-red-500">
                                    This designation has {selectedDesignation.employeeCount} employee(s) assigned.
                                    You cannot delete it until all employees are reassigned.
                                </p>
                            </div>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setDeleteConfirmOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            color="danger"
                            onPress={handleDelete}
                            isDisabled={selectedDesignation?.employeeCount > 0}
                        >
                            Delete
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
};

export default DesignationsPage;
