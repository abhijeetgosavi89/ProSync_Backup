"use client";
import React, { useState, useEffect } from "react";
import {
    Card,
    CardBody,
    CardHeader,
    Button,
    Input,
    Chip,
    Switch,
    Select,
    SelectItem,
    Textarea,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Tabs,
    Tab,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem,
    Spinner,
    Divider,
    Avatar,
    Tooltip,
    Progress,
    CheckboxGroup,
    Checkbox
} from "@heroui/react";
import {
    Bell,
    Send,
    Users,
    Plus,
    Edit,
    Trash2,
    Settings,
    RefreshCw,
    Eye,
    FileText,
    AlertCircle,
    CheckCircle2,
    Filter,
    Search,
    MoreVertical,
    Megaphone,
    Mail,
    Smartphone,
    Clock,
    Target,
    Zap,
    Volume2,
    VolumeX,
    MessageSquare,
    TrendingUp,
    AlertTriangle,
    Info,
    Calendar
} from "lucide-react";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import isAuth from "@/components/hooksandhoc/IsAuth";
import moment from "moment";

// Notification categories
const NOTIFICATION_CATEGORIES = [
    { key: "urgent", label: "Urgent", icon: AlertTriangle, color: "danger" },
    { key: "task", label: "Task", icon: FileText, color: "primary" },
    { key: "leave", label: "Leave", icon: Calendar, color: "warning" },
    { key: "system", label: "System", icon: Settings, color: "secondary" },
    { key: "reminder", label: "Reminder", icon: Clock, color: "default" },
    { key: "general", label: "General", icon: Info, color: "success" }
];

// Channel options
const CHANNELS = [
    { key: "push", label: "Push Notification", icon: Smartphone },
    { key: "email", label: "Email", icon: Mail },
    { key: "inApp", label: "In-App", icon: Bell }
];

// Trigger types
const TRIGGER_TYPES = [
    { key: "manual", label: "Manual", description: "Send immediately when triggered" },
    { key: "scheduled", label: "Scheduled", description: "Send at a specific time" },
    { key: "event", label: "Event-Based", description: "Triggered by system events" },
    { key: "recurring", label: "Recurring", description: "Repeat on a schedule" }
];

// Event types for triggers
const EVENT_TYPES = [
    { key: "task_assigned", label: "Task Assigned", description: "When a task is assigned to someone" },
    { key: "task_completed", label: "Task Completed", description: "When a task is marked complete" },
    { key: "task_overdue", label: "Task Overdue", description: "When a task passes due date" },
    { key: "leave_requested", label: "Leave Requested", description: "When someone requests leave" },
    { key: "leave_approved", label: "Leave Approved", description: "When leave is approved" },
    { key: "leave_rejected", label: "Leave Rejected", description: "When leave is rejected" },
    { key: "error_reported", label: "Error Reported", description: "When an error is logged" },
    { key: "daily_summary", label: "Daily Summary", description: "Daily digest trigger" },
    { key: "deadline_approaching", label: "Deadline Approaching", description: "3 days before due date" }
];

