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
} from "lucide-react";
import moment from "moment";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import { useWebSocket } from "@/app/WebSocketContext/WebSocketContext";

// Shadcn UI Components
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
    SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * 🔔 NotificationCenter - Premium In-app Notification System
 */
export default function NotificationCenter({ onNotificationClick }) {
    const user = useSelector((state) => state.user.user);
    const wsContext = useWebSocket();
    const ws = wsContext?.ws;

    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState(true);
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
    }), []);

    // Fetch notifications on mount
    useEffect(() => {
        if (user?.token) {
            fetchNotifications();
        }
    }, [user?.token]);

    // WebSocket listener
    useEffect(() => {
        if (ws) {
            const handleMessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === "notification") {
                        handleNewNotification(data.payload);
                    }
                } catch (error) {
                    console.error("Error parsing notification:", error);
                }
            };

            ws.addEventListener("message", handleMessage);
            return () => ws.removeEventListener("message", handleMessage);
        }
    }, [ws]);

    const fetchNotifications = async () => {
        setLoading(true);
        try {
            const res = await PostCall(`notification/${user._id}`, {}, user.token);
            if (res.status === 200 && (res.data?.data || res.data?.notifications)) {
                const data = res.data.data || res.data;
                setNotifications(data.notifications || []);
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

    const handleNewNotification = useCallback((notification) => {
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);

        if (soundEnabled && audioRef.current) {
            audioRef.current.play().catch(() => { });
        }

        const typeInfo = notificationTypes[notification.type] || notificationTypes.system;

        // ✅ In-app toast notification
        toast(typeInfo.label, {
            description: notification.title || notification.message,
            action: {
                label: "View",
                onClick: () => handleNotificationClick(notification),
            },
        });

        // ✅ Browser Push Notification (shows even when tab is not focused)
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            try {
                const browserNotif = new Notification(notification.title || "PROSync Notification", {
                    body: notification.message || notification.body || typeInfo.label,
                    icon: "/icon-192.png",
                    badge: "/badge-72.png",
                    tag: notification._id || `notif-${Date.now()}`, // Prevent duplicate popups
                    requireInteraction: false, // Auto-dismiss after a few seconds
                    silent: soundEnabled ? false : true, // Respect sound setting
                });

                browserNotif.onclick = () => {
                    window.focus();
                    handleNotificationClick(notification);
                    browserNotif.close();
                };

                // Auto-close after 8 seconds if not clicked
                setTimeout(() => browserNotif.close(), 8000);
            } catch (error) {
                console.warn("Browser notification failed:", error);
            }
        }
    }, [soundEnabled, notificationTypes]);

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

        const actionUrl = notification.metadata?.actionUrl ||
            (notification.taskId ? `/super-admin/taskScheduleV2?taskId=${notification.taskId}` : null);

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
        if (activeTab === "unread") {
            return notifications.filter(n => !n.read);
        }
        if (activeTab === "high") {
            return notifications.filter(n => {
                const typeInfo = notificationTypes[n.type] || notificationTypes.system;
                return typeInfo.priority === "high" || typeInfo.priority === "critical";
            });
        }
        return notifications;
    }, [notifications, activeTab, notificationTypes]);

    const renderNotificationItem = (notification) => {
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

                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {notification.message?.split('\n')[0]}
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

                    <div className="p-4 border-t bg-background">
                        <div className="flex justify-between items-center gap-4">
                            <Button
                                variant="outline"
                                size="sm"
                                className="w-full text-xs"
                                onClick={markAllAsRead}
                                disabled={unreadCount === 0}
                            >
                                <CheckCheck className="mr-2 h-3.5 w-3.5" />
                                Mark all read
                            </Button>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
