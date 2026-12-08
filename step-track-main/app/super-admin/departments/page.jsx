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
    useDisclosure,
    Textarea
} from "@heroui/react";
import {
    Plus,
    Search,
    Edit2,
    Trash2,
    Users,
    Building2,
    RefreshCw,
    AlertTriangle,
    TrendingUp,
    LayoutGrid,
    CalendarRange
} from "lucide-react";
import { useSelector } from "react-redux";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import toast from "react-hot-toast";
import { useTheme } from "@/app/components/ThemeProvider";
import { showsInTaskSchedule } from "@/app/utils/departmentSchedule";

const DepartmentsPage = () => {
    const user = useSelector((state) => state.user.user);
    const { theme, currentColors } = useTheme();
    const isDark = theme === "dark";

    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [stats, setStats] = useState({ totalDepartments: 0, totalEmployees: 0 });

    // Modal states
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [isEditing, setIsEditing] = useState(false);
    const [selectedDept, setSelectedDept] = useState(null);
    const [formData, setFormData] = useState({
        name: "",
        code: "",
        description: "",
        isActive: true,
        showInTaskSchedule: false
    });
    const [savingSchedule, setSavingSchedule] = useState(null);
    const [saving, setSaving] = useState(false);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

    // Fetch departments
    const fetchDepartments = async () => {
        if (!user?.token) return;
        setLoading(true);
        try {
            const res = await GetCall("department?includeInactive=true", "", user.token);
            if (res.status === 200 && res.data.success) {
                setDepartments(res.data.departments || []);
                const totalEmps = res.data.departments?.reduce((sum, d) => sum + (d.employeeCount || 0), 0) || 0;
                setStats({
                    totalDepartments: res.data.departments?.length || 0,
                    totalEmployees: totalEmps
                });
            }
        } catch (error) {
            console.error("Error fetching departments:", error);
            toast.error("Failed to load departments");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDepartments();
    }, [user?.token]);

    // Open add modal
    const handleAdd = () => {
        setIsEditing(false);
        setSelectedDept(null);
        setFormData({
            name: "",
            code: "",
            description: "",
            isActive: true,
            showInTaskSchedule: false
        });
        onOpen();
    };

    // Open edit modal
    const handleEdit = (dept) => {
        setIsEditing(true);
        setSelectedDept(dept);
        setFormData({
            name: dept.name,
            code: dept.code,
            description: dept.description || "",
            isActive: dept.isActive,
            showInTaskSchedule: showsInTaskSchedule(dept)
        });
        onOpen();
    };

    // Save department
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
            if (isEditing && selectedDept) {
                res = await PutCall(`department/${selectedDept._id}`, payload, user.token);
            } else {
                res = await PostCall("department", payload, user.token);
            }

            if (res.status === 200 || res.status === 201) {
                toast.success(isEditing ? "Department updated!" : "Department created!");
                onClose();
                fetchDepartments();
            } else {
                toast.error(res.data?.message || "Failed to save");
            }
        } catch (error) {
            toast.error("Failed to save department");
        } finally {
            setSaving(false);
        }
    };

    // Show / hide this department's tasks in Task Schedule (optimistic)
    const toggleSchedule = async (dept, value) => {
        setSavingSchedule(dept._id);
        setDepartments((list) => list.map((d) => (d._id === dept._id ? { ...d, showInTaskSchedule: value } : d)));
        try {
            const res = await PutCall(`department/${dept._id}`, { showInTaskSchedule: value, updatedBy: user._id }, user.token);
            if (res.status !== 200) throw new Error(res.data?.message);
            toast.success(value ? `${dept.name} tasks shown in Task Schedule` : `${dept.name} tasks hidden from Task Schedule`);
        } catch (error) {
            setDepartments((list) => list.map((d) => (d._id === dept._id ? { ...d, showInTaskSchedule: dept.showInTaskSchedule } : d)));
            toast.error("Could not update the Task Schedule setting");
        } finally {
            setSavingSchedule(null);
        }
    };

    // Delete department
    const handleDelete = async () => {
        if (!selectedDept) return;

        try {
            const res = await DeleteCall(`department/${selectedDept._id}`, user.token);
            if (res.status === 200 && res.data.success) {
                toast.success("Department deleted!");
                setDeleteConfirmOpen(false);
                setSelectedDept(null);
                fetchDepartments();
            } else {
                toast.error(res.data?.message || "Cannot delete department");
            }
        } catch (error) {
            toast.error("Failed to delete");
        }
    };

    // Confirm delete
    const confirmDelete = (dept) => {
        setSelectedDept(dept);
        setDeleteConfirmOpen(true);
    };

    // Filter departments
    const filteredDepartments = useMemo(() => {
        if (!searchQuery) return departments;
        const query = searchQuery.toLowerCase();
        return departments.filter(d =>
            d.name?.toLowerCase().includes(query) ||
            d.code?.toLowerCase().includes(query) ||
            d.description?.toLowerCase().includes(query)
        );
    }, [departments, searchQuery]);

    // Theme-aware styles
    const styles = {
        container: isDark ? "bg-transparent" : "bg-gray-50",
        card: isDark ? "bg-white/5 border-white/10" : "bg-white border-gray-200 shadow-sm",
        text: isDark ? "text-white" : "text-gray-900",
        textSecondary: isDark ? "text-gray-400" : "text-gray-600",
        textMuted: isDark ? "text-gray-500" : "text-gray-400",
        input: isDark ? "bg-white/5 border-white/10" : "bg-white border-gray-300",
        tableHeader: isDark ? "bg-white/10 text-gray-300" : "bg-gray-100 text-gray-700",
        tableRow: isDark ? "border-white/5 hover:bg-white/5" : "border-gray-100 hover:bg-gray-50",
        modal: isDark ? "bg-gray-900 border-white/10" : "bg-white border-gray-200",
    };

    const primaryColor = currentColors?.primary ? `hsl(${currentColors.primary})` : "#3B82F6";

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
                            <Building2 className="w-6 h-6 text-white" />
                        </div>
                        Departments
                    </h1>
                    <p className={`${styles.textSecondary} mt-1`}>
                        Centrally manage organizational departments and structure
                    </p>
                </div>

                <Button
                    size="sm"
                    onPress={handleAdd}
                    startContent={<Plus className="w-4 h-4" />}
                    style={{
                        background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`,
                        color: "white"
                    }}
                >
                    Add Department
                </Button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-row items-center gap-4 p-4">
                        <div className="p-3 rounded-xl" style={{ backgroundColor: `${primaryColor}20` }}>
                            <Building2 className="w-6 h-6" style={{ color: primaryColor }} />
                        </div>
                        <div>
                            <p className={`text-sm ${styles.textSecondary}`}>Total Departments</p>
                            <p className={`text-2xl font-bold ${styles.text}`}>{stats.totalDepartments}</p>
                        </div>
                    </CardBody>
                </Card>
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-row items-center gap-4 p-4">
                        <div className="p-3 rounded-xl" style={{ backgroundColor: "rgba(59, 130, 246, 0.1)" }}>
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
                        <div className="p-3 rounded-xl" style={{ backgroundColor: "rgba(34, 197, 94, 0.1)" }}>
                            <TrendingUp className="w-6 h-6 text-green-500" />
                        </div>
                        <div>
                            <p className={`text-sm ${styles.textSecondary}`}>Active Depts</p>
                            <p className={`text-2xl font-bold ${styles.text}`}>
                                {departments.filter(d => d.isActive).length}
                            </p>
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Search & Refresh */}
            <div className="flex items-center gap-3 mb-6">
                <div className="relative flex-1 max-w-md">
                    <Search className={`absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 ${styles.textMuted}`} />
                    <Input
                        placeholder="Search departments..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        classNames={{ input: "pl-9", inputWrapper: styles.input }}
                        isClearable
                        onClear={() => setSearchQuery("")}
                    />
                </div>
                <Button
                    isIconOnly
                    variant="flat"
                    className={isDark ? "bg-white/10" : "bg-gray-100"}
                    onPress={fetchDepartments}
                    isLoading={loading}
                >
                    <RefreshCw className={`w-4 h-4 ${styles.textSecondary}`} />
                </Button>
            </div>

            {/* Departments Table */}
            {loading ? (
                <div className="flex items-center justify-center h-64">
                    <Spinner size="lg" color="primary" />
                </div>
            ) : filteredDepartments.length === 0 ? (
                <Card className={`${styles.card} border`}>
                    <CardBody className="flex flex-col items-center justify-center py-16">
                        <LayoutGrid className={`w-16 h-16 ${styles.textMuted} mb-4`} />
                        <p className={`text-lg font-medium ${styles.textSecondary}`}>No departments found</p>
                        <p className={`text-sm ${styles.textMuted} mt-1`}>
                            {searchQuery ? "Try adjusting your search" : "Click 'Add Department' to get started"}
                        </p>
                    </CardBody>
                </Card>
            ) : (
                <Card className={`${styles.card} border overflow-hidden`}>
                    <Table
                        aria-label="Departments table"
                        classNames={{
                            wrapper: "bg-transparent",
                            th: styles.tableHeader,
                            td: styles.text,
                            tr: styles.tableRow
                        }}
                    >
                        <TableHeader>
                            <TableColumn>DEPARTMENT</TableColumn>
                            <TableColumn>CODE</TableColumn>
                            <TableColumn>EMPLOYEES</TableColumn>
                            <TableColumn>STATUS</TableColumn>
                            <TableColumn>
                                <Tooltip content="Tasks of employees in these departments are shown by default in Task Schedule. Users can still change the Department filter there.">
                                    <span className="inline-flex items-center gap-1.5"><CalendarRange className="w-3.5 h-3.5" />TASK SCHEDULE</span>
                                </Tooltip>
                            </TableColumn>
                            <TableColumn>ACTIONS</TableColumn>
                        </TableHeader>
                        <TableBody>
                            {filteredDepartments.map((dept) => (
                                <TableRow key={dept._id} className={styles.tableRow}>
                                    <TableCell>
                                        <div>
                                            <p className={`font-medium ${styles.text}`}>{dept.name}</p>
                                            {dept.description && (
                                                <p className={`text-xs ${styles.textMuted} truncate max-w-[300px]`}>
                                                    {dept.description}
                                                </p>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Chip size="sm" variant="flat" className={isDark ? "bg-white/10 text-white" : "bg-gray-100 text-gray-700"}>
                                            {dept.code}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <div className={`flex items-center gap-2 ${styles.textSecondary}`}>
                                            <Users className="w-4 h-4" />
                                            <span className={`font-medium ${styles.text}`}>{dept.employeeCount || 0}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            color={dept.isActive ? "success" : "default"}
                                            variant="flat"
                                        >
                                            {dept.isActive ? "Active" : "Inactive"}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Switch
                                                size="sm"
                                                color="primary"
                                                aria-label={`Show ${dept.name} tasks in Task Schedule`}
                                                isSelected={showsInTaskSchedule(dept)}
                                                isDisabled={savingSchedule === dept._id}
                                                onValueChange={(v) => toggleSchedule(dept, v)}
                                            />
                                            <span className={`text-xs ${styles.textMuted}`}>
                                                {showsInTaskSchedule(dept) ? "Shown" : "Hidden"}
                                                {typeof dept.showInTaskSchedule !== "boolean" && " (default)"}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Tooltip content="Edit">
                                                <Button isIconOnly size="sm" variant="light" onPress={() => handleEdit(dept)}>
                                                    <Edit2 className={`w-4 h-4 ${styles.textSecondary}`} />
                                                </Button>
                                            </Tooltip>
                                            <Tooltip content={dept.employeeCount > 0 ? "Cannot delete - has employees" : "Delete"}>
                                                <Button
                                                    isIconOnly
                                                    size="sm"
                                                    variant="light"
                                                    color="danger"
                                                    onPress={() => confirmDelete(dept)}
                                                    isDisabled={dept.employeeCount > 0}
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
                            <Building2 className="w-5 h-5" style={{ color: primaryColor }} />
                            <span className={styles.text}>{isEditing ? "Edit Department" : "Add New Department"}</span>
                        </div>
                    </ModalHeader>
                    <ModalBody className="py-6">
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    label="Department Name"
                                    placeholder="e.g., Engineering"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    isRequired
                                    classNames={{ inputWrapper: styles.input, label: styles.textSecondary }}
                                />
                                <Input
                                    label="Code"
                                    placeholder="e.g., ENG"
                                    value={formData.code}
                                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                    isRequired
                                    maxLength={10}
                                    classNames={{ inputWrapper: styles.input, label: styles.textSecondary }}
                                />
                            </div>
                            <Textarea
                                label="Description"
                                placeholder="Describe the department's focus..."
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                classNames={{ inputWrapper: styles.input, label: styles.textSecondary }}
                            />
                            <div className="flex items-center justify-between p-3 rounded-lg border border-white/10">
                                <div>
                                    <p className={`text-sm font-medium ${styles.text}`}>Active Status</p>
                                    <p className={`text-xs ${styles.textMuted}`}>Disabled departments cannot be assigned to new employees</p>
                                </div>
                                <Switch
                                    isSelected={formData.isActive}
                                    onValueChange={(val) => setFormData({ ...formData, isActive: val })}
                                    color="success"
                                />
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg border border-white/10">
                                <div>
                                    <p className={`text-sm font-medium ${styles.text}`}>Show tasks in Task Schedule</p>
                                    <p className={`text-xs ${styles.textMuted}`}>Tasks assigned to this department's employees are listed by default</p>
                                </div>
                                <Switch
                                    isSelected={formData.showInTaskSchedule}
                                    onValueChange={(val) => setFormData({ ...formData, showInTaskSchedule: val })}
                                    color="primary"
                                />
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter className={`border-t ${isDark ? "border-white/10" : "border-gray-200"}`}>
                        <Button variant="light" onPress={onClose} className={styles.textSecondary}>Cancel</Button>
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
                        <AlertTriangle className="w-5 h-5" /> Delete Department
                    </ModalHeader>
                    <ModalBody>
                        <p className={styles.textSecondary}>
                            Are you sure you want to delete <span className={`font-bold ${styles.text}`}>{selectedDept?.name}</span>?
                        </p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setDeleteConfirmOpen(false)}>Cancel</Button>
                        <Button color="danger" onPress={handleDelete}>Delete</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
};

export default DepartmentsPage;
