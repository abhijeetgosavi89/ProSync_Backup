import React, { memo, useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import ThemeSelector from "@/app/components/ThemeSelector";
import useClearSession from "@/components/hooksandhoc/useClearSession";
import { PostCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import {
  Menu,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  X,
  Settings,
  Trash2,
  Calendar,
  Clock,
  ArrowUpRight,
  AlertCircle,
  FileText,
  User,
  ExternalLink,
  Target,
  Award,
  MessageSquare,
  Zap,
  AlertTriangle,
  Loader2,
  Search,
  ClipboardCheck,
  LogOut,
  ChevronDown
} from "lucide-react";

// Shadcn UI Components
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Enhanced Navbar Button Component
const NavButton = ({
  children,
  onClick,
  className = "",
  variant = "default",
  isActive = false,
}) => {
  const isNotification = variant === "notification";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onClick}
      className={cn(
        "relative transition-all duration-200 h-10 w-10 rounded-xl",
        isNotification && "bg-gradient-to-r from-blue-50 to-purple-50 hover:from-blue-100 hover:to-purple-100 dark:from-blue-900/20 dark:to-purple-900/20",
        isActive && "bg-blue-100 dark:bg-blue-900/30",
        className
      )}
    >
      {children}
    </Button>
  );
};

function NavBar({ setHandelSideBar, navbarData, refreshNavbarData }) {
  const user = useSelector((state) => state.user.user);
  const router = useRouter();
  const clearSession = useClearSession();

  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [showNotification, setShowNotification] = useState(false);
  const [notifCategory, setNotifCategory] = useState("all");
  const [snoozeTarget, setSnoozeTarget] = useState(null);
  const [markingAsRead, setMarkingAsRead] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Extract data from navbarData prop
  const {
    notifications = [],
    unreadCount = 0,
    loading = false,
    updateNotification,
    removeNotification,
    markAllAsRead,
    clearAllNotifications,
  } = navbarData || {};

  // Debug logging
  useEffect(() => {
    // console.log("🔍 NavBar received data:", { ... });
  }, [notifications, unreadCount, loading]);

  // Refresh data when notification drawer opens
  useEffect(() => {
    if (showNotification && refreshNavbarData) {
      refreshNavbarData();
    }
  }, [showNotification, refreshNavbarData]);

  // Logout Handler
  const handleLogout = async () => {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      if (user?._id && user?.token) {
        try {
          await PostCall("push/token/remove-token", { userId: user._id }, user.token);
        } catch (error) {
          console.log("Error removing FCM token:", error);
        }
      }
      await clearSession();
      router.replace("/");
      // Force reload to ensure clean state
      setTimeout(() => { window.location.href = "/"; }, 100);
    } catch (error) {
      console.log("Logout error:", error);
      toast.error("Error logging out");
      window.location.href = "/";
    }
  };

  // Mark all notifications as read
  const markAllAsReadHandler = async () => {
    if (unreadCount === 0) return;

    setMarkingAsRead(true);
    try {
      const res = await PostCall(
        `notification/mark-all-read/${user._id}`,
        {},
        user.token,
      );
      if (res.status === 200) {
        markAllAsRead();
        toast.success("All notifications marked as read");
      }
    } catch (error) {
      console.error("Error marking all read:", error);
      toast.error("Failed to mark notifications as read");
    } finally {
      setMarkingAsRead(false);
    }
  };

  // Delete all notifications
  const deleteAllNotifications = async () => {
    if (notifications.length === 0) return;

    setDeletingAll(true);
    try {
      const res = await PostCall(
        `notification/delete-all/${user._id}`,
        {},
        user.token,
      );
      if (res.status === 200) {
        clearAllNotifications();
        setIsClearModalOpen(false);
        toast.success("All notifications deleted");
      }
    } catch (error) {
      console.error("Error deleting all:", error);
      toast.error("Failed to delete notifications");
    } finally {
      setDeletingAll(false);
    }
  };

  // Mark single notification as read
  const markSingleAsRead = async (notificationId) => {
    try {
      const res = await PostCall(
        `notification/mark-read/${notificationId}`,
        {},
        user.token,
      );
      if (res.status === 200) {
        updateNotification(notificationId, { isViewed: true, read: true });
      }
    } catch (error) {
      console.error("Error marking read:", error);
    }
  };

  // Delete single notification
  const deleteNotification = async (notificationId, e) => {
    e?.stopPropagation();
    try {
      const res = await PostCall(
        `notification/delete/${notificationId}`,
        {},
        user.token,
      );
      if (res.status === 200) {
        removeNotification(notificationId);
      }
    } catch (error) {
      console.error("Error deleting:", error);
    }
  };

  const toggleSidebar = () => {
    setHandelSideBar((prev) => ({
      css: prev.value ? "grid-cols-[auto]" : "grid-cols-[15rem_auto]",
      value: !prev.value,
    }));
  };

  // Notification Types Configuration
  /**
   * Notification categories.
   *
   * Fifteen notification types in one flat list is unreadable — the thing you
   * need is buried among status changes. Grouping is by what the reader has to
   * DO about it, not by which service emitted it.
   */
  const NOTIFICATION_CATEGORIES = [
    { id: "all", label: "All", types: null },
    {
      id: "action",
      label: "Needs action",
      types: ["error_assigned", "task_assigned", "acknowledgment_reminder", "task_due_soon", "task_overdue"],
    },
    {
      id: "activity",
      label: "Activity",
      types: ["task_updated", "task_status_changed", "worklog_updated", "stage_changed", "task_completed", "task_acknowledged", "comment_added"],
    },
    {
      id: "alerts",
      label: "Alerts",
      types: ["hours_overbudget", "bottleneck_warning", "warning", "error"],
    },
    { id: "system", label: "System", types: ["system", "info", "success", "leave"] },
  ];

  const isUnreadNotification = (n) => !(n.isViewed || n.read);

  const matchesCategory = (n, cat) => !cat.types || cat.types.includes(n.type);

  const countUnreadIn = (cat) =>
    notifications.filter((n) => isUnreadNotification(n) && matchesCategory(n, cat)).length;

  const activeCategory =
    NOTIFICATION_CATEGORIES.find((c) => c.id === notifCategory) || NOTIFICATION_CATEGORIES[0];

  const visibleNotifications = notifications.filter((n) => matchesCategory(n, activeCategory));

  /**
   * Snooze rather than delete.
   *
   * Deleting a reminder you are not ready to act on loses it permanently; the
   * only other option was leaving it unread forever, which is why the badge
   * reads 99+. The server hides it until the time passes, then it returns.
   */
  const SNOOZE_OPTIONS = [
    { label: "1 hour", minutes: 60 },
    { label: "4 hours", minutes: 240 },
    { label: "Tomorrow", minutes: 60 * 24 },
    { label: "Next week", minutes: 60 * 24 * 7 },
  ];

  const snoozeNotification = async (notificationId, minutes, event) => {
    event?.stopPropagation();
    setSnoozeTarget(null);
    try {
      await PostCall(`notification/snooze/${notificationId}`, { minutes }, user?.token);
      toast.success(`Snoozed for ${minutes >= 1440 ? `${Math.round(minutes / 1440)}d` : `${minutes / 60}h`}`);
      refreshNavbarData?.();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not snooze this notification.");
    }
  };

  const notificationTypes = {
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
    qc_cleared: {
      icon: CheckCheck,
      gradient: "from-green-500 to-emerald-600",
      bgUnread: "bg-green-50 dark:bg-green-950/20",
      borderColor: "border-green-500",
      iconBg: "bg-green-100 dark:bg-green-900/30",
      iconColor: "text-green-600 dark:text-green-400",
      label: "QC Cleared",
      priority: "medium",
    },
    qc_review_started: {
      icon: ClipboardCheck,
      gradient: "from-indigo-500 to-blue-600",
      bgUnread: "bg-indigo-50 dark:bg-indigo-950/20",
      borderColor: "border-indigo-500",
      iconBg: "bg-indigo-100 dark:bg-indigo-900/30",
      iconColor: "text-indigo-600 dark:text-indigo-400",
      label: "QC Started",
      priority: "medium",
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
  };

  const getPriorityColor = (priority) => {
    switch (priority?.toLowerCase()) {
      case "urgent": case "critical": return "destructive";
      case "high": return "destructive"; // or warning/orange
      case "medium": return "default"; // or blue
      case "low": return "secondary"; // or green
      default: return "secondary";
    }
  };

  const formatTimeAgo = (dateString) => {
    const now = new Date();
    const date = new Date(dateString);
    const diffInSeconds = Math.floor((now - date) / 1000);

    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const initials = `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}`;

  // Determine the correct path segment based on user role
  // Only two app areas exist (/super-admin and /employee). Roles such as "Admin",
  // "Manager" or "Guest" used to produce /admin/profile, /manager/profile… → 404.
  const rolePath = React.useMemo(() => {
    const role = String(user?.userRole || "").toLowerCase();
    return ["super", "admin", "super developer"].includes(role) ? "super-admin" : "employee";
  }, [user?.userRole]);

  return (
    <>
      <nav className="sticky top-0 z-40 w-full bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border-b border-gray-200/50 dark:border-slate-700/30">
        <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-4 flex-shrink-0">
            <NavButton onClick={toggleSidebar}>
              <Menu size={20} className="text-muted-foreground" />
            </NavButton>
          </div>

          {/* Center Slot for Page-Specific Injectable Headers (e.g., Task Schedule Stats Strip) */}
          <div id="navbar-center-slot" className="flex-1 min-w-0 mx-2 flex items-center justify-start overflow-hidden" />

          <div className="flex items-center space-x-3 flex-shrink-0">

            {/* Notification Bell */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="relative">
                    <NavButton
                      variant="notification"
                      isActive={showNotification}
                      onClick={() => setShowNotification(true)}
                    >
                      {unreadCount > 0 ? (
                        <BellRing size={20} className="text-blue-600 dark:text-blue-400 animate-[bounce_1s_infinite]" />
                      ) : (
                        <Bell size={20} className="text-gray-500 dark:text-gray-400" />
                      )}
                    </NavButton>
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-md animate-in zoom-in">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </div>
                </TooltipTrigger>
                <TooltipContent>Notifications</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {/* Theme Selector */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <ThemeSelector />
                  </div>
                </TooltipTrigger>
                <TooltipContent>Theme & Colors</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {/* Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex items-center space-x-3 bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-xl px-2 py-1.5 shadow-sm border border-gray-200 dark:border-gray-700 hover:opacity-80 transition-opacity"
                  disabled={isLoggingOut}
                >
                  <div className="flex flex-col items-end hidden sm:flex">
                    <span className="text-sm font-bold text-gray-800 dark:text-gray-200 leading-none mb-1">
                      {user?.firstName} {user?.lastName}
                    </span>
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 capitalize h-5 font-normal">
                      {user?.userRole || "User"}
                    </Badge>
                  </div>
                  <Avatar className="h-9 w-9 border-2 border-white dark:border-gray-700 bg-gradient-to-br from-blue-500 to-purple-600">
                    <AvatarImage src={user?.avatarUrl} alt={user?.firstName} />
                    <AvatarFallback className="text-white bg-transparent font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <ChevronDown className="h-4 w-4 text-gray-400 ml-1" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[200px] z-50">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="font-semibold">{user?.firstName} {user?.lastName}</span>
                    <span className="text-xs text-gray-500 font-normal truncate">{user?.email}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push(`/${rolePath}/profile`)}>
                  <User className="mr-2 h-4 w-4" />
                  <span>Profile</span>
                </DropdownMenuItem>
                {rolePath === "super-admin" && (
                  <DropdownMenuItem onClick={() => router.push(`/${rolePath}/settings/roles`)}>
                    <Settings className="mr-2 h-4 w-4" />
                    <span>Settings</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/20 cursor-pointer">
                  {isLoggingOut ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="mr-2 h-4 w-4" />
                  )}
                  <span>{isLoggingOut ? "Logging out..." : "Logout"}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

          </div>
        </div>
      </nav>

      {/* Notification Drawer (Sheet) */}
      <Sheet open={showNotification} onOpenChange={setShowNotification}>
        <SheetContent className="w-full sm:max-w-md p-0 flex flex-col h-full bg-background/95 backdrop-blur-3xl">
          <SheetHeader className="px-6 py-4 border-b border-border space-y-2">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-xl font-bold flex items-center gap-2">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Bell className="h-5 w-5 text-primary" />
                </div>
                Notifications
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="ml-2 rounded-full px-2">
                    {unreadCount} new
                  </Badge>
                )}
              </SheetTitle>
              <div className="flex items-center gap-2">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" onClick={refreshNavbarData} disabled={loading} className="h-8 w-8">
                        <Loader2 className={cn("h-4 w-4", loading && "animate-spin")} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Refresh</TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {notifications.length > 0 && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" onClick={() => setIsClearModalOpen(true)} className="h-8 w-8 hover:text-destructive hover:bg-destructive/10">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Clear all</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
            </div>

            {/* Category tabs with per-category unread counts, so a reader can
                go straight to what needs action instead of scrolling. */}
            <div className="flex flex-wrap gap-1.5">
              {NOTIFICATION_CATEGORIES.map((cat) => {
                const count = countUnreadIn(cat);
                const active = notifCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNotifCategory(cat.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                      active ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted"
                    )}
                  >
                    {cat.label}
                    {count > 0 && (
                      <span className={cn(
                        "rounded-full px-1.5 text-[10px] font-semibold",
                        active ? "bg-primary-foreground/20" : "bg-red-500 text-white"
                      )}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">
                {visibleNotifications.length} of {notifications.length} shown
              </span>
              {unreadCount > 0 && (
                <Button variant="link" size="sm" onClick={markAllAsReadHandler} disabled={markingAsRead} className="h-auto p-0 text-xs">
                  {markingAsRead ? "Marking..." : "Mark all as read"}
                </Button>
              )}
            </div>
          </SheetHeader>

          <ScrollArea className="flex-1">
            <div className="flex flex-col p-4 gap-3">
              {loading && notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                  <Loader2 className="h-10 w-10 animate-spin mb-4 opacity-50" />
                  <p>Loading notifications...</p>
                </div>
              ) : visibleNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground">
                  <div className="bg-muted/50 p-6 rounded-full mb-4">
                    <Bell className="h-12 w-12 opacity-20" />
                  </div>
                  <h3 className="font-semibold text-lg mb-1">All caught up!</h3>
                  <p className="text-sm max-w-[200px]">No new notifications at the moment.</p>
                </div>
              ) : (
                visibleNotifications.map((notification, index) => {
                  const typeInfo = notificationTypes[notification.type] || notificationTypes.system;
                  const Icon = typeInfo.icon;
                  const isUnread = !(notification.isViewed || notification.read);

                  const handleClick = () => {
                    if (isUnread) markSingleAsRead(notification._id);
                    const isSuperOrAdmin = ["Super", "admin", "Super Developer"].includes(user?.userRole);
                    const taskId = notification.taskId || notification.metadata?.taskId;
                    let actionUrl = notification.metadata?.actionUrl || notification.actionUrl;

                    if (taskId) {
                      actionUrl = isSuperOrAdmin
                        ? `/super-admin/task/${taskId}`
                        : `/employee/task/${taskId}`;
                    }

                    if (actionUrl) window.location.href = actionUrl;
                  };

                  return (
                    <Card
                      key={notification._id || index}
                      className={cn(
                        "transition-all duration-200 border-l-4 cursor-pointer hover:shadow-md",
                        isUnread ? "bg-card shadow-sm" : "bg-muted/30 opacity-75 border-transparent",
                        isUnread ? typeInfo.borderColor : "border-transparent"
                      )}
                      onClick={handleClick}
                    >
                      <div className="p-4 flex gap-3 items-start">
                        <div className={cn("p-2 rounded-lg shrink-0", typeInfo.iconBg)}>
                          <Icon size={16} className={typeInfo.iconColor} />
                        </div>
                        <div className="flex-1 space-y-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className={cn("text-sm font-semibold truncate", isUnread ? "text-foreground" : "text-muted-foreground")}>
                              {notification.title || typeInfo.label}
                            </h4>
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                              {formatTimeAgo(notification.createdAt)}
                            </span>
                          </div>

                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {notification.message || notification.description}
                          </p>

                          <div className="flex flex-wrap gap-2 mt-2 pt-1">
                            <Badge variant="outline" className={cn("text-[10px] font-medium border-0 h-5 px-1.5", typeInfo.iconBg, typeInfo.iconColor)}>
                              {typeInfo.label}
                            </Badge>
                            {notification.metadata?.projectNumber && (
                              <Badge variant="outline" className="text-[10px] h-5 font-normal">
                                {notification.metadata.projectNumber}
                              </Badge>
                            )}
                            {isUnread && (
                              <Badge className="text-[10px] h-5 bg-blue-500 hover:bg-blue-600 px-1.5">New</Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-center gap-1.5">
                          {isUnread && (
                            <div className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
                          )}

                          {/* Snooze — hides it until later rather than losing it. */}
                          <Popover
                            open={snoozeTarget === notification._id}
                            onOpenChange={(open) => setSnoozeTarget(open ? notification._id : null)}
                          >
                            <PopoverTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground -mr-2"
                                onClick={(e) => e.stopPropagation()}
                                title="Snooze"
                              >
                                <Clock className="h-3 w-3" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-40 p-1"
                              align="end"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <p className="px-2 py-1 text-[11px] text-muted-foreground">Remind me in…</p>
                              {SNOOZE_OPTIONS.map((opt) => (
                                <button
                                  key={opt.minutes}
                                  type="button"
                                  onClick={(e) => snoozeNotification(notification._id, opt.minutes, e)}
                                  className="w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>

                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive -mr-2"
                            onClick={(e) => deleteNotification(notification._id, e)}
                            title="Delete"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>

      {/* Clear All Confirmation Dialog */}
      <Dialog open={isClearModalOpen} onOpenChange={setIsClearModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear all notifications?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. This will permanently delete {notifications.length} notifications.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsClearModalOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={deleteAllNotifications} disabled={deletingAll}>
              {deletingAll && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Clear All
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default memo(NavBar);
