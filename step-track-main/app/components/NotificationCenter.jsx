"use client";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSelector } from "react-redux";
import {
    Bell,
    BellOff,
    CheckCheck,
    AlertTriangle,
    AlertCircle,
    Clock,
    User,
    Trash2,
    ExternalLink,
    FileText,
    MessageSquare,
    Zap,
    Target,
    Award,
    RefreshCw,
    Inbox,
    X,
    BellRing,
    Send,
    Timer,
    Mail,
} from "lucide-react";
import moment from "moment";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { toast } from "sonner";

// Shadcn UI Components
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
    SheetTrigger,
} from "@/components/ui/sheet";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Shared with WebSocketContext, which owns notification sound playback.
 * Kept as a plain localStorage key so the two don't need a context between them.
 */
export const NOTIFICATION_SOUND_KEY = "prosync-notification-sound";

/**
 * 🔔 NotificationCenter - Premium In-app Notification System
 */
export default function NotificationCenter({ onNotificationClick }) {
    const user = useSelector((state) => state.user.user);
    // Live delivery arrives as a `prosync:notification` window event from
    // WebSocketContext; this component no longer reads the raw socket itself.

    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    // Persisted so the WebSocket provider — which actually plays the sound now —
    // can honour it. Without this the mute button would be a no-op control.
    const [soundEnabled, setSoundEnabledState] = useState(true);

    useEffect(() => {
        setSoundEnabledState(localStorage.getItem(NOTIFICATION_SOUND_KEY) !== "off");
    }, []);

    const setSoundEnabled = useCallback((enabled) => {
        setSoundEnabledState(enabled);
        localStorage.setItem(NOTIFICATION_SOUND_KEY, enabled ? "on" : "off");
    }, []);
    const [activeTab, setActiveTab] = useState("all");
    const audioRef = useRef(null);

    // 🎨 Advanced notification type configurations
    const notificationTypes = useMemo(() => ({
        error_assigned: {
            icon: AlertTriangle,
            gradient: "from-red-500 to-orange-500",
            bgUnread: "bg-red-50 dark:bg-red-950/20",
            borderColor: "border-red-500",
            iconBg: "bg-red-100 dark:bg-red-900/30",
            iconColor: "text-red-600 dark:text-red-400",
            label: "QC Error",
            priority: "high",
        },
        task_assigned: {
            icon: Target,
            gradient: "from-blue-500 to-cyan-500",
            bgUnread: "bg-blue-50 dark:bg-blue-950/20",
            borderColor: "border-blue-500",
            iconBg: "bg-blue-100 dark:bg-blue-900/30",
            iconColor: "text-blue-600 dark:text-blue-400",
            label: "Task Assigned",
            priority: "medium",
        },
        task_updated: {
            icon: FileText,
            gradient: "from-blue-500 to-indigo-500",
            bgUnread: "bg-blue-50 dark:bg-blue-950/20",
            borderColor: "border-blue-500",
            iconBg: "bg-blue-100 dark:bg-blue-900/30",
            iconColor: "text-blue-600 dark:text-blue-400",
            label: "Task Updated",
            priority: "medium",
        },
        task_due_soon: {
            icon: Clock,
            gradient: "from-amber-500 to-yellow-500",
            bgUnread: "bg-amber-50 dark:bg-amber-950/20",
            borderColor: "border-amber-500",
            iconBg: "bg-amber-100 dark:bg-amber-900/30",
            iconColor: "text-amber-600 dark:text-amber-400",
            label: "Due Soon",
            priority: "high",
        },
        task_overdue: {
            icon: AlertCircle,
            gradient: "from-rose-500 to-pink-500",
            bgUnread: "bg-rose-50 dark:bg-rose-950/20",
            borderColor: "border-rose-500",
            iconBg: "bg-rose-100 dark:bg-rose-900/30",
            iconColor: "text-rose-600 dark:text-rose-400",
            label: "Overdue",
            priority: "critical",
        },
        task_completed: {
            icon: Award,
            gradient: "from-emerald-500 to-green-500",
            bgUnread: "bg-emerald-50 dark:bg-emerald-950/20",
            borderColor: "border-emerald-500",
            iconBg: "bg-emerald-100 dark:bg-emerald-900/30",
            iconColor: "text-emerald-600 dark:text-emerald-400",
            label: "Completed",
            priority: "low",
        },
        comment_added: {
            icon: MessageSquare,
            gradient: "from-violet-500 to-purple-500",
            bgUnread: "bg-violet-50 dark:bg-violet-950/20",
            borderColor: "border-violet-500",
            iconBg: "bg-violet-100 dark:bg-violet-900/30",
            iconColor: "text-violet-600 dark:text-violet-400",
            label: "Comment",
            priority: "low",
        },
        system: {
            icon: Zap,
            gradient: "from-gray-500 to-slate-500",
            bgUnread: "bg-gray-50 dark:bg-gray-950/20",
            borderColor: "border-gray-500",
            iconBg: "bg-gray-100 dark:bg-gray-800",
            iconColor: "text-gray-600 dark:text-gray-400",
            label: "System",
            priority: "low",
        },
        acknowledgment_reminder: {
            icon: BellRing,
            gradient: "from-amber-500 to-orange-500",
            bgUnread: "bg-amber-50 dark:bg-amber-950/20",
            borderColor: "border-amber-500",
            iconBg: "bg-amber-100 dark:bg-amber-900/30",
            iconColor: "text-amber-600 dark:text-amber-400",
            label: "Task Reminder",
            priority: "high",
        },
        reminder: {
            icon: BellRing,
            gradient: "from-amber-500 to-orange-500",
            bgUnread: "bg-amber-50 dark:bg-amber-950/20",
            borderColor: "border-amber-500",
            iconBg: "bg-amber-100 dark:bg-amber-900/30",
            iconColor: "text-amber-600 dark:text-amber-400",
            label: "Reminder Alert",
            priority: "high",
        },
    }), []);

    // 🧪 Test Reminder States
    const [testModalOpen, setTestModalOpen] = useState(false);
    const [testDelay, setTestDelay] = useState(0);
    const [testEmail, setTestEmail] = useState("");
    const [testMessage, setTestMessage] = useState("🔔 ProSync Reminder Alert: In-app real-time notification and email channels are operational!");
    const [testingReminder, setTestingReminder] = useState(false);

    useEffect(() => {
        if (user?.email && !testEmail) {
            setTestEmail(user.email);
        }
    }, [user?.email, testEmail]);

    const handleTriggerTestReminder = async () => {
        setTestingReminder(true);
        try {
            const res = await PostCall("notification/test-reminder", {
                delaySeconds: Number(testDelay) || 0,
                email: testEmail?.trim() || user?.email,
                title: testDelay > 0 ? `⏰ Scheduled Reminder (${testDelay}s)` : "🔔 Immediate ProSync Reminder",
                message: testMessage || "Test reminder fired successfully."
            }, user.token);

            if (res.status === 200) {
                if (testDelay > 0) {
                    toast.success(`Reminder scheduled! Alert will fire in ${testDelay} seconds.`);
                } else {
                    toast.success("Reminder triggered! In-app notification & email dispatched.");
                }
                setTestModalOpen(false);
            } else {
                toast.error(res.data?.message || "Failed to trigger test reminder");
            }
        } catch (err) {
            console.error("Test reminder error:", err);
            toast.error("Failed to trigger test reminder");
        } finally {
            setTestingReminder(false);
        }
    };

    // Fetch notifications on mount
    useEffect(() => {
        if (user?.token) {
            fetchNotifications();
        }
    }, [user?.token]);

    const fetchNotifications = async () => {
        setLoading(true);
        try {
            const res = await PostCall(`notification/${user._id}`, {}, user.token);
            if (res.status === 200 && (res.data?.data || res.data?.notifications)) {
                const data = res.data.data || res.data;
                // Filter here too: the render path must never receive a null entry.
                const list = Array.isArray(data.notifications) ? data.notifications : [];
                setNotifications(list.filter((n) => n && typeof n === "object"));
                setUnreadCount(data.unreadCount || 0);
            }
        } catch (error) {
            console.error("Error fetching notifications:", error);
            setNotifications([]);
            setUnreadCount(0);
        } finally {
            setLoading(false);
        }
    };

    /**
     * Add a live notification to the list.
     *
     * This component owns the LIST and the unread badge. It deliberately does
     * NOT toast or raise an OS notification: WebSocketContext already does both,
     * and it holds the cross-tab de-duplication (BroadcastChannel + id/content
     * TTL) plus the visible/hidden rule. Doing it here as well produced two
     * toasts and two OS popups for a single event, and bypassed that dedup
     * entirely. NotificationCenter is only mounted on dashboard screens, so it
     * cannot be the owner of alerting anyway.
     */
    const handleNewNotification = useCallback((notification) => {
        // Never let a malformed frame into state. The previous version pushed the
        // value first and dereferenced it after, so one bad message poisoned the
        // list and crashed every subsequent render.
        if (!notification || typeof notification !== "object") {
            console.warn("[NotificationCenter] Ignoring malformed notification:", notification);
            return;
        }

        setNotifications((prev) => {
            // Guard against the same notification arriving twice (reconnect replay).
            if (notification._id && prev.some((n) => n?._id === notification._id)) return prev;
            return [notification, ...prev];
        });

        if (!notification.read) {
            setUnreadCount((prev) => prev + 1);
        }
    }, []);

    // Live notifications arrive via WebSocketContext, not by parsing the raw
    // socket here.
    //
    // This component used to attach its own `message` listener and read
    // `data.payload` — but the server sends `{ type: 'notification', data: ... }`,
    // so the payload was always `undefined`. It was then pushed into state
    // BEFORE the code that dereferenced it threw, permanently poisoning the list
    // so every later render crashed on `notification.type`.
    //
    // Listening to the context's event instead means there is exactly one place
    // that parses socket frames and one place that de-duplicates across tabs.
    //
    // NOTE: this effect must stay BELOW handleNewNotification. Dependency arrays
    // are evaluated during render, so referencing the `const` before its
    // declaration throws a temporal-dead-zone ReferenceError.
    useEffect(() => {
        const onNotification = (event) => handleNewNotification(event.detail);
        window.addEventListener("prosync:notification", onNotification);
        return () => window.removeEventListener("prosync:notification", onNotification);
    }, [handleNewNotification]);

    const markAsRead = async (notificationId) => {
        try {
            const res = await PutCall(`notifications/${notificationId}/read`, {}, user.token);
            if (res.status === 200) {
                setNotifications((prev) =>
                    prev.map((n) => (n._id === notificationId ? { ...n, read: true } : n))
                );
                setUnreadCount((prev) => Math.max(0, prev - 1));
            }
        } catch (error) {
            console.error("Error marking notification as read:", error);
        }
    };

    const markAllAsRead = async () => {
        try {
            console.log('🔔 [NotificationCenter] markAllAsRead called for userId:', user._id);
            // ✅ FIXED: Use the singular route pattern which works reliably
            // The plural route (/notifications/mark-all-read) was failing silently
            const res = await PostCall(`notification/mark-all-read/${user._id}`, {}, user.token);
            console.log('🔔 [NotificationCenter] markAllAsRead response:', res.status);
            if (res.status === 200) {
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                setUnreadCount(0);
                toast.success("All notifications marked as read");
            } else {
                console.error('❌ [NotificationCenter] Unexpected response:', res);
                toast.error("Failed to mark notifications as read");
            }
        } catch (error) {
            console.error("Error marking all as read:", error);
            toast.error("Failed to mark notifications as read");
        }
    };

    const deleteNotification = async (notificationId, event) => {
        event.stopPropagation();
        try {
            await PostCall(`notifications/${notificationId}/delete`, {}, user.token);
            const wasUnread = notifications.find((n) => n._id === notificationId && !n.read);
            setNotifications((prev) => prev.filter((n) => n._id !== notificationId));
            if (wasUnread) {
                setUnreadCount((prev) => Math.max(0, prev - 1));
            }
        } catch (error) {
            console.error("Error deleting notification:", error);
        }
    };

    const handleNotificationClick = (notification) => {
        if (!notification.read) {
            markAsRead(notification._id);
        }

        const isSuperOrAdmin = ["Super", "admin", "Super Developer"].includes(user?.userRole);
        const taskId = notification.taskId || notification.metadata?.taskId;

        let actionUrl = notification.metadata?.actionUrl || notification.actionUrl;

        // Route to the respective role-based task details page
        if (taskId) {
            actionUrl = isSuperOrAdmin
                ? `/super-admin/task/${taskId}`
                : `/employee/task/${taskId}`;
        }

        if (actionUrl) {
            window.location.href = actionUrl;
        }

        if (onNotificationClick) {
            onNotificationClick(notification);
        }
        setIsOpen(false);
    };

    const formatTime = (date) => {
        const now = moment();
        const notifTime = moment(date);
        const diffMins = now.diff(notifTime, "minutes");
        if (diffMins < 1) return "Just now";
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
        return notifTime.format("MMM D");
    };

    const filteredNotifications = useMemo(() => {
        // Drop anything malformed up front. The list is fed by both the API and
        // live events, so a single bad entry must not be able to crash the whole
        // dashboard on render — which is exactly what used to happen.
        const valid = notifications.filter((n) => n && typeof n === "object");

        if (activeTab === "unread") {
            return valid.filter(n => !n.read);
        }
        if (activeTab === "high") {
            return valid.filter(n => {
                const typeInfo = notificationTypes[n.type] || notificationTypes.system;
                return typeInfo.priority === "high" || typeInfo.priority === "critical";
            });
        }
        return valid;
    }, [notifications, activeTab, notificationTypes]);

    const renderNotificationItem = (notification) => {
        if (!notification || typeof notification !== "object") return null;

        const typeInfo = notificationTypes[notification.type] || notificationTypes.system;
        const Icon = typeInfo.icon;
        const isUnread = !notification.read;

        const projectName = notification.metadata?.projectName || '';
        const projectNumber = notification.metadata?.projectNumber || '';

        return (
            <Card
                key={notification._id}
                onClick={() => handleNotificationClick(notification)}
                className={cn(
                    "relative flex gap-3 p-4 cursor-pointer transition-all duration-200 border-l-4 hover:shadow-md mb-3",
                    isUnread ? "bg-card shadow-sm" : "bg-muted/30 opacity-75 border-transparent",
                    isUnread ? typeInfo.borderColor : "border-transparent",
                    "hover:bg-accent/50"
                )}
            >
                <div className={cn("p-2 rounded-lg shrink-0 h-fit", typeInfo.iconBg)}>
                    <Icon size={18} className={typeInfo.iconColor} />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                        <h4 className={cn("text-sm font-semibold truncate", isUnread ? "text-foreground" : "text-muted-foreground")}>
                            {notification.title || typeInfo.label}
                        </h4>
                        <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                            {formatTime(notification.createdAt)}
                        </span>
                    </div>

                    {(projectName || projectNumber) && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <FileText size={10} />
                            <span>{projectNumber} {projectName && `- ${projectName}`}</span>
                        </div>
                    )}

                    <p className="text-xs text-muted-foreground line-clamp-4 leading-relaxed whitespace-pre-line">
                        {notification.message}
                    </p>
                </div>

                <div className="flex flex-col items-center gap-2">
                    {isUnread && (
                        <div className={`h-2 w-2 rounded-full bg-blue-500 animate-pulse`} />
                    )}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => deleteNotification(notification._id, e)}
                    >
                        <Trash2 size={12} />
                    </Button>
                </div>
            </Card>
        );
    };

    return (
        <>
            <audio ref={audioRef} preload="auto">
                <source src="/sounds/notification.mp3" type="audio/mpeg" />
            </audio>

            <Sheet open={isOpen} onOpenChange={setIsOpen}>
                <SheetTrigger asChild>
                    <Button variant="ghost" size="icon" className={cn("relative rounded-full h-10 w-10 transition-all duration-300 hover:bg-white/20", unreadCount > 0 ? "bg-white/30 shadow-[0_0_20px_rgba(255,255,255,0.4)] animate-pulse" : "text-white/70")}>
                        {unreadCount > 0 ? (
                            <>
                                <div className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
                                <div className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-background" />
                                <Bell className="h-5 w-5 text-slate-900 animate-[wiggle_1s_ease-in-out_infinite]" />
                            </>
                        ) : (
                            <Bell className="h-5 w-5 text-slate-800" />
                        )}
                    </Button>
                </SheetTrigger>
                <SheetContent className="w-full sm:max-w-md flex flex-col p-0">
                    <SheetHeader className="px-6 py-4 border-b">
                        <SheetDescription className="sr-only">
                            Notification center for your tasks and updates.
                        </SheetDescription>
                        <div className="flex items-center justify-between">
                            <SheetTitle className="text-xl font-bold flex items-center gap-2">
                                Notifications
                                {unreadCount > 0 && (
                                    <Badge variant="destructive" className="rounded-full px-2 text-xs">
                                        {unreadCount} new
                                    </Badge>
                                )}
                            </SheetTitle>
                            <div className="flex items-center gap-1">
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8"
                                                onClick={fetchNotifications}
                                                disabled={loading}
                                            >
                                                <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>Refresh</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>

                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8"
                                                onClick={() => setSoundEnabled(!soundEnabled)}
                                            >
                                                {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>{soundEnabled ? "Mute" : "Unmute"}</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                        </div>
                    </SheetHeader>

                    <Tabs defaultValue="all" value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
                        <div className="px-6 py-2 border-b bg-muted/10">
                            <TabsList className="grid w-full grid-cols-3">
                                <TabsTrigger value="all">All</TabsTrigger>
                                <TabsTrigger value="unread" className="relative">
                                    Unread
                                    {unreadCount > 0 && (
                                        <span className="ml-2 bg-primary/10 text-primary text-[10px] px-1.5 py-0.5 rounded-full">
                                            {unreadCount}
                                        </span>
                                    )}
                                </TabsTrigger>
                                <TabsTrigger value="high">Urgent</TabsTrigger>
                            </TabsList>
                        </div>

                        <ScrollArea className="flex-1 bg-muted/5">
                            <div className="p-4 min-h-[400px]">
                                {loading && notifications.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                                        <RefreshCw className="h-8 w-8 animate-spin mb-4 opacity-50" />
                                        <p>Loading notifications...</p>
                                    </div>
                                ) : filteredNotifications.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground">
                                        <div className="bg-muted p-4 rounded-full mb-4">
                                            <Inbox className="h-10 w-10 opacity-30" />
                                        </div>
                                        <h3 className="font-semibold text-lg mb-1">No notifications</h3>
                                        <p className="text-sm">You're all caught up!</p>
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        {filteredNotifications.map(notification => renderNotificationItem(notification))}
                                    </div>
                                )}
                            </div>
                        </ScrollArea>
                    </Tabs>

                    <div className="p-3.5 border-t bg-background">
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                className="flex-1 text-xs"
                                onClick={markAllAsRead}
                                disabled={unreadCount === 0}
                            >
                                <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
                                Mark all read
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="text-xs bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400 border border-amber-500/30 font-medium"
                                onClick={() => setTestModalOpen(true)}
                            >
                                <BellRing className="mr-1.5 h-3.5 w-3.5 text-amber-500" />
                                Test Alert
                            </Button>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>

            {/* 🧪 Test In-App & Email Reminder Dialog */}
            <Dialog open={testModalOpen} onOpenChange={setTestModalOpen}>
                <DialogContent className="sm:max-w-[460px] p-6">
                    <DialogHeader className="space-y-1">
                        <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                <BellRing className="h-5 w-5" />
                            </div>
                            Test In-App & Email Reminder
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                            Simulate real-time task alerts. This tests the complete dual-channel pipeline: in-app notification badge, live audio chime, Sonner toast, and SMTP HTML email delivery.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2 text-xs">
                        {/* Alert Timing */}
                        <div className="space-y-2">
                            <label className="font-semibold text-foreground flex items-center gap-1.5">
                                <Timer className="h-3.5 w-3.5 text-blue-500" />
                                Schedule / Delay
                            </label>
                            <div className="grid grid-cols-4 gap-1.5">
                                {[
                                    { label: "Instant", value: 0 },
                                    { label: "10 Sec", value: 10 },
                                    { label: "30 Sec", value: 30 },
                                    { label: "1 Min", value: 60 },
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setTestDelay(opt.value)}
                                        className={cn(
                                            "py-2 px-2.5 rounded-md border font-medium text-center transition-all",
                                            testDelay === opt.value
                                                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                                : "bg-muted/40 hover:bg-muted text-muted-foreground border-border"
                                        )}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                            {testDelay > 0 && (
                                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                    ⏳ Alert will fire in background exactly {testDelay} seconds after triggering.
                                </p>
                            )}
                        </div>

                        {/* Destination Email */}
                        <div className="space-y-1.5">
                            <label className="font-semibold text-foreground flex items-center gap-1.5">
                                <Mail className="h-3.5 w-3.5 text-emerald-500" />
                                Recipient Email (SMTP Test)
                            </label>
                            <Input
                                type="email"
                                value={testEmail}
                                onChange={(e) => setTestEmail(e.target.value)}
                                placeholder="your-email@company.com"
                                className="h-9 text-xs"
                            />
                            <p className="text-[10px] text-muted-foreground">
                                Branded reminder email will be delivered to this address via ProSync SMTP mailer.
                            </p>
                        </div>

                        {/* Custom Message */}
                        <div className="space-y-1.5">
                            <label className="font-semibold text-foreground flex items-center gap-1.5">
                                <FileText className="h-3.5 w-3.5 text-indigo-500" />
                                Alert Content
                            </label>
                            <Input
                                value={testMessage}
                                onChange={(e) => setTestMessage(e.target.value)}
                                placeholder="Enter reminder message..."
                                className="h-9 text-xs"
                            />
                        </div>
                    </div>

                    <DialogFooter className="flex items-center justify-end gap-2 pt-2 border-t">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setTestModalOpen(false)}
                            disabled={testingReminder}
                            className="text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            onClick={handleTriggerTestReminder}
                            disabled={testingReminder}
                            className="text-xs gap-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm"
                        >
                            {testingReminder ? (
                                <>
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                    Sending...
                                </>
                            ) : (
                                <>
                                    <Send className="h-3.5 w-3.5" />
                                    {testDelay > 0 ? `Schedule in ${testDelay}s` : "Trigger Alert Now"}
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