function NotificationsManagerPage() {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("broadcast");

    // Data states
    const [notificationTriggers, setNotificationTriggers] = useState([]);
    const [broadcastHistory, setBroadcastHistory] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [departments, setDepartments] = useState([]);

    // Modal states
    const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
    const [isTriggerModalOpen, setIsTriggerModalOpen] = useState(false);
    const [isQuietHoursModalOpen, setIsQuietHoursModalOpen] = useState(false);
    const [editingTrigger, setEditingTrigger] = useState(null);

    // Broadcast form
    const [broadcastForm, setBroadcastForm] = useState({
        title: "",
        message: "",
        category: "general",
        channels: ["push", "inApp"],
        recipientType: "all",
        selectedDepartments: [],
        selectedUsers: [],
        priority: "normal",
        scheduleTime: null,
        expiresAt: null
    });

    // Trigger form
    const [triggerForm, setTriggerForm] = useState({
        name: "",
        description: "",
        eventType: "task_assigned",
        triggerType: "event",
        category: "task",
        channels: ["push", "inApp"],
        titleTemplate: "",
        messageTemplate: "",
        isActive: true,
        conditions: {}
    });

    // Quiet hours settings
    const [quietHours, setQuietHours] = useState({
        enabled: true,
        startHour: 22,
        endHour: 7,
        bypassCategories: ["urgent"]
    });

    // Fetch data on mount
    useEffect(() => {
        fetchTriggers();
        fetchBroadcastHistory();
        fetchEmployees();
        fetchQuietHours();
    }, []);

    const fetchTriggers = async () => {
        try {
            const response = await GetCall("email-digest/broadcast/triggers", {}, user.token);
            if (response.status === 200) {
                setNotificationTriggers(response.data || []);
            }
        } catch (error) {
            console.error("Failed to fetch triggers:", error);
            // Set some default triggers for demo
            setNotificationTriggers([
                { _id: "1", name: "Task Assignment", eventType: "task_assigned", isActive: true, channels: ["push", "inApp"] },
                { _id: "2", name: "Task Overdue Alert", eventType: "task_overdue", isActive: true, channels: ["push", "email", "inApp"] },
                { _id: "3", name: "Leave Request", eventType: "leave_requested", isActive: true, channels: ["push", "inApp"] },
            ]);
        }
    };

    const fetchBroadcastHistory = async () => {
        try {
            const response = await GetCall("email-digest/broadcasts?limit=50", {}, user.token);
            if (response.status === 200) {
                // Backend returns { broadcasts: [], total: ... }
                setBroadcastHistory(response.data?.broadcasts || []);
            }
        } catch (error) {
            console.error("Failed to fetch broadcast history:", error);
            setBroadcastHistory([]);
        }
    };

    const fetchEmployees = async () => {
        try {
            const response = await PostCall("user/get-all-user-v2", { limit: 1000 }, user.token);
            if (response.status === 200) {
                const users = Array.isArray(response.data) ? response.data : (response.data?.users || []);
                setEmployees(users);
                const depts = [...new Set(users.map(e => e.department).filter(Boolean))];
                setDepartments(depts);
            }
        } catch (error) {
            console.error("Failed to fetch employees:", error);
        }
    };

    const fetchQuietHours = async () => {
        try {
            const response = await GetCall("app-settings", {}, user.token);
            if (response.status === 200 && response.data?.quietHours) {
                setQuietHours(response.data.quietHours);
            }
        } catch (error) {
            console.error("Failed to fetch quiet hours:", error);
        }
    };

    const handleSendBroadcast = async () => {
        if (!broadcastForm.title || !broadcastForm.message) {
            addToast({ title: "Title and message are required", color: "danger" });
            return;
        }

        setLoading(true);
        setLoading(true);
        try {
            // FIX: Construct payload with nested schedule object
            const payload = {
                ...broadcastForm,
                schedule: {
                    sendNow: !broadcastForm.scheduleTime,
                    scheduledTime: broadcastForm.scheduleTime
                }
            };
            const response = await PostCall("email-digest/broadcast", payload, user.token);

            if (response.status === 200 || response.status === 201) {
                addToast({
                    title: "Broadcast Sent!",
                    description: `Message delivered to ${response.data?.stats?.totalRecipients || 0} recipients`,
                    color: "success"
                });
                setIsBroadcastModalOpen(false);
                setBroadcastForm({
                    title: "",
                    message: "",
                    category: "general",
                    channels: ["push", "inApp"],
                    recipientType: "all",
                    selectedDepartments: [],
                    selectedUsers: [],
                    priority: "normal",
                    scheduleTime: null,
                    expiresAt: null
                });
                fetchBroadcastHistory();
            } else {
                throw new Error(response.message);
            }
        } catch (error) {
            addToast({ title: "Failed to send broadcast", description: error.message, color: "danger" });
        } finally {
            setLoading(false);
        }
    };

    const handleSaveTrigger = async () => {
        if (!triggerForm.name || !triggerForm.titleTemplate) {
            addToast({ title: "Name and title template are required", color: "danger" });
            return;
        }

        setLoading(true);
        try {
            let response;
            if (editingTrigger) {
                response = await PutCall(`email-digest/broadcast/triggers/${editingTrigger._id}`, triggerForm, user.token);
            } else {
                response = await PostCall("email-digest/broadcast/triggers", triggerForm, user.token);
            }

            if (response.status === 200 || response.status === 201) {
                addToast({
                    title: editingTrigger ? "Trigger Updated" : "Trigger Created",
                    color: "success"
                });
                setIsTriggerModalOpen(false);
                setEditingTrigger(null);
                fetchTriggers();
            } else {
                throw new Error(response.message);
            }
        } catch (error) {
            addToast({ title: "Failed to save trigger", description: error.message, color: "danger" });
        } finally {
            setLoading(false);
        }
    };

    const handleToggleTrigger = async (trigger) => {
        try {
            const response = await PutCall(`email-digest/broadcast/triggers/${trigger._id}`, {
                isActive: !trigger.isActive
            }, user.token);

            if (response.status === 200) {
                addToast({
                    title: trigger.isActive ? "Trigger Disabled" : "Trigger Enabled",
                    color: "success"
                });
                fetchTriggers();
            }
        } catch (error) {
            addToast({ title: "Failed to update trigger", color: "danger" });
        }
    };

    const handleSaveQuietHours = async () => {
        setLoading(true);
        try {
            const response = await PutCall("app-settings/quiet-hours", quietHours, user.token);
            if (response.status === 200) {
                addToast({ title: "Quiet Hours Updated", color: "success" });
                setIsQuietHoursModalOpen(false);
            }
        } catch (error) {
            addToast({ title: "Failed to save quiet hours", color: "danger" });
        } finally {
            setLoading(false);
        }
    };

    const getRecipientCount = () => {
        if (broadcastForm.recipientType === "all") return employees.length;
        if (broadcastForm.recipientType === "custom") return broadcastForm.selectedUsers.length;
        if (broadcastForm.recipientType === "department") {
            return employees.filter(e => broadcastForm.selectedDepartments.includes(e.department)).length;
        }
        return employees.filter(e => {
            if (broadcastForm.recipientType === "admins") return ["admin", "super", "super developer"].includes(e.userRole?.toLowerCase());
            if (broadcastForm.recipientType === "managers") return e.userRole?.toLowerCase() === "manager";
            return e.userRole?.toLowerCase() === "employee";
        }).length;
    };

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Bell className="w-6 h-6 text-primary" />
                        Notifications & Alerts
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Manage broadcast messages, notification triggers, and alert settings
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="flat"
                        startContent={<Settings className="w-4 h-4" />}
                        onPress={() => setIsQuietHoursModalOpen(true)}
                    >
                        Quiet Hours
                    </Button>
                    <Button
                        color="primary"
                        startContent={<Megaphone className="w-4 h-4" />}
                        onPress={() => setIsBroadcastModalOpen(true)}
                    >
                        New Broadcast
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatsCard
                    icon={<Bell className="w-5 h-5" />}
                    label="Active Triggers"
                    value={notificationTriggers.filter(t => t.isActive).length}
                    total={notificationTriggers.length}
                    color="blue"
                />
                <StatsCard
                    icon={<Megaphone className="w-5 h-5" />}
                    label="Broadcasts Today"
                    value={broadcastHistory.filter(b => moment(b.createdAt).isSame(moment(), 'day')).length}
                    color="green"
                />
                <StatsCard
                    icon={<Users className="w-5 h-5" />}
                    label="Total Users"
                    value={employees.length}
                    color="purple"
                />
                <StatsCard
                    icon={quietHours.enabled ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    label="Quiet Hours"
                    value={quietHours.enabled ? "Active" : "Off"}
                    subtext={quietHours.enabled ? `${quietHours.startHour}:00 - ${quietHours.endHour}:00` : "All notifications allowed"}
                    color={quietHours.enabled ? "amber" : "gray"}
                />
            </div>

            {/* Main Content Tabs */}
            <Tabs
                aria-label="Notifications Manager Tabs"
                color="primary"
                variant="underlined"
                selectedKey={activeTab}
                onSelectionChange={setActiveTab}
            >
                <Tab key="broadcast" title={
                    <div className="flex items-center gap-2">
                        <Megaphone className="w-4 h-4" />
                        <span>Broadcast</span>
                    </div>
                }>
                    <div className="mt-4 space-y-4">
                        {/* Quick Broadcast Templates */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <QuickBroadcastCard
                                title="System Maintenance"
                                description="Notify users about upcoming maintenance"
                                icon={<Settings className="w-5 h-5" />}
                                color="amber"
                                onUse={() => {
                                    setBroadcastForm(prev => ({
                                        ...prev,
                                        title: "System Maintenance Notice",
                                        message: "We will be performing scheduled maintenance on [DATE]. The system may be unavailable for approximately [DURATION].",
                                        category: "system",
                                        priority: "high"
                                    }));
                                    setIsBroadcastModalOpen(true);
                                }}
                            />
                            <QuickBroadcastCard
                                title="Urgent Alert"
                                description="Send critical notification to all users"
                                icon={<AlertTriangle className="w-5 h-5" />}
                                color="red"
                                onUse={() => {
                                    setBroadcastForm(prev => ({
                                        ...prev,
                                        title: "Urgent Notice",
                                        message: "",
                                        category: "urgent",
                                        priority: "critical",
                                        channels: ["push", "email", "inApp"]
                                    }));
                                    setIsBroadcastModalOpen(true);
                                }}
                            />
                            <QuickBroadcastCard
                                title="General Announcement"
                                description="Share news or updates with the team"
                                icon={<Info className="w-5 h-5" />}
                                color="blue"
                                onUse={() => {
                                    setBroadcastForm(prev => ({
                                        ...prev,
                                        title: "",
                                        message: "",
                                        category: "general",
                                        priority: "normal"
                                    }));
                                    setIsBroadcastModalOpen(true);
                                }}
                            />
                        </div>

                        {/* Broadcast History */}
                        <Card>
                            <CardHeader className="flex justify-between items-center">
                                <h3 className="font-semibold">Recent Broadcasts</h3>
                                <Button size="sm" variant="flat" startContent={<RefreshCw className="w-4 h-4" />} onPress={fetchBroadcastHistory}>
                                    Refresh
                                </Button>
                            </CardHeader>
                            <CardBody>
                                <Table aria-label="Broadcast history">
                                    <TableHeader>
                                        <TableColumn>MESSAGE</TableColumn>
                                        <TableColumn>CATEGORY</TableColumn>
                                        <TableColumn>CHANNELS</TableColumn>
                                        <TableColumn>RECIPIENTS</TableColumn>
                                        <TableColumn>SENT AT</TableColumn>
                                        <TableColumn>STATUS</TableColumn>
                                    </TableHeader>
                                    <TableBody emptyContent="No broadcasts sent yet">
                                        {broadcastHistory.map((broadcast) => (
                                            <TableRow key={broadcast._id}>
                                                <TableCell>
                                                    <div>
                                                        <p className="font-medium">{broadcast.title}</p>
                                                        <p className="text-xs text-gray-500 truncate max-w-[200px]">{broadcast.message}</p>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Chip size="sm" color={NOTIFICATION_CATEGORIES.find(c => c.key === broadcast.type)?.color || "default"}>
                                                        {broadcast.type}
                                                    </Chip>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex gap-1">
                                                        {broadcast.channels?.push && <Tooltip content="Push"><Smartphone className="w-4 h-4 text-gray-500" /></Tooltip>}
                                                        {broadcast.channels?.email && <Tooltip content="Email"><Mail className="w-4 h-4 text-gray-500" /></Tooltip>}
                                                        {broadcast.channels?.inApp && <Tooltip content="In-App"><Bell className="w-4 h-4 text-gray-500" /></Tooltip>}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Chip size="sm" variant="flat">
                                                        {broadcast.stats?.totalRecipients || broadcast.recipientIds?.length || 0}
                                                    </Chip>
                                                    {/* Show failure count if any */}
                                                    {broadcast.deliveryLogs?.some(l => l.status === 'failed') && (
                                                        <Tooltip content={
                                                            <div className="px-1 py-2">
                                                                <div className="text-small font-bold">Failed Deliveries</div>
                                                                <div className="text-tiny max-h-[100px] overflow-y-auto">
                                                                    {broadcast.deliveryLogs.filter(l => l.status === 'failed').map((log, i) => (
                                                                        <div key={i} className="text-red-500">
                                                                            User ID: {log.userId} - {log.error}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        }>
                                                            <Chip size="sm" color="danger" variant="flat" className="ml-2 cursor-pointer">
                                                                {broadcast.deliveryLogs.filter(l => l.status === 'failed').length} Failed
                                                            </Chip>
                                                        </Tooltip>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    {moment(broadcast.createdAt).format("MMM DD, h:mm A")}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip
                                                        size="sm"
                                                        color={broadcast.status === 'sent' ? 'success' : broadcast.status === 'scheduled' ? 'warning' : 'default'}
                                                    >
                                                        {broadcast.status || 'sent'}
                                                    </Chip>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardBody>
                        </Card>
                    </div>
                </Tab>

                <Tab key="triggers" title={
                    <div className="flex items-center gap-2">
                        <Zap className="w-4 h-4" />
                        <span>Triggers</span>
                        <Chip size="sm" variant="flat">{notificationTriggers.length}</Chip>
                    </div>
                }>
                    <div className="mt-4 space-y-4">
                        <div className="flex justify-between items-center">
                            <p className="text-sm text-gray-500">
                                Configure automatic notifications triggered by system events
                            </p>
                            <Button
                                color="primary"
                                size="sm"
                                startContent={<Plus className="w-4 h-4" />}
                                onPress={() => {
                                    setEditingTrigger(null);
                                    setTriggerForm({
                                        name: "",
                                        description: "",
                                        eventType: "task_assigned",
                                        triggerType: "event",
                                        category: "task",
                                        channels: ["push", "inApp"],
                                        titleTemplate: "",
                                        messageTemplate: "",
                                        isActive: true,
                                        conditions: {}
                                    });
                                    setIsTriggerModalOpen(true);
                                }}
                            >
                                New Trigger
                            </Button>
                        </div>

                        <div className="grid gap-4">
                            {notificationTriggers.map((trigger) => (
                                <TriggerCard
                                    key={trigger._id}
                                    trigger={trigger}
                                    onEdit={() => {
                                        setEditingTrigger(trigger);
                                        setTriggerForm({
                                            name: trigger.name,
                                            description: trigger.description || "",
                                            eventType: trigger.eventType,
                                            triggerType: trigger.triggerType || "event",
                                            category: trigger.category || "task",
                                            channels: trigger.channels || ["push", "inApp"],
                                            titleTemplate: trigger.titleTemplate || "",
                                            messageTemplate: trigger.messageTemplate || "",
                                            isActive: trigger.isActive,
                                            conditions: trigger.conditions || {}
                                        });
                                        setIsTriggerModalOpen(true);
                                    }}
                                    onToggle={() => handleToggleTrigger(trigger)}
                                />
                            ))}
                        </div>
                    </div>
                </Tab>

                <Tab key="settings" title={
                    <div className="flex items-center gap-2">
                        <Settings className="w-4 h-4" />
                        <span>Settings</span>
                    </div>
                }>
                    <div className="mt-4 grid gap-4 max-w-2xl">
                        {/* Quiet Hours Card */}
                        <Card>
                            <CardBody className="p-6">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-start gap-4">
                                        <div className={`p-3 rounded-xl ${quietHours.enabled ? 'bg-amber-500/10' : 'bg-gray-500/10'}`}>
                                            {quietHours.enabled ? <VolumeX className="w-6 h-6 text-amber-600" /> : <Volume2 className="w-6 h-6 text-gray-500" />}
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-lg">Quiet Hours</h3>
                                            <p className="text-sm text-gray-500 mt-1">
                                                Prevent non-urgent notifications during specified hours
                                            </p>
                                            {quietHours.enabled && (
                                                <div className="mt-3 flex items-center gap-2">
                                                    <Chip size="sm" variant="flat">
                                                        {quietHours.startHour}:00 - {quietHours.endHour}:00
                                                    </Chip>
                                                    <span className="text-xs text-gray-500">
                                                        Bypasses: {quietHours.bypassCategories?.join(", ") || "None"}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <Button variant="flat" onPress={() => setIsQuietHoursModalOpen(true)}>
                                        Configure
                                    </Button>
                                </div>
                            </CardBody>
                        </Card>

                        {/* Notification Channels */}
                        <Card>
                            <CardBody className="p-6">
                                <h3 className="font-semibold text-lg mb-4">Default Channels</h3>
                                <div className="space-y-3">
                                    {CHANNELS.map((channel) => (
                                        <div key={channel.key} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <channel.icon className="w-5 h-5 text-gray-500" />
                                                <span className="font-medium">{channel.label}</span>
                                            </div>
                                            <Switch defaultSelected color="success" />
                                        </div>
                                    ))}
                                </div>
                            </CardBody>
                        </Card>
                    </div>
                </Tab>
            </Tabs>

            {/* Broadcast Modal */}
            <Modal
                isOpen={isBroadcastModalOpen}
                onClose={() => setIsBroadcastModalOpen(false)}
                size="2xl"
            >
                <ModalContent>
                    <ModalHeader>
                        <div className="flex items-center gap-2">
                            <Megaphone className="w-5 h-5 text-primary" />
                            New Broadcast Message
                        </div>
                    </ModalHeader>
                    <ModalBody>
                        <div className="space-y-4">
                            <Input
                                label="Title"
                                placeholder="Enter notification title..."
                                value={broadcastForm.title}
                                onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                                isRequired
                            />
                            <Textarea
                                label="Message"
                                placeholder="Enter your message..."
                                value={broadcastForm.message}
                                onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                                minRows={3}
                                isRequired
                            />

                            <div className="grid grid-cols-2 gap-4">
                                <Select
                                    label="Category"
                                    selectedKeys={[broadcastForm.category]}
                                    onChange={(e) => setBroadcastForm({ ...broadcastForm, category: e.target.value })}
                                >
                                    {NOTIFICATION_CATEGORIES.map((cat) => (
                                        <SelectItem key={cat.key} value={cat.key} textValue={cat.label}>
                                            {cat.label}
                                        </SelectItem>
                                    ))}
                                </Select>
                                <Select
                                    label="Priority"
                                    selectedKeys={[broadcastForm.priority]}
                                    onChange={(e) => setBroadcastForm({ ...broadcastForm, priority: e.target.value })}
                                >
                                    <SelectItem key="low" value="low" textValue="Low">Low</SelectItem>
                                    <SelectItem key="normal" value="normal" textValue="Normal">Normal</SelectItem>
                                    <SelectItem key="high" value="high" textValue="High">High</SelectItem>
                                    <SelectItem key="critical" value="critical" textValue="Critical">Critical</SelectItem>
                                </Select>
                            </div>

                            <div>
                                <p className="text-sm font-medium mb-2">Delivery Channels</p>
                                <CheckboxGroup
                                    orientation="horizontal"
                                    value={broadcastForm.channels}
                                    onChange={(vals) => setBroadcastForm({ ...broadcastForm, channels: vals })}
                                >
                                    {CHANNELS.map((channel) => (
                                        <Checkbox key={channel.key} value={channel.key}>
                                            <div className="flex items-center gap-1">
                                                <channel.icon className="w-4 h-4" />
                                                {channel.label}
                                            </div>
                                        </Checkbox>
                                    ))}
                                </CheckboxGroup>
                            </div>

                            <Divider />

                            <Select
                                label="Recipients"
                                selectedKeys={[broadcastForm.recipientType]}
                                onChange={(e) => setBroadcastForm({ ...broadcastForm, recipientType: e.target.value })}
                            >
                                <SelectItem key="all" value="all" textValue="All Users">All Users ({employees.length})</SelectItem>
                                <SelectItem key="admins" value="admins" textValue="Admins Only">Admins Only</SelectItem>
                                <SelectItem key="managers" value="managers" textValue="Managers Only">Managers Only</SelectItem>
                                <SelectItem key="employees" value="employees" textValue="Employees Only">Employees Only</SelectItem>
                                <SelectItem key="department" value="department" textValue="By Department">By Department</SelectItem>
                                <SelectItem key="custom" value="custom" textValue="Custom Selection">Custom Selection</SelectItem>
                            </Select>

                            {broadcastForm.recipientType === 'department' && (
                                <Select
                                    label="Select Departments"
                                    selectionMode="multiple"
                                    selectedKeys={new Set(broadcastForm.selectedDepartments)}
                                    onSelectionChange={(keys) => setBroadcastForm({ ...broadcastForm, selectedDepartments: Array.from(keys) })}
                                >
                                    {departments.map((dept) => (
                                        <SelectItem key={dept} value={dept} textValue={dept}>{dept}</SelectItem>
                                    ))}
                                </Select>
                            )}

                            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex items-center gap-2">
                                <Users className="w-5 h-5 text-blue-500" />
                                <span className="text-sm">
                                    This message will be sent to <strong>{getRecipientCount()}</strong> recipients
                                </span>
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setIsBroadcastModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button color="primary" onPress={handleSendBroadcast} isLoading={loading}>
                            <Send className="w-4 h-4 mr-2" />
                            Send Broadcast
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Trigger Modal */}
            <Modal
                isOpen={isTriggerModalOpen}
                onClose={() => setIsTriggerModalOpen(false)}
                size="2xl"
            >
                <ModalContent>
                    <ModalHeader>
                        {editingTrigger ? "Edit Trigger" : "Create New Trigger"}
                    </ModalHeader>
                    <ModalBody>
                        <div className="space-y-4">
                            <Input
                                label="Trigger Name"
                                placeholder="e.g., Task Assignment Notification"
                                value={triggerForm.name}
                                onChange={(e) => setTriggerForm({ ...triggerForm, name: e.target.value })}
                                isRequired
                            />

                            <Select
                                label="Event Type"
                                selectedKeys={[triggerForm.eventType]}
                                onChange={(e) => setTriggerForm({ ...triggerForm, eventType: e.target.value })}
                            >
                                {EVENT_TYPES.map((event) => (
                                    <SelectItem key={event.key} value={event.key} description={event.description} textValue={event.label}>
                                        {event.label}
                                    </SelectItem>
                                ))}
                            </Select>

                            <div className="grid grid-cols-2 gap-4">
                                <Select
                                    label="Category"
                                    selectedKeys={[triggerForm.category]}
                                    onChange={(e) => setTriggerForm({ ...triggerForm, category: e.target.value })}
                                >
                                    {NOTIFICATION_CATEGORIES.map((cat) => (
                                        <SelectItem key={cat.key} value={cat.key} textValue={cat.label}>{cat.label}</SelectItem>
                                    ))}
                                </Select>
                                <div>
                                    <p className="text-sm font-medium mb-2">Channels</p>
                                    <CheckboxGroup
                                        orientation="horizontal"
                                        value={triggerForm.channels}
                                        onChange={(vals) => setTriggerForm({ ...triggerForm, channels: vals })}
                                    >
                                        {CHANNELS.map((channel) => (
                                            <Checkbox key={channel.key} value={channel.key}>
                                                {channel.label}
                                            </Checkbox>
                                        ))}
                                    </CheckboxGroup>
                                </div>
                            </div>

                            <Input
                                label="Title Template"
                                placeholder="Use {taskName}, {userName}, {projectName} as variables"
                                value={triggerForm.titleTemplate}
                                onChange={(e) => setTriggerForm({ ...triggerForm, titleTemplate: e.target.value })}
                            />

                            <Textarea
                                label="Message Template"
                                placeholder="Use variables like {taskName}, {userName}, {dueDate}"
                                value={triggerForm.messageTemplate}
                                onChange={(e) => setTriggerForm({ ...triggerForm, messageTemplate: e.target.value })}
                                minRows={2}
                            />

                            <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                <div>
                                    <p className="font-medium">Active</p>
                                    <p className="text-sm text-gray-500">Enable this trigger</p>
                                </div>
                                <Switch
                                    isSelected={triggerForm.isActive}
                                    onValueChange={(val) => setTriggerForm({ ...triggerForm, isActive: val })}
                                    color="success"
                                />
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setIsTriggerModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button color="primary" onPress={handleSaveTrigger} isLoading={loading}>
                            {editingTrigger ? "Update" : "Create"} Trigger
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Quiet Hours Modal */}
            <Modal
                isOpen={isQuietHoursModalOpen}
                onClose={() => setIsQuietHoursModalOpen(false)}
            >
                <ModalContent>
                    <ModalHeader>Configure Quiet Hours</ModalHeader>
                    <ModalBody>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                <div>
                                    <p className="font-medium">Enable Quiet Hours</p>
                                    <p className="text-sm text-gray-500">Pause non-urgent notifications</p>
                                </div>
                                <Switch
                                    isSelected={quietHours.enabled}
                                    onValueChange={(val) => setQuietHours({ ...quietHours, enabled: val })}
                                    color="warning"
                                />
                            </div>

                            {quietHours.enabled && (
                                <>
                                    <div className="grid grid-cols-2 gap-4">
                                        <Select
                                            label="Start Time"
                                            selectedKeys={[String(quietHours.startHour)]}
                                            onChange={(e) => setQuietHours({ ...quietHours, startHour: parseInt(e.target.value) })}
                                        >
                                            {Array.from({ length: 24 }, (_, i) => (
                                                <SelectItem key={String(i)} value={String(i)} textValue={`${i}:00`}>{i}:00</SelectItem>
                                            ))}
                                        </Select>
                                        <Select
                                            label="End Time"
                                            selectedKeys={[String(quietHours.endHour)]}
                                            onChange={(e) => setQuietHours({ ...quietHours, endHour: parseInt(e.target.value) })}
                                        >
                                            {Array.from({ length: 24 }, (_, i) => (
                                                <SelectItem key={String(i)} value={String(i)} textValue={`${i}:00`}>{i}:00</SelectItem>
                                            ))}
                                        </Select>
                                    </div>

                                    <div>
                                        <p className="text-sm font-medium mb-2">Bypass Categories</p>
                                        <p className="text-xs text-gray-500 mb-2">These categories will always be delivered</p>
                                        <CheckboxGroup
                                            value={quietHours.bypassCategories}
                                            onChange={(vals) => setQuietHours({ ...quietHours, bypassCategories: vals })}
                                        >
                                            {NOTIFICATION_CATEGORIES.map((cat) => (
                                                <Checkbox key={cat.key} value={cat.key}>
                                                    {cat.label}
                                                </Checkbox>
                                            ))}
                                        </CheckboxGroup>
                                    </div>
                                </>
                            )}
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setIsQuietHoursModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button color="primary" onPress={handleSaveQuietHours} isLoading={loading}>
                            Save Settings
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}

// Stats Card Component
function StatsCard({ icon, label, value, total, subtext, color }) {
    const colors = {
        blue: "bg-blue-500/10 text-blue-600",
        green: "bg-green-500/10 text-green-600",
        purple: "bg-purple-500/10 text-purple-600",
        red: "bg-red-500/10 text-red-600",
        amber: "bg-amber-500/10 text-amber-600",
        gray: "bg-gray-500/10 text-gray-600"
    };

    return (
        <Card className="glassmorphism-card">
            <CardBody className="flex flex-row items-center gap-4 p-4">
                <div className={`p-3 rounded-xl ${colors[color]}`}>
                    {icon}
                </div>
                <div>
                    <p className="text-sm text-gray-500">{label}</p>
                    <p className="text-2xl font-bold">
                        {value}
                        {total !== undefined && <span className="text-sm text-gray-400 font-normal">/{total}</span>}
                    </p>
                    {subtext && <p className="text-xs text-gray-400">{subtext}</p>}
                </div>
            </CardBody>
        </Card>
    );
}

// Quick Broadcast Card
function QuickBroadcastCard({ title, description, icon, color, onUse }) {
    const colors = {
        amber: "bg-amber-500/10 text-amber-600 hover:bg-amber-500/20",
        red: "bg-red-500/10 text-red-600 hover:bg-red-500/20",
        blue: "bg-blue-500/10 text-blue-600 hover:bg-blue-500/20"
    };

    return (
        <Card
            className={`cursor-pointer transition-all hover:shadow-md ${colors[color]}`}
            isPressable
            onPress={onUse}
        >
            <CardBody className="p-4">
                <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-white/50 dark:bg-black/20">
                        {icon}
                    </div>
                    <div>
                        <h4 className="font-semibold">{title}</h4>
                        <p className="text-xs opacity-80">{description}</p>
                    </div>
                </div>
            </CardBody>
        </Card>
    );
}

// Trigger Card
function TriggerCard({ trigger, onEdit, onToggle }) {
    const eventConfig = EVENT_TYPES.find(e => e.key === trigger.eventType);

    return (
        <Card className="glassmorphism-card">
            <CardBody className="p-4">
                <div className="flex items-start justify-between">
                    <div className="flex items-start gap-4">
                        <div className={`p-3 rounded-xl ${trigger.isActive ? 'bg-green-500/10' : 'bg-gray-500/10'}`}>
                            <Zap className={`w-5 h-5 ${trigger.isActive ? 'text-green-600' : 'text-gray-500'}`} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-semibold">{trigger.name}</h3>
                                <Chip
                                    size="sm"
                                    color={trigger.isActive ? 'success' : 'default'}
                                    variant="flat"
                                >
                                    {trigger.isActive ? 'Active' : 'Inactive'}
                                </Chip>
                            </div>
                            <p className="text-sm text-gray-500 mt-1">
                                Trigger: <strong>{eventConfig?.label || trigger.eventType}</strong>
                            </p>
                            <div className="flex items-center gap-2 mt-2">
                                {trigger.channels?.map((channel) => {
                                    const ChannelIcon = CHANNELS.find(c => c.key === channel)?.icon || Bell;
                                    return (
                                        <Tooltip key={channel} content={channel}>
                                            <div className="p-1 bg-gray-100 dark:bg-gray-700 rounded">
                                                <ChannelIcon className="w-4 h-4 text-gray-500" />
                                            </div>
                                        </Tooltip>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Switch
                            isSelected={trigger.isActive}
                            onValueChange={onToggle}
                            size="sm"
                            color="success"
                        />
                        <Button isIconOnly variant="light" size="sm" onPress={onEdit}>
                            <Edit className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            </CardBody>
        </Card>
    );
}

export default isAuth(NotificationsManagerPage, ["admin", "super", "super developer"]);

