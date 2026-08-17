"use client";
import React, { useEffect, useState, useMemo } from "react";
import {
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Button,
    Chip,
    Tooltip,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Input,
    Tabs,
    Tab,
    Card,
    CardBody,
    CardHeader,
    RadioGroup,
    Radio,
    Checkbox,
    Autocomplete,
    AutocompleteItem,
    Spinner,
    Switch,
    Accordion,
    AccordionItem,
    Badge,
    Progress,
} from "@heroui/react";
import {
    PlusIcon,
    PencilIcon,
    TrashIcon,
    CheckIcon,
    Search,
    Shield,
    Users,
    Settings,
    ChevronDown,
    ChevronRight,
    Eye,
    EyeOff,
    RefreshCw,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

// ═══════════════════════════════════════════════════════════════
// CATEGORY ICONS MAPPING
// ═══════════════════════════════════════════════════════════════
const categoryIcons = {
    "Core": "🏠",
    "People Management": "👥",
    "Work Management": "💼",
    "Leave & Attendance": "🏖️",
    "Reports & Analytics": "📊",
    "Administration": "⚙️",
    "Configuration": "🛠️"
};

const categoryColors = {
    "Core": "from-blue-500 to-cyan-500",
    "People Management": "from-purple-500 to-pink-500",
    "Work Management": "from-green-500 to-emerald-500",
    "Leave & Attendance": "from-orange-500 to-amber-500",
    "Reports & Analytics": "from-indigo-500 to-violet-500",
    "Administration": "from-red-500 to-rose-500",
    "Configuration": "from-gray-500 to-slate-500"
};

export default function RoleManagementPage() {
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isOpen, setIsOpen] = useState(false);
    const [editingRole, setEditingRole] = useState(null);
    const [saving, setSaving] = useState(false);

    // Form State
    const [roleName, setRoleName] = useState("");
    const [roleDesc, setRoleDesc] = useState("");
    const [selectedPermissions, setSelectedPermissions] = useState(new Set());

    // Client Access State
    const [accessType, setAccessType] = useState("ALL");
    const [specificClients, setSpecificClients] = useState([]);
    const [canCreateClient, setCanCreateClient] = useState(false);
    const [allClients, setAllClients] = useState([]);

    // System Metadata
    const [permissionCategories, setPermissionCategories] = useState([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedCategories, setExpandedCategories] = useState(new Set());
    const [showOnlySelected, setShowOnlySelected] = useState(false);

    const user = useSelector((state) => state.user.user);

    useEffect(() => {
        fetchRoles();
        fetchSystemPermissions();
        fetchClients();
    }, []);

    // Expand all categories by default when loaded
    useEffect(() => {
        if (permissionCategories.length > 0) {
            setExpandedCategories(new Set(permissionCategories.map(c => c.category)));
        }
    }, [permissionCategories]);

    const fetchRoles = async () => {
        try {
            setLoading(true);
            const res = await GetCall("role/list", null, user?.token);
            if (res?.data?.success) {
                setRoles(res.data.data || []);
            }
        } catch (error) {
            console.error("Error fetching roles:", error);
            toast.error("Failed to load roles");
        } finally {
            setLoading(false);
        }
    };

    const fetchSystemPermissions = async () => {
        try {
            const res = await GetCall("role/permissions", null, user?.token);
            if (res?.data?.success) {
                let perms = res.data.data || [];

                // Inject "manage_completed" permission into "Work Management" -> "Task Schedule" (or "tasks")
                // Loop to find the category and module
                perms = perms.map(cat => {
                    if (cat.category === "Work Management" || cat.category === "Task Management") {
                        return {
                            ...cat,
                            modules: cat.modules.map(mod => {
                                // Checking for common keys for task schedule module
                                if (mod.key === "task_schedule" || mod.key === "tasks" || mod.key === "live-tasks") {
                                    // Check if action already exists
                                    if (!mod.actions.find(a => a.value === "manage_completed")) {
                                        return {
                                            ...mod,
                                            actions: [
                                                ...mod.actions,
                                                {
                                                    label: "Manage Completed Tasks",
                                                    value: "manage_completed",
                                                    description: "Allow adding errors and editing tasks after they are marked as completed"
                                                }
                                            ]
                                        };
                                    }
                                }
                                return mod;
                            })
                        };
                    }
                    return cat;
                });

                setPermissionCategories(perms);
            }
        } catch (error) {
            console.error("Error fetching permissions:", error);
        }
    };

    const fetchClients = async () => {
        try {
            const { data } = await PostCall("client/get-all-clients-v2", { limit: 1000, filter: 'active' }, user?.token);
            if (data?.clients) {
                setAllClients(data.clients.map(c => ({ label: c.name, value: c._id })));
            }
        } catch (error) {
            console.error("Error fetching clients:", error);
        }
    };

    const handleOpen = (role = null) => {
        if (role) {
            setEditingRole(role);
            setRoleName(role.name);
            setRoleDesc(role.description || "");
            setSelectedPermissions(new Set(role.permissions || []));
            const clientAccess = role.clientAccess || { accessType: "ALL", specificClientIds: [], canCreate: false };
            setAccessType(clientAccess.accessType);
            setSpecificClients(clientAccess.specificClientIds || []);
            setCanCreateClient(clientAccess.canCreate);
        } else {
            setEditingRole(null);
            setRoleName("");
            setRoleDesc("");
            setSelectedPermissions(new Set());
            setAccessType("ALL");
            setSpecificClients([]);
            setCanCreateClient(false);
        }
        setSearchQuery("");
        setShowOnlySelected(false);
        setIsOpen(true);
    };

    const handleSave = async () => {
        if (!roleName.trim()) return toast.error("Role name is required");

        setSaving(true);
        const payload = {
            name: roleName,
            description: roleDesc,
            permissions: Array.from(selectedPermissions),
            clientAccess: {
                accessType,
                specificClientIds: accessType === "SPECIFIC" ? specificClients : [],
                canCreate: canCreateClient
            },
            updatedBy: user?._id
        };

        if (!editingRole) payload.createdBy = user?._id;
        if (editingRole) payload.id = editingRole._id;

        try {
            const url = editingRole ? "role/update" : "role/create";
            const res = await PostCall(url, payload, user?.token);

            if (res?.data?.success) {
                toast.success(editingRole ? "Role updated successfully!" : "Role created successfully!");
                setIsOpen(false);
                fetchRoles();
            } else {
                toast.error(res?.message || "Operation failed");
            }
        } catch (error) {
            console.error("Error saving role:", error);
            toast.error("An error occurred");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm("Are you sure you want to delete this role? This action cannot be undone.")) return;
        try {
            const res = await PostCall("role/delete", { id }, user?.token);
            if (res?.data?.success) {
                toast.success("Role deleted successfully");
                fetchRoles();
            } else {
                toast.error(res?.message || "Failed to delete");
            }
        } catch (error) {
            console.error("Error deleting role:", error);
            toast.error(error.message || "Failed to delete");
        }
    };

    // ═══════════════════════════════════════════════════════════════
    // PERMISSION MANAGEMENT
    // ═══════════════════════════════════════════════════════════════

    const togglePermission = (permissionKey) => {
        const newSet = new Set(selectedPermissions);
        if (newSet.has(permissionKey)) {
            newSet.delete(permissionKey);
        } else {
            newSet.add(permissionKey);
        }
        setSelectedPermissions(newSet);
    };

    const toggleModuleAll = (moduleKey, actions) => {
        const newSet = new Set(selectedPermissions);
        const moduleActionKeys = actions.map(a => `${moduleKey}.${a.value}`);
        const allSelected = moduleActionKeys.every(k => newSet.has(k));

        if (allSelected) {
            moduleActionKeys.forEach(k => newSet.delete(k));
        } else {
            moduleActionKeys.forEach(k => newSet.add(k));
        }
        setSelectedPermissions(newSet);
    };

    const toggleCategoryAll = (category) => {
        const newSet = new Set(selectedPermissions);
        const categoryModules = category.modules;

        const allCategoryKeys = categoryModules.flatMap(mod =>
            mod.actions.map(a => `${mod.key}.${a.value}`)
        );

        const allSelected = allCategoryKeys.every(k => newSet.has(k));

        if (allSelected) {
            allCategoryKeys.forEach(k => newSet.delete(k));
        } else {
            allCategoryKeys.forEach(k => newSet.add(k));
        }
        setSelectedPermissions(newSet);
    };

    const selectAllPermissions = () => {
        const allKeys = new Set();
        permissionCategories.forEach(cat => {
            cat.modules.forEach(mod => {
                mod.actions.forEach(action => {
                    allKeys.add(`${mod.key}.${action.value}`);
                });
            });
        });
        setSelectedPermissions(allKeys);
    };

    const clearAllPermissions = () => {
        setSelectedPermissions(new Set());
    };

    const toggleCategoryExpand = (categoryName) => {
        const newSet = new Set(expandedCategories);
        if (newSet.has(categoryName)) {
            newSet.delete(categoryName);
        } else {
            newSet.add(categoryName);
        }
        setExpandedCategories(newSet);
    };

    // ═══════════════════════════════════════════════════════════════
    // FILTERED PERMISSIONS (for search and show selected)
    // ═══════════════════════════════════════════════════════════════

    const filteredCategories = useMemo(() => {
        if (!searchQuery && !showOnlySelected) return permissionCategories;

        return permissionCategories.map(category => ({
            ...category,
            modules: category.modules.map(module => ({
                ...module,
                actions: module.actions.filter(action => {
                    const permKey = `${module.key}.${action.value}`;
                    const matchesSearch = !searchQuery ||
                        action.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        module.name.toLowerCase().includes(searchQuery.toLowerCase());
                    const matchesSelected = !showOnlySelected || selectedPermissions.has(permKey);
                    return matchesSearch && matchesSelected;
                })
            })).filter(mod => mod.actions.length > 0)
        })).filter(cat => cat.modules.length > 0);
    }, [permissionCategories, searchQuery, showOnlySelected, selectedPermissions]);

    // ═══════════════════════════════════════════════════════════════
    // STATISTICS
    // ═══════════════════════════════════════════════════════════════

    const totalPermissions = useMemo(() => {
        return permissionCategories.reduce((acc, cat) =>
            acc + cat.modules.reduce((modAcc, mod) => modAcc + mod.actions.length, 0), 0
        );
    }, [permissionCategories]);

    const selectedCount = selectedPermissions.size;
    const percentSelected = totalPermissions > 0 ? Math.round((selectedCount / totalPermissions) * 100) : 0;

    const getCategoryStats = (category) => {
        const total = category.modules.reduce((acc, mod) => acc + mod.actions.length, 0);
        const selected = category.modules.reduce((acc, mod) =>
            acc + mod.actions.filter(a => selectedPermissions.has(`${mod.key}.${a.value}`)).length, 0
        );
        return { total, selected };
    };

    const getModuleStats = (module) => {
        const total = module.actions.length;
        const selected = module.actions.filter(a => selectedPermissions.has(`${module.key}.${a.value}`)).length;
        return { total, selected };
    };

    // ═══════════════════════════════════════════════════════════════
    // RENDER
    // ═══════════════════════════════════════════════════════════════

    return (
        <div className="w-full p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Shield className="w-7 h-7 text-primary" />
                        Role & Permission Management
                    </h1>
                    <p className="text-gray-500 mt-1">
                        Define roles and control access to features across the application
                    </p>
                </div>
                <Button
                    color="primary"
                    onPress={() => handleOpen()}
                    startContent={<PlusIcon size={18} />}
                    className="shadow-lg"
                >
                    Create New Role
                </Button>
            </div>

            {/* Roles Table */}
            <Card className="backdrop-blur-xl bg-white/5 border border-white/10">
                <CardBody className="p-0">
                    <Table aria-label="Role Table" removeWrapper>
                        <TableHeader>
                            <TableColumn>ROLE NAME</TableColumn>
                            <TableColumn>DESCRIPTION</TableColumn>
                            <TableColumn>TYPE</TableColumn>
                            <TableColumn>PERMISSIONS</TableColumn>
                            <TableColumn>USERS</TableColumn>
                            <TableColumn>ACTIONS</TableColumn>
                        </TableHeader>
                        <TableBody isLoading={loading} loadingContent={<Spinner />}>
                            {roles.map((role) => (
                                <TableRow key={role._id}>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                                                <Shield className="w-4 h-4 text-white" />
                                            </div>
                                            <span className="font-semibold">{role.name}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-gray-400 max-w-[200px] truncate">
                                        {role.description || "No description"}
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            color={role.isSystemRole ? "warning" : "primary"}
                                            variant="flat"
                                        >
                                            {role.isSystemRole ? "🔒 System" : "Custom"}
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        <Chip size="sm" variant="dot" color="success">
                                            {role.permissions?.length || 0} permissions
                                        </Chip>
                                    </TableCell>
                                    <TableCell>
                                        {role.usersCount > 0 ? (
                                            <Tooltip
                                                content={
                                                    <div className="px-2 py-2">
                                                        <div className="text-small font-bold mb-1">Assigned Users</div>
                                                        <ul className="list-disc pl-4 text-tiny space-y-1">
                                                            {role.users?.slice(0, 10).map(u => (
                                                                <li key={u._id}>{u.firstName} {u.lastName}</li>
                                                            ))}
                                                            {role.usersCount > 10 && <li>+ {role.usersCount - 10} more...</li>}
                                                        </ul>
                                                    </div>
                                                }
                                            >
                                                <Chip size="sm" variant="flat" color="secondary" className="cursor-pointer">
                                                    <Users className="w-3 h-3 mr-1" />
                                                    {role.usersCount}
                                                </Chip>
                                            </Tooltip>
                                        ) : (
                                            <span className="text-gray-500 text-sm">No users</span>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex gap-1">
                                            <Tooltip content="Edit Role">
                                                <Button isIconOnly size="sm" variant="light" onPress={() => handleOpen(role)}>
                                                    <PencilIcon size={16} />
                                                </Button>
                                            </Tooltip>
                                            {!role.isSystemRole && (
                                                <Tooltip content="Delete Role" color="danger">
                                                    <Button isIconOnly size="sm" color="danger" variant="light" onPress={() => handleDelete(role._id)}>
                                                        <TrashIcon size={16} />
                                                    </Button>
                                                </Tooltip>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardBody>
            </Card>

            {/* Role Editor Modal */}
            <Modal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                size="5xl"
                scrollBehavior="inside"
                classNames={{
                    base: "bg-gray-900/95 backdrop-blur-xl border border-white/10",
                    header: "border-b border-white/10",
                    body: "py-6",
                    footer: "border-t border-white/10"
                }}
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                                    <Shield className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold">
                                        {editingRole ? `Edit Role: ${editingRole.name}` : "Create New Role"}
                                    </h2>
                                    <p className="text-sm text-gray-400 font-normal">
                                        Configure permissions and access control
                                    </p>
                                </div>
                            </ModalHeader>

                            <ModalBody>
                                {/* Role Details */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                                    <Input
                                        label="Role Name"
                                        placeholder="e.g. Project Manager"
                                        value={roleName}
                                        onValueChange={setRoleName}
                                        isDisabled={editingRole?.isSystemRole}
                                        isRequired
                                        startContent={<Shield className="w-4 h-4 text-gray-400" />}
                                        classNames={{
                                            inputWrapper: "bg-white/5 border border-white/10"
                                        }}
                                    />
                                    <Input
                                        label="Description"
                                        placeholder="Brief description of this role..."
                                        value={roleDesc}
                                        onValueChange={setRoleDesc}
                                        classNames={{
                                            inputWrapper: "bg-white/5 border border-white/10"
                                        }}
                                    />
                                </div>

                                {/* Permission Stats */}
                                <Card className="mb-6 bg-gradient-to-r from-primary/10 to-secondary/10 border border-white/10">
                                    <CardBody className="p-4">
                                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                            <div>
                                                <p className="text-sm text-gray-400">Permissions Selected</p>
                                                <p className="text-2xl font-bold">
                                                    {selectedCount} <span className="text-sm font-normal text-gray-400">/ {totalPermissions}</span>
                                                </p>
                                            </div>
                                            <Progress
                                                value={percentSelected}
                                                className="max-w-md"
                                                color="success"
                                                showValueLabel
                                                size="sm"
                                            />
                                            <div className="flex gap-2">
                                                <Button size="sm" variant="flat" color="success" onPress={selectAllPermissions}>
                                                    <CheckIcon size={14} /> Select All
                                                </Button>
                                                <Button size="sm" variant="flat" color="danger" onPress={clearAllPermissions}>
                                                    Clear All
                                                </Button>
                                            </div>
                                        </div>
                                    </CardBody>
                                </Card>

                                <Tabs aria-label="Role Options" color="primary" variant="underlined">
                                    <Tab key="permissions" title={
                                        <div className="flex items-center gap-2">
                                            <Shield className="w-4 h-4" />
                                            <span>Permissions</span>
                                            <Chip size="sm" variant="flat">{selectedCount}</Chip>
                                        </div>
                                    }>
                                        {/* Search and Filters */}
                                        <div className="flex flex-col md:flex-row gap-4 my-4">
                                            <Input
                                                placeholder="Search permissions..."
                                                value={searchQuery}
                                                onValueChange={setSearchQuery}
                                                startContent={<Search className="w-4 h-4 text-gray-400" />}
                                                className="flex-1"
                                                classNames={{
                                                    inputWrapper: "bg-white/5 border border-white/10"
                                                }}
                                            />
                                            <div className="flex items-center gap-2">
                                                <Switch
                                                    isSelected={showOnlySelected}
                                                    onValueChange={setShowOnlySelected}
                                                    size="sm"
                                                >
                                                    Show selected only
                                                </Switch>
                                            </div>
                                        </div>

                                        {/* Permission Categories */}
                                        <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2">
                                            {filteredCategories.map((category) => {
                                                const stats = getCategoryStats(category);
                                                const isExpanded = expandedCategories.has(category.category);
                                                const allSelected = stats.selected === stats.total;
                                                const someSelected = stats.selected > 0 && stats.selected < stats.total;

                                                return (
                                                    <Card
                                                        key={category.category}
                                                        className="border border-white/10 overflow-hidden"
                                                    >
                                                        {/* Category Header */}
                                                        <div
                                                            className={`p-4 cursor-pointer bg-gradient-to-r ${categoryColors[category.category]} bg-opacity-20 hover:bg-opacity-30 transition-all`}
                                                            onClick={() => toggleCategoryExpand(category.category)}
                                                        >
                                                            <div className="flex items-center justify-between">
                                                                <div className="flex items-center gap-3">
                                                                    {isExpanded ?
                                                                        <ChevronDown className="w-5 h-5" /> :
                                                                        <ChevronRight className="w-5 h-5" />
                                                                    }
                                                                    <span className="text-2xl">{categoryIcons[category.category]}</span>
                                                                    <div>
                                                                        <h3 className="font-bold text-lg">{category.category}</h3>
                                                                        <p className="text-xs text-gray-400">{category.description}</p>
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center gap-3">
                                                                    <Chip
                                                                        size="sm"
                                                                        variant={allSelected ? "solid" : someSelected ? "dot" : "flat"}
                                                                        color={allSelected ? "success" : someSelected ? "warning" : "default"}
                                                                    >
                                                                        {stats.selected}/{stats.total}
                                                                    </Chip>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="flat"
                                                                        color={allSelected ? "danger" : "success"}
                                                                        onPress={(e) => {
                                                                            e.stopPropagation();
                                                                            toggleCategoryAll(category);
                                                                        }}
                                                                    >
                                                                        {allSelected ? "Deselect All" : "Select All"}
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Category Modules */}
                                                        {isExpanded && (
                                                            <CardBody className="p-4 bg-white/5">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                                    {category.modules.map((module) => {
                                                                        const modStats = getModuleStats(module);
                                                                        const modAllSelected = modStats.selected === modStats.total;

                                                                        return (
                                                                            <Card
                                                                                key={module.key}
                                                                                className="border border-white/10 bg-white/5"
                                                                            >
                                                                                <CardHeader className="p-3 pb-2">
                                                                                    <div className="flex justify-between items-center w-full">
                                                                                        <div className="flex items-center gap-2">
                                                                                            <span className="text-lg">{module.icon}</span>
                                                                                            <div>
                                                                                                <h4 className="font-semibold text-sm">{module.name}</h4>
                                                                                                <p className="text-xs text-gray-500">{modStats.selected}/{modStats.total} selected</p>
                                                                                            </div>
                                                                                        </div>
                                                                                        <Switch
                                                                                            size="sm"
                                                                                            isSelected={modAllSelected}
                                                                                            onValueChange={() => toggleModuleAll(module.key, module.actions)}
                                                                                            color="success"
                                                                                        />
                                                                                    </div>
                                                                                </CardHeader>
                                                                                <CardBody className="p-3 pt-0">
                                                                                    <div className="space-y-1">
                                                                                        {module.actions.map((action) => {
                                                                                            const permKey = `${module.key}.${action.value}`;
                                                                                            const isSelected = selectedPermissions.has(permKey);

                                                                                            return (
                                                                                                <Tooltip
                                                                                                    key={permKey}
                                                                                                    content={action.description}
                                                                                                    placement="left"
                                                                                                >
                                                                                                    <div
                                                                                                        className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${isSelected
                                                                                                            ? "bg-success/20 border border-success/30"
                                                                                                            : "hover:bg-white/10 border border-transparent"
                                                                                                            }`}
                                                                                                        onClick={() => togglePermission(permKey)}
                                                                                                    >
                                                                                                        <span className="text-sm">{action.label}</span>
                                                                                                        <Switch
                                                                                                            size="sm"
                                                                                                            isSelected={isSelected}
                                                                                                            onValueChange={() => togglePermission(permKey)}
                                                                                                            color="success"
                                                                                                        />
                                                                                                    </div>
                                                                                                </Tooltip>
                                                                                            );
                                                                                        })}
                                                                                    </div>
                                                                                </CardBody>
                                                                            </Card>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </CardBody>
                                                        )}
                                                    </Card>
                                                );
                                            })}
                                        </div>
                                    </Tab>

                                    <Tab key="scope" title={
                                        <div className="flex items-center gap-2">
                                            <Eye className="w-4 h-4" />
                                            <span>Data Scope</span>
                                        </div>
                                    }>
                                        <Card className="mt-4 border border-white/10 bg-white/5">
                                            <CardBody className="p-6">
                                                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                                    <Eye className="w-5 h-5 text-primary" />
                                                    Client Access Control
                                                </h3>

                                                <div className="flex flex-col gap-6">
                                                    <div className="flex items-center gap-2">
                                                        <Checkbox isSelected={canCreateClient} onValueChange={setCanCreateClient}>
                                                            Allow Creating New Clients
                                                        </Checkbox>
                                                        <p className="text-xs text-gray-500">(If unchecked, user cannot add new clients)</p>
                                                    </div>

                                                    <RadioGroup
                                                        label="View Access Scope"
                                                        value={accessType}
                                                        onValueChange={setAccessType}
                                                        orientation="horizontal"
                                                    >
                                                        <Radio value="ALL">All Clients (Full Access)</Radio>
                                                        <Radio value="SPECIFIC">Specific Clients Only</Radio>
                                                    </RadioGroup>

                                                    {accessType === "SPECIFIC" && (
                                                        <div className="p-4 bg-white/5 rounded-lg border border-white/10">
                                                            <h4 className="text-sm font-medium mb-2">Select Accessible Clients</h4>
                                                            <Autocomplete
                                                                label="Search & Select Clients"
                                                                placeholder="Type client name..."
                                                                className="max-w-md mb-2"
                                                                defaultItems={allClients}
                                                                onSelectionChange={(key) => {
                                                                    if (key && !specificClients.includes(key)) {
                                                                        setSpecificClients([...specificClients, key]);
                                                                    }
                                                                }}
                                                            >
                                                                {(item) => <AutocompleteItem key={item.value}>{item.label}</AutocompleteItem>}
                                                            </Autocomplete>

                                                            <div className="flex flex-wrap gap-2 mt-2">
                                                                {specificClients.map(clientId => {
                                                                    const client = allClients.find(c => c.value === clientId);
                                                                    return (
                                                                        <Chip
                                                                            key={clientId}
                                                                            onClose={() => setSpecificClients(specificClients.filter(id => id !== clientId))}
                                                                            variant="flat"
                                                                            color="primary"
                                                                        >
                                                                            {client?.label || clientId}
                                                                        </Chip>
                                                                    );
                                                                })}
                                                                {specificClients.length === 0 && (
                                                                    <p className="text-sm text-gray-400 italic">No clients selected. User will see an empty list.</p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </CardBody>
                                        </Card>
                                    </Tab>
                                </Tabs>
                            </ModalBody>

                            <ModalFooter>
                                <Button variant="flat" onPress={onClose}>Cancel</Button>
                                <Button
                                    color="primary"
                                    onPress={handleSave}
                                    isLoading={saving}
                                    startContent={!saving && <CheckIcon size={16} />}
                                >
                                    {saving ? "Saving..." : editingRole ? "Update Role" : "Create Role"}
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </div>
    );
}
