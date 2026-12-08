"use client";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { usePhotoOf } from "@/app/hooks/usePeoplePhotos";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import {
  LayoutGrid,
  List as ListIcon,
  Mail,
  Briefcase,
  Calendar as CalendarIcon,
  Shield,
  Edit as EditIcon,
  Trash2 as DeleteIcon,
  Users,
  BarChart3,
  Clock,
  Download,
  Upload,
  Plus,
  ArrowUpDown,
  Search,
  Filter,
  UserCheck,
  UserX,
  Sparkles,
  Copy,
  Check,
} from "lucide-react";
import moment from "moment";
import * as XLSX from "xlsx";
import { Button } from "@heroui/button";
import { Chip, Pagination, Select, SelectItem, Spinner, Input, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem, Card, CardBody, Tooltip } from "@heroui/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

import { DeleteCall, GetCall, PostCall } from "@/app/assets/apicall";
import AddEmployeeModal from "./AddEmployeModal";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import RemoveEmployeeChooser from "@/app/hr/components/RemoveEmployeeChooser";
import { isHrViewer } from "@/app/hr/components/HrGuard";
import CustomTable from "@/app/components/CustomTable";
import { getPermissions, hasPermission } from "@/app/utilities/permissions";
import { addToast } from "@heroui/toast";
import { useTheme } from "@/app/components/ThemeProvider";

import EmployeeAnalyticsTab from "./EmployeeAnalyticsTab";
import EmployeeLogSheetTab from "./EmployeeLogSheetTab";

export default function Employee() {
  const photoOf = usePhotoOf();
  const user = useSelector((state) => state.user.user);
  const router = useRouter();
  const { theme, currentColors } = useTheme();
  const isDark = theme === "dark";
  const isEmployeeRole = user?.userRole?.toLowerCase() === "employee";

  // Theme-derived colors
  const primaryColor = currentColors?.primary
    ? `hsl(${currentColors.primary})`
    : "#3B82F6";
  const secondaryColor = currentColors?.secondary
    ? `hsl(${currentColors.secondary})`
    : "#06B6D4";

  // View Mode: "card" | "list"
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("employee_directory_view_mode") || "card";
    }
    return "card";
  });

  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      localStorage.setItem("employee_directory_view_mode", mode);
    }
  };

  // State
  const [limit, setLimit] = useState(50);
  const [totalUsers, setTotalUsers] = useState(0);
  const [photoPreview, setPhotoPreview] = useState(null); // { url, name, color }
  const [employee, setEmployee] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchDebounce, setSearchDebounce] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [copiedEmail, setCopiedEmail] = useState(null);

  const handleCopyEmail = (e, email) => {
    e.stopPropagation();
    if (!email) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      addToast({ title: "Email Copied", description: email, color: "success" });
      setTimeout(() => setCopiedEmail(null), 2000);
    }
  };

  // Sorting State
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  // Real-Time Status State
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [presenceStats, setPresenceStats] = useState({ online: 0, away: 0, offline: 0, total: 0, todayLogins: 0 });
  const socketRef = useRef(null);

  // Modals
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [removeChooser, setRemoveChooser] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [forPurpose, setForPurpose] = useState("add");

  const fileInputRef = useRef(null);

  // Permissions
  const isSuperAdmin = user?.userRole === "Super" || user?.userRole === "admin" || user?.userRole === "Admin" || user?.userRole === "Super Developer";
  const userPermissions = getPermissions(user, 'employees');
  const canViewAnalytics = hasPermission(user, 'analytics', 'view');
  const canViewLogSheet = !isEmployeeRole; // Hide for employees, show for everyone else


  // Same origin rules as WebSocketContext: Next /api cannot upgrade WS; use backend WSS (8443).
  useEffect(() => {
    if (!user?._id) return;

    let wsUrl = process.env.NEXT_PUBLIC_SOCKET_BASE_URL;
    if (!wsUrl || wsUrl === "/api" || wsUrl.startsWith("/")) {
      const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
      const protocol = isHttps ? "wss:" : "ws:";
      const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
      const wsPort = isHttps ? 8443 : 8080;
      wsUrl = `${protocol}//${host}:${wsPort}`;
    }

    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ userId: user._id, action: "identify" }));
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === "online_users" && Array.isArray(message.data)) {
          setOnlineUsers(new Set(message.data));
        }
      } catch {
        /* ignore malformed frames */
      }
    };

    ws.onerror = () => {
      /* avoid console noise; presence cards still work via REST stats */
    };

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [user?._id]);


  // Fetch Employees
  const getEmployee = useCallback(async () => {
    try {
      setLoading(true);
      const payload = {
        page: currentPage,
        limit: limit,
        search: searchDebounce,
        filter: filterStatus !== 'all' ? filterStatus : undefined,
        sortBy,
        sortOrder
      };

      const response = await PostCall("/user/get-all-user-v2", payload, user?.token);
      if (response?.status === 200) {
        setEmployee(response.data?.users || []);
        setTotalPages(response.data?.pagination?.totalPages || 1);
        setTotalUsers(response.data?.pagination?.totalUsers || 0);
      } else {
        setEmployee([]);
      }
    } catch (error) {
      console.error("Error fetching employees:", error);
      setEmployee([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, limit, searchDebounce, filterStatus, sortBy, sortOrder]);

  useEffect(() => {
    if (user) {
      getEmployee();
      fetchPresenceStats();
    }
  }, [getEmployee, user]);

  // ✅ NEW: Fetch real presence stats from backend
  const fetchPresenceStats = async () => {
    try {
      const res = await GetCall("presence/stats", {}, user?.token);
      if (res?.status === 200 && res.data?.stats) {
        setPresenceStats(res.data.stats);
      }
    } catch (error) {
      console.error("Error fetching presence stats:", error);
    }
  };

  // Handlers
  const handleSearchChange = (value) => {
    setSearchDebounce(value);
    setCurrentPage(1);
  };

  const handleFilterChange = (keys) => {
    setFilterStatus(Array.from(keys)[0]);
    setCurrentPage(1);
  };

  const handleSortChange = (keys) => {
    const selected = Array.from(keys)[0];
    switch (selected) {
      case 'newest': setSortBy('createdAt'); setSortOrder('desc'); break;
      case 'oldest': setSortBy('createdAt'); setSortOrder('asc'); break;
      case 'a-z': setSortBy('firstName'); setSortOrder('asc'); break;
      case 'z-a': setSortBy('firstName'); setSortOrder('desc'); break;
      case 'designation': setSortBy('designation'); setSortOrder('asc'); break;
      default: setSortBy('createdAt'); setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handleAdd = () => {
    setForPurpose("add");
    setSelectedEmployee(null);
    setIsAddEmployeeModalOpen(true);
  };

  const handleEdit = (emp) => {
    setForPurpose("edit");
    setSelectedEmployee(emp);
    setIsAddEmployeeModalOpen(true);
  };

  const handelDelete = async (id) => {
    setDeleteLoading(true);
    try {
      const response = await DeleteCall("/user", { id }, user?.token);
      if (response?.status === 200) {
        addToast({ title: "Success", description: "Employee deleted successfully", color: "success" });
        setDeleteModal(false);
        getEmployee();
      } else {
        addToast({ title: "Error", description: response?.message || "Failed to delete", color: "danger" });
      }
    } catch (error) {
      console.error("Delete error:", error);
      addToast({ title: "Error", description: "An error occurred", color: "danger" });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    addToast({ title: "Info", description: "Import functionality to be implemented", color: "primary" });
  };

  const handleExport = () => {
    const ws = XLSX.utils.json_to_sheet(employee.map(e => ({
      Name: `${e.firstName} ${e.lastName}`,
      Email: e.email,
      Department: e.department,
      Designation: e.designation,
      Status: e.isDeleted ? 'Deleted' : 'Active'
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Employees");
    XLSX.writeFile(wb, "Employees_List.xlsx");
  };

  const getFilterDisplayText = () => {
    switch (filterStatus) {
      case 'active': return 'Active';
      case 'deleted': return 'Deleted';
      default: return 'All Status';
    }
  };

  const getSortDisplayText = () => {
    if (sortBy === 'createdAt' && sortOrder === 'desc') return 'Newest First';
    if (sortBy === 'createdAt' && sortOrder === 'asc') return 'Oldest First';
    if (sortBy === 'firstName' && sortOrder === 'asc') return 'Name (A-Z)';
    if (sortBy === 'firstName' && sortOrder === 'desc') return 'Name (Z-A)';
    if (sortBy === 'designation') return 'By Role';
    return 'Sort By';
  };

  const getCurrentSortKey = () => {
    if (sortBy === 'createdAt' && sortOrder === 'desc') return 'newest';
    if (sortBy === 'createdAt' && sortOrder === 'asc') return 'oldest';
    if (sortBy === 'firstName' && sortOrder === 'asc') return 'a-z';
    if (sortBy === 'firstName' && sortOrder === 'desc') return 'z-a';
    if (sortBy === 'designation') return 'designation';
    return 'newest';
  };

  const handleLimitChange = (keys) => {
    const selected = Array.from(keys)[0];
    setLimit(parseInt(selected));
    setCurrentPage(1);
  };

  // ✅ FIXED: Stats calculation using REAL presence data from API
  const stats = {
    total: presenceStats.total || employee.length,
    online: presenceStats.online + presenceStats.away, // Combined online + away
    active: presenceStats.total - (employee.filter(e => e.isDeleted).length),
    inactive: employee.filter(e => e.isDeleted).length,
    todayLogins: presenceStats.todayLogins || 0,
    away: presenceStats.away || 0,
  };

  // Enhanced Compact Employee Card Component with Glass Effect
  const EmployeeCard = ({ user: emp }) => {
    const isOnline = onlineUsers.has(String(emp._id)) || emp.presenceStatus === "online";
    const presence = isOnline ? "online" : emp.presenceStatus || "offline";
    const initials = emp.initials || `${emp.firstName?.[0] || ""}${emp.lastName?.[0] || ""}`.toUpperCase();

    return (
      <div
        className="relative group rounded-xl p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg flex flex-col justify-between"
        style={{
          background: isDark
            ? "rgba(30, 30, 40, 0.65)"
            : "rgba(255, 255, 255, 0.8)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          border: isDark
            ? "1px solid rgba(255, 255, 255, 0.08)"
            : "1px solid rgba(0, 0, 0, 0.06)",
          boxShadow: isDark
            ? "0 4px 20px rgba(0, 0, 0, 0.25)"
            : "0 4px 20px rgba(0, 0, 0, 0.05)"
        }}
      >
        {/* Top gradient accent line */}
        <div
          className="absolute top-0 left-0 right-0 h-1 rounded-t-xl opacity-70"
          style={{
            background: `linear-gradient(90deg, ${emp.color || primaryColor}, ${secondaryColor})`
          }}
        />

        {/* Action buttons (only if edit/delete permission) */}
        {(userPermissions.canEdit || userPermissions.canDelete) && (
          <div className="absolute top-2.5 right-2.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-10">
            <div
              className="flex items-center rounded-lg p-0.5"
              style={{
                background: isDark ? "rgba(0, 0, 0, 0.75)" : "rgba(255, 255, 255, 0.95)",
                backdropFilter: "blur(8px)",
                border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.1)"
              }}
            >
              {userPermissions.canEdit && (
                <Button isIconOnly size="sm" variant="light" onPress={() => handleEdit(emp)} className={cn("h-7 w-7 min-w-7", isDark ? "text-gray-300 hover:text-white" : "text-gray-600 hover:text-black")}>
                  <EditIcon size={12} />
                </Button>
              )}
              {userPermissions.canDelete && (
                <Button isIconOnly size="sm" variant="light" color="danger" onPress={() => { setSelectedEmployee(emp); if (isHrViewer(user)) setRemoveChooser(true); else setDeleteModal(true); }} className="h-7 w-7 min-w-7">
                  <DeleteIcon size={12} />
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Card Header: Avatar + Name + Role */}
        <div>
          <div className="flex flex-col items-center text-center gap-2 mb-2.5 pt-1">
            {/* Avatar with live status dot */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => photoOf(emp) && setPhotoPreview({ url: photoOf(emp), name: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(), color: emp.color || primaryColor })}
                className={cn("relative overflow-hidden w-[72px] h-[72px] rounded-full flex items-center justify-center text-white font-bold text-2xl shadow-md ring-4 transition-transform", isDark ? "ring-white/10" : "ring-white", photoOf(emp) ? "cursor-zoom-in hover:scale-105" : "cursor-default")}
                style={{
                  background: `linear-gradient(135deg, ${emp.color || primaryColor}, ${emp.color ? `${emp.color}cc` : secondaryColor})`
                }}
                title={photoOf(emp) ? "View photo" : undefined}
                aria-label={photoOf(emp) ? `View photo of ${emp.firstName || ""} ${emp.lastName || ""}` : undefined}
              >
                {photoOf(emp) ? <img src={photoOf(emp)} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" /> : initials}
              </button>
              {/* Status dot */}
              <Tooltip
                content={
                  <div className="p-1 text-xs">
                    <p className="font-semibold">
                      {presence === 'online' ? '🟢 Online' : presence === 'away' ? '🟡 Away' : '⚫ Offline'}
                    </p>
                    {emp.lastSeenAt && (
                      <p className="text-gray-400">Last seen: {new Date(emp.lastSeenAt).toLocaleString()}</p>
                    )}
                  </div>
                }
                placement="top"
              >
                <div
                  className={cn(
                    "absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full border-2 cursor-pointer transition-all",
                    presence === 'online' ? 'bg-green-500 animate-pulse ring-2 ring-green-400/30' :
                    presence === 'away' ? 'bg-yellow-500' : 'bg-gray-400'
                  )}
                  style={{
                    borderColor: isDark ? "#1e1e28" : "#fff",
                  }}
                />
              </Tooltip>
            </div>

            {/* Name & Role */}
            <div className="min-w-0 w-full px-1">
              <h3 className={`font-semibold text-[15px] truncate ${isDark ? 'text-white' : 'text-gray-900'} group-hover:text-blue-500 transition-colors`} title={`${emp.firstName} ${emp.lastName}`}>
                {emp.firstName} {emp.lastName}
              </h3>
              <div className="flex items-center justify-center gap-1.5 mt-1 flex-wrap">
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate max-w-[160px]"
                  style={{
                    backgroundColor: isDark ? "rgba(139, 92, 246, 0.2)" : "rgba(139, 92, 246, 0.12)",
                    color: isDark ? "#c4b5fd" : "#7c3aed"
                  }}
                >
                  {emp.designation || "Employee"}
                </span>
                {emp.isDeleted && <Chip size="sm" color="danger" variant="dot" className="h-4 text-[9px] px-1">Inactive</Chip>}
              </div>
            </div>
          </div>

          {/* Compact Info Strip */}
          <div
            className="rounded-lg p-2 mb-2.5 flex flex-col gap-1.5 text-xs"
            style={{
              background: isDark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
              border: isDark ? "1px solid rgba(255, 255, 255, 0.05)" : "1px solid rgba(0, 0, 0, 0.04)"
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Briefcase className="w-3.5 h-3.5 shrink-0 opacity-60" style={{ color: primaryColor }} />
              <span className={`truncate text-[11px] ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
                {emp.department || "No Department"}
              </span>
            </div>
            <div
              className="flex items-center gap-2 min-w-0 group/email cursor-pointer hover:opacity-80"
              onClick={(e) => handleCopyEmail(e, emp.email)}
              title="Click to copy email"
            >
              <Mail className="w-3.5 h-3.5 shrink-0 opacity-60" style={{ color: primaryColor }} />
              <span className={`truncate text-[11px] flex-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                {emp.email}
              </span>
            </div>
          </div>
        </div>

        {/* Card Footer */}
        <div
          className={`flex items-center justify-between text-[10px] pt-2 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}
          style={{ borderTop: `1px solid ${isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'}` }}
        >
          <div className="flex items-center gap-1">
            <CalendarIcon className="w-3 h-3 opacity-60" />
            <span>Joined {moment(emp.dateOfJoining || emp.createdAt).format("MMM YYYY")}</span>
          </div>
          <div className="flex items-center gap-1 font-medium">
            <span className={cn(
              "w-1.5 h-1.5 rounded-full",
              presence === 'online' ? 'bg-green-500 animate-pulse' :
              presence === 'away' ? 'bg-yellow-500' : 'bg-gray-400'
            )} />
            <span className={cn(
              presence === 'online' ? 'text-green-500' :
              presence === 'away' ? 'text-yellow-500' : 'text-gray-400'
            )}>
              {presence === 'online' ? 'Online' : presence === 'away' ? 'Away' : 'Offline'}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // High-Density Details List View Component
  const EmployeeListView = ({ employees }) => {
    return (
      <div
        className="rounded-xl overflow-hidden shadow-sm"
        style={{
          background: isDark ? "rgba(30, 30, 40, 0.65)" : "rgba(255, 255, 255, 0.8)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          border: isDark ? "1px solid rgba(255, 255, 255, 0.08)" : "1px solid rgba(0, 0, 0, 0.06)"
        }}
      >
        {/* Table Header */}
        <div
          className={`grid grid-cols-12 gap-3 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-gray-400 bg-white/5 border-b border-white/10' : 'text-gray-500 bg-gray-50/80 border-b border-gray-200/80'}`}
        >
          <div className="col-span-4 sm:col-span-4 md:col-span-3">Member</div>
          <div className="hidden sm:block sm:col-span-3 md:col-span-2">Department</div>
          <div className="col-span-5 sm:col-span-3 md:col-span-3">Email</div>
          <div className="hidden md:block md:col-span-2">Joined Date</div>
          <div className="col-span-3 sm:col-span-2 md:col-span-1 text-center">Status</div>
          {(userPermissions.canEdit || userPermissions.canDelete) && (
            <div className="col-span-1 text-right">Actions</div>
          )}
        </div>

        {/* Rows */}
        <div className="divide-y divide-gray-100 dark:divide-white/5">
          {employees.map((emp) => {
            const isOnline = onlineUsers.has(String(emp._id)) || emp.presenceStatus === "online";
            const presence = isOnline ? "online" : emp.presenceStatus || "offline";
            const initials = emp.initials || `${emp.firstName?.[0] || ""}${emp.lastName?.[0] || ""}`.toUpperCase();

            return (
              <div
                key={emp._id}
                className={cn(
                  "grid grid-cols-12 gap-3 px-4 py-2.5 items-center text-xs transition-colors duration-150 group",
                  isDark ? "hover:bg-white/[0.04]" : "hover:bg-blue-50/40"
                )}
              >
                {/* Member: Avatar + Name + Designation */}
                <div className="col-span-4 sm:col-span-4 md:col-span-3 flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div
                      className={cn("relative overflow-hidden w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm", photoOf(emp) && "cursor-zoom-in")}
                      onClick={() => photoOf(emp) && setPhotoPreview({ url: photoOf(emp), name: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(), color: emp.color || primaryColor })}
                      style={{
                        background: `linear-gradient(135deg, ${emp.color || primaryColor}, ${emp.color ? `${emp.color}cc` : secondaryColor})`
                      }}
                    >
                      {photoOf(emp) ? <img src={photoOf(emp)} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" /> : initials}
                    </div>
                    <span
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white dark:border-gray-900",
                        presence === 'online' ? 'bg-green-500 animate-pulse' :
                        presence === 'away' ? 'bg-yellow-500' : 'bg-gray-400'
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold truncate text-[13px] ${isDark ? 'text-white' : 'text-gray-900'}`} title={`${emp.firstName} ${emp.lastName}`}>
                      {emp.firstName} {emp.lastName}
                    </p>
                    <span
                      className="inline-block px-1.5 py-0.2 rounded text-[10px] font-medium truncate max-w-[120px]"
                      style={{
                        backgroundColor: isDark ? "rgba(139, 92, 246, 0.18)" : "rgba(139, 92, 246, 0.1)",
                        color: isDark ? "#c4b5fd" : "#7c3aed"
                      }}
                    >
                      {emp.designation || "Employee"}
                    </span>
                  </div>
                </div>

                {/* Department */}
                <div className="hidden sm:block sm:col-span-3 md:col-span-2 truncate">
                  <span className={`inline-flex items-center gap-1.5 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    <Briefcase className="w-3 h-3 opacity-50 shrink-0" />
                    <span className="truncate">{emp.department || "—"}</span>
                  </span>
                </div>

                {/* Email */}
                <div className="col-span-5 sm:col-span-3 md:col-span-3 truncate">
                  <div
                    className="inline-flex items-center gap-1.5 cursor-pointer group/email hover:text-blue-500 max-w-full"
                    onClick={(e) => handleCopyEmail(e, emp.email)}
                    title="Click to copy email"
                  >
                    <Mail className="w-3 h-3 opacity-50 shrink-0" />
                    <span className={`truncate text-[11px] ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{emp.email}</span>
                  </div>
                </div>

                {/* Joined Date */}
                <div className="hidden md:block md:col-span-2 text-muted-foreground truncate">
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <CalendarIcon className="w-3 h-3 opacity-50 shrink-0" />
                    {moment(emp.dateOfJoining || emp.createdAt).format("MMM DD, YYYY")}
                  </span>
                </div>

                {/* Status */}
                <div className="col-span-3 sm:col-span-2 md:col-span-1 flex justify-center">
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1",
                    presence === 'online' ? 'bg-green-500/15 text-green-600 dark:text-green-400' :
                    presence === 'away' ? 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-400' :
                    'bg-gray-500/10 text-gray-500 dark:text-gray-400'
                  )}>
                    <span className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      presence === 'online' ? 'bg-green-500 animate-pulse' :
                      presence === 'away' ? 'bg-yellow-500' : 'bg-gray-400'
                    )} />
                    {presence === 'online' ? 'Online' : presence === 'away' ? 'Away' : 'Offline'}
                  </span>
                </div>

                {/* Actions */}
                {(userPermissions.canEdit || userPermissions.canDelete) && (
                  <div className="col-span-1 flex justify-end gap-1">
                    {userPermissions.canEdit && (
                      <Button isIconOnly size="sm" variant="light" onPress={() => handleEdit(emp)} className={cn("h-7 w-7 min-w-7", isDark ? "text-gray-400 hover:text-white" : "text-gray-600 hover:text-black")}>
                        <EditIcon size={12} />
                      </Button>
                    )}
                    {userPermissions.canDelete && (
                      <Button isIconOnly size="sm" variant="light" color="danger" onPress={() => { setSelectedEmployee(emp); if (isHrViewer(user)) setRemoveChooser(true); else setDeleteModal(true); }} className="h-7 w-7 min-w-7">
                        <DeleteIcon size={12} />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="flex flex-col p-4 gap-4 w-full rounded-2xl min-h-screen relative overflow-hidden">
        {/* Background gradient decoration */}
        <div
          className="absolute bottom-0 left-0 right-0 h-64 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${primaryColor}15 50%, ${secondaryColor}25 100%)`,
            borderRadius: "50% 50% 0 0",
            transform: "scaleX(1.5)"
          }}
        />

        {/* Header with Stats */}
        <div
          className="relative rounded-2xl p-6 overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
          }}
        >
          {/* Glass overlay effect */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-white/5 backdrop-blur-sm" />
          <div className="absolute inset-0 opacity-20">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-1/2 -translate-x-1/2 blur-xl" />
          </div>

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-white/20 backdrop-blur-md rounded-xl shadow-lg border border-white/30">
                <Users className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {isEmployeeRole ? "Colleagues Directory" : "Team Directory"}
                </h1>
                <p className="text-white/80 text-sm">
                  {isEmployeeRole ? "Connect and collaborate with your teammates" : "Manage your organization's workforce"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
              <div className="bg-white/15 backdrop-blur-md rounded-xl p-3 border border-white/30 shadow-lg hover:bg-white/20 transition-all">
                <p className="text-3xl font-bold text-white">{stats.total}</p>
                <p className="text-white/70 text-xs">Total Members</p>
              </div>
              <div className="bg-white/15 backdrop-blur-md rounded-xl p-3 border border-white/30 shadow-lg hover:bg-white/20 transition-all relative">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-400 animate-pulse shadow-lg shadow-green-400/50" />
                  <p className="text-3xl font-bold text-white">{stats.online}</p>
                </div>
                <p className="text-white/70 text-xs">Online Now</p>
                {stats.away > 0 && (
                  <p className="text-white/50 text-[10px] mt-1">({stats.away} away)</p>
                )}
              </div>
              <div className="bg-white/15 backdrop-blur-md rounded-xl p-3 border border-white/30 shadow-lg hover:bg-white/20 transition-all">
                <p className="text-3xl font-bold text-white">{stats.todayLogins}</p>
                <p className="text-white/70 text-xs">Today's Logins</p>
              </div>
              <div className="bg-white/15 backdrop-blur-md rounded-xl p-3 border border-white/30 shadow-lg hover:bg-white/20 transition-all">
                <p className="text-3xl font-bold text-white">{stats.active}</p>
                <p className="text-white/70 text-xs">Active</p>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <Tabs defaultValue="employees" className="w-full relative z-10">
          {(!isEmployeeRole || canViewAnalytics || canViewLogSheet) && (
            <TabsList
              className="mb-4 p-1 rounded-xl"
              style={{
                background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
                backdropFilter: "blur(20px)",
                border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)"
              }}
            >
              <TabsTrigger
                value="employees"
                className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-md transition-all"
              >
                <Users className="w-4 h-4" />
                Colleagues
              </TabsTrigger>
              {canViewAnalytics && (
                <TabsTrigger value="analytics" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-md transition-all">
                  <BarChart3 className="w-4 h-4" />
                  Analytics
                </TabsTrigger>
              )}
              {canViewLogSheet && (
                <TabsTrigger value="logsheet" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-md transition-all">
                  <Clock className="w-4 h-4" />
                  Log Sheet
                </TabsTrigger>
              )}
            </TabsList>
          )}

          <TabsContent value="employees" className="mt-0">
            {/* Toolbar with Glass Effect */}
            <div
              className="flex flex-col md:flex-row justify-between items-center mb-4 gap-3 p-4 rounded-xl"
              style={{
                background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
                backdropFilter: "blur(20px)",
                WebkitBackdropFilter: "blur(20px)",
                border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)"
              }}
            >
              <div className="flex-1 w-full md:w-auto relative">
                <Input
                  placeholder="Search colleagues..."
                  value={searchDebounce}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full"
                  startContent={<Search className="w-4 h-4 text-gray-400" />}
                  size="md"
                  classNames={{
                    inputWrapper: isDark
                      ? "bg-white/5 border-white/10 shadow-sm"
                      : "bg-black/5 border-gray-200/50 shadow-sm"
                  }}
                />
              </div>

              <div className="flex gap-2 w-full md:w-auto flex-wrap items-center">
                {/* View Mode Toggle: Cards vs List */}
                <div
                  className="flex items-center rounded-lg p-0.5"
                  style={{
                    background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.03)",
                    border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                  }}
                >
                  <Button
                    size="sm"
                    variant={viewMode === "card" ? "solid" : "light"}
                    isIconOnly
                    onPress={() => handleViewModeChange("card")}
                    className={cn("h-8 w-8 min-w-8", viewMode === "card" && "bg-blue-600 text-white shadow-sm font-semibold")}
                    title="Card View"
                  >
                    <LayoutGrid size={15} />
                  </Button>
                  <Button
                    size="sm"
                    variant={viewMode === "list" ? "solid" : "light"}
                    isIconOnly
                    onPress={() => handleViewModeChange("list")}
                    className={cn("h-8 w-8 min-w-8", viewMode === "list" && "bg-blue-600 text-white shadow-sm font-semibold")}
                    title="List View"
                  >
                    <ListIcon size={15} />
                  </Button>
                </div>

                {/* Items Per Page */}
                <Dropdown>
                  <DropdownTrigger>
                    <Button
                      variant="flat"
                      startContent={<ListIcon size={14} />}
                      style={{
                        background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                        border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                      }}
                    >
                      {limit >= 1000 ? "All" : `${limit}/page`}
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu onSelectionChange={handleLimitChange} selectedKeys={new Set([limit.toString()])} selectionMode="single" disallowEmptySelection>
                    <DropdownItem key="25">25 per page</DropdownItem>
                    <DropdownItem key="50">50 per page</DropdownItem>
                    <DropdownItem key="100">100 per page</DropdownItem>
                    <DropdownItem key="1000">Show all</DropdownItem>
                  </DropdownMenu>
                </Dropdown>

                {/* Sort Dropdown */}
                <Dropdown>
                  <DropdownTrigger>
                    <Button
                      variant="flat"
                      startContent={<ArrowUpDown size={14} />}
                      style={{
                        background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                        border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                      }}
                    >
                      {getSortDisplayText()}
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu onSelectionChange={handleSortChange} selectedKeys={new Set([getCurrentSortKey()])} selectionMode="single" disallowEmptySelection>
                    <DropdownItem key="newest">Newest First</DropdownItem>
                    <DropdownItem key="oldest">Oldest First</DropdownItem>
                    <DropdownItem key="a-z">Name (A-Z)</DropdownItem>
                    <DropdownItem key="z-a">Name (Z-A)</DropdownItem>
                    <DropdownItem key="designation">By Role</DropdownItem>
                  </DropdownMenu>
                </Dropdown>

                {userPermissions.canAdd && (
                  <>
                    <Button
                      onPress={handleAdd}
                      startContent={<Plus className="w-4 h-4" />}
                      className="text-white font-medium shadow-lg"
                      style={{
                        background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`
                      }}
                    >
                      Add Member
                    </Button>
                    <Dropdown>
                      <DropdownTrigger>
                        <Button
                          isIconOnly
                          variant="flat"
                          style={{
                            background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                            border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                          }}
                        >
                          •••
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu>
                        <DropdownItem key="import" onPress={handleImportClick} startContent={<Upload size={14} />}>Import CSV</DropdownItem>
                        <DropdownItem key="export" onPress={handleExport} startContent={<Download size={14} />}>Export List</DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".xlsx,.xls,.csv" className="hidden" />
                  </>
                )}
              </div>
            </div>

            {/* Content: Card View vs List View */}
            <div className="min-h-[400px]">
              {loading ? (
                <div className="flex justify-center py-20">
                  <Spinner size="lg" color="primary" />
                </div>
              ) : employee.length === 0 ? (
                <div
                  className="flex flex-col items-center justify-center py-20 rounded-2xl"
                  style={{
                    background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
                    backdropFilter: "blur(20px)",
                    border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)"
                  }}
                >
                  <Users className={`w-16 h-16 ${isDark ? 'text-gray-500' : 'text-gray-400'} mb-4`} />
                  <p className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>No colleagues found</p>
                  <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Try adjusting your search</p>
                </div>
              ) : viewMode === "list" ? (
                <EmployeeListView employees={employee} />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                  {employee.map((emp) => <EmployeeCard key={emp._id} user={emp} />)}
                </div>
              )}
            </div>

            {totalUsers > 0 && (
              <p className={`text-center text-xs mt-5 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                Showing {Math.min(totalUsers, (currentPage - 1) * limit + 1)}–{Math.min(totalUsers, currentPage * limit)} of {totalUsers}
                {totalPages > 1 && limit < 1000 && (
                  <> · <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => { setLimit(1000); setCurrentPage(1); }}>Show all</button></>
                )}
              </p>
            )}

            {photoPreview && (
              <div
                className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-6"
                onClick={() => setPhotoPreview(null)}
                onKeyDown={(e) => { if (e.key === "Escape") setPhotoPreview(null); }}
                role="dialog"
                aria-modal="true"
                aria-label={photoPreview.name}
                tabIndex={-1}
                ref={(el) => el?.focus()}
              >
                <figure className="flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
                  <img src={photoPreview.url} alt={photoPreview.name} className="w-64 h-64 rounded-full object-cover shadow-2xl ring-8 ring-white/90" style={{ background: photoPreview.color }} />
                  <figcaption className="text-white text-lg font-semibold drop-shadow">{photoPreview.name}</figcaption>
                  <button type="button" onClick={() => setPhotoPreview(null)} className="text-xs font-semibold text-white/80 hover:text-white underline">Close</button>
                </figure>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex justify-center mt-3">
                <Pagination
                  total={totalPages}
                  page={currentPage}
                  onChange={handlePageChange}
                  showControls
                  color="primary"
                  classNames={{
                    wrapper: isDark ? "bg-gray-800/50 rounded-xl" : "bg-white/70 rounded-xl backdrop-blur-md",
                  }}
                />
              </div>
            )}
          </TabsContent>

          {canViewAnalytics && (
            <TabsContent value="analytics" className="mt-0">
              <EmployeeAnalyticsTab />
            </TabsContent>
          )}

          {canViewLogSheet && (
            <TabsContent value="logsheet" className="mt-0">
              <EmployeeLogSheetTab />
            </TabsContent>
          )}
        </Tabs>

        {userPermissions.canDelete && (
          <RemoveEmployeeChooser
            open={removeChooser}
            onOpenChange={setRemoveChooser}
            employee={selectedEmployee}
            onDeleteNow={() => setDeleteModal(true)}
          />
        )}

        {userPermissions.canDelete && (
          <DeleteConfirm
            isOpen={deleteModal}
            onClose={() => setDeleteModal(false)}
            handelDelete={() => handelDelete(selectedEmployee?._id)}
            deleteLoading={deleteLoading}
          />
        )}

        {(userPermissions.canAdd || userPermissions.canEdit) && isAddEmployeeModalOpen && (
          <AddEmployeeModal
            For={forPurpose}
            employee={selectedEmployee}
            isOpen={isAddEmployeeModalOpen}
            setSelectedEmployee={setSelectedEmployee}
            onClose={() => setIsAddEmployeeModalOpen(false)}
            reLoad={getEmployee}
            readOnly={forPurpose === "edit" && !userPermissions.canEdit}
          />
        )}
      </div>
    </>
  );
}
