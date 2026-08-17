"use client";
import React, { useEffect, useState, useCallback, useRef } from "react";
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
} from "lucide-react";
import moment from "moment";
import * as XLSX from "xlsx";
import { Button } from "@heroui/button";
import { Chip, Pagination, Select, SelectItem, Spinner, Input, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem, Card, CardBody, Tooltip } from "@heroui/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { DeleteCall, GetCall, PostCall } from "@/app/assets/apicall";
import AddEmployeeModal from "./AddEmployeModal";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import CustomTable from "@/app/components/CustomTable";
import { getPermissions, hasPermission } from "@/app/utilities/permissions";
import { addToast } from "@heroui/toast";
import { useTheme } from "@/app/components/ThemeProvider";

import EmployeeAnalyticsTab from "./EmployeeAnalyticsTab";
import EmployeeLogSheetTab from "./EmployeeLogSheetTab";

export default function Employee() {
  const user = useSelector((state) => state.user.user);
  const router = useRouter();
  const { theme, currentColors } = useTheme();
  const isDark = theme === "dark";

  // Theme-derived colors
  const primaryColor = currentColors?.primary
    ? `hsl(${currentColors.primary})`
    : "#3B82F6";
  const secondaryColor = currentColors?.secondary
    ? `hsl(${currentColors.secondary})`
    : "#06B6D4";

  // State
  const [limit, setLimit] = useState(12);
  const [employee, setEmployee] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchDebounce, setSearchDebounce] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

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
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [forPurpose, setForPurpose] = useState("add");

  const fileInputRef = useRef(null);

  // Permissions
  const userPermissions = getPermissions(user, 'employees');
  const canViewAnalytics = hasPermission(user, 'analytics', 'view');
  const canViewLogSheet = hasPermission(user, 'work-logs', 'view');

  // Same origin rules as WebSocketContext: Next /api cannot upgrade WS; use backend WSS (8443).
  useEffect(() => {
    if (!user?._id) return;

    let wsUrl = process.env.NEXT_PUBLIC_SOCKET_BASE_URL;
    if (!wsUrl || wsUrl === "/api" || wsUrl.startsWith("/")) {
      const protocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
      const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
      wsUrl = `${protocol}//${host}:8443`;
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

  // Enhanced Employee Card Component with Glass Effect
  const EmployeeCard = ({ user: emp }) => {
    const isOnline = onlineUsers.has(String(emp._id));

    return (
      <div
        className="relative group rounded-2xl p-5 transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl"
        style={{
          background: isDark
            ? "rgba(30, 30, 40, 0.6)"
            : "rgba(255, 255, 255, 0.7)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: isDark
            ? "1px solid rgba(255, 255, 255, 0.1)"
            : "1px solid rgba(200, 200, 200, 0.3)",
          boxShadow: isDark
            ? "0 8px 32px rgba(0, 0, 0, 0.3)"
            : "0 8px 32px rgba(0, 0, 0, 0.1)"
        }}
      >
        {/* Gradient accent line */}
        <div
          className="absolute top-0 left-0 right-0 h-1 rounded-t-2xl opacity-80"
          style={{
            background: `linear-gradient(90deg, ${emp.color || primaryColor}, ${secondaryColor})`
          }}
        />

        {/* Action buttons */}
        <div className="absolute top-4 right-4 flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200 z-10">
          {(userPermissions.canEdit || userPermissions.canDelete) && (
            <div
              className="flex rounded-lg p-1"
              style={{
                background: isDark ? "rgba(0, 0, 0, 0.5)" : "rgba(255, 255, 255, 0.9)",
                backdropFilter: "blur(10px)",
                border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)"
              }}
            >
              {userPermissions.canEdit && (
                <Button isIconOnly size="sm" variant="light" onPress={() => handleEdit(emp)} className={isDark ? "text-gray-300" : "text-gray-600"}>
                  <EditIcon size={14} />
                </Button>
              )}
              {userPermissions.canDelete && (
                <Button isIconOnly size="sm" variant="light" color="danger" onPress={() => { setDeleteModal(true); setSelectedEmployee(emp); }}>
                  <DeleteIcon size={14} />
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex flex-col items-center text-center pt-2">
          {/* Avatar */}
          <div className="relative mb-4">
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-lg transform group-hover:scale-105 transition-transform duration-300"
              style={{
                background: `linear-gradient(135deg, ${emp.color || primaryColor}, ${emp.color ? `${emp.color}cc` : secondaryColor})`
              }}
            >
              {emp.initials || `${emp.firstName?.[0]}${emp.lastName?.[0]}`}
            </div>
            {/* ✅ Presence Status Indicator with Tooltip */}
            <Tooltip
              content={
                <div className="p-1 text-xs">
                  <p className="font-semibold">
                    {emp.presenceStatus === 'online' ? '🟢 Online' :
                      emp.presenceStatus === 'away' ? '🟡 Away' : '⚫ Offline'}
                  </p>
                  {emp.lastSeenAt && (
                    <p className="text-gray-400">
                      Last seen: {new Date(emp.lastSeenAt).toLocaleString()}
                    </p>
                  )}
                </div>
              }
              placement="top"
            >
              <div
                className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-3 cursor-pointer transition-all duration-300 ${emp.presenceStatus === 'online' ? 'bg-green-500 animate-pulse' :
                  emp.presenceStatus === 'away' ? 'bg-yellow-500' : 'bg-gray-400'
                  }`}
                style={{
                  borderColor: isDark ? "#1e1e28" : "#fff",
                  boxShadow: emp.presenceStatus === 'online' ? "0 0 10px rgba(34, 197, 94, 0.5)" :
                    emp.presenceStatus === 'away' ? "0 0 8px rgba(234, 179, 8, 0.4)" : "none"
                }}
              />
            </Tooltip>
          </div>

          {/* Name */}
          <h3 className={`font-bold text-lg mb-1 ${isDark ? 'text-white' : 'text-gray-900'} group-hover:bg-gradient-to-r group-hover:from-blue-500 group-hover:to-cyan-400 group-hover:bg-clip-text group-hover:text-transparent transition-all`}>
            {emp.firstName} {emp.lastName}
          </h3>

          {/* Badges */}
          <div className="flex flex-wrap gap-2 justify-center mb-4">
            <Chip
              size="sm"
              variant="flat"
              className="text-xs font-medium"
              style={{
                backgroundColor: isDark ? "rgba(139, 92, 246, 0.2)" : "rgba(139, 92, 246, 0.15)",
                color: "#8b5cf6"
              }}
            >
              {emp.designation || "Employee"}
            </Chip>
            {emp.isDeleted && <Chip size="sm" color="danger" variant="dot">Inactive</Chip>}
          </div>

          {/* Details */}
          <div
            className="w-full rounded-xl p-3 mb-3"
            style={{
              background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
              border: isDark ? "1px solid rgba(255, 255, 255, 0.08)" : "1px solid rgba(0, 0, 0, 0.05)"
            }}
          >
            <div className="flex items-center gap-2 mb-2">
              <div
                className="p-1.5 rounded-md"
                style={{
                  background: isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.04)"
                }}
              >
                <Briefcase className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              </div>
              <span className={`truncate text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{emp.department || "No Department"}</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="p-1.5 rounded-md"
                style={{
                  background: isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.04)"
                }}
              >
                <Mail className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              </div>
              <span className={`truncate text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`} title={emp.email}>{emp.email}</span>
            </div>
          </div>

          {/* Footer */}
          <div className={`w-full flex items-center justify-between text-xs pt-3 ${isDark ? 'text-gray-500 border-white/10' : 'text-gray-400 border-gray-200'}`} style={{ borderTop: `1px solid ${isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}` }}>
            <div className="flex items-center gap-1.5">
              <CalendarIcon className="w-3 h-3" />
              <span>Joined {moment(emp.dateOfJoining || emp.createdAt).format("MMM YYYY")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className={`w-2 h-2 rounded-full ${emp.presenceStatus === 'online' ? 'bg-green-500 animate-pulse' :
                emp.presenceStatus === 'away' ? 'bg-yellow-500' : 'bg-gray-400'
                }`} />
              <span className={
                emp.presenceStatus === 'online' ? 'text-green-500' :
                  emp.presenceStatus === 'away' ? 'text-yellow-500' : ''
              }>{
                  emp.presenceStatus === 'online' ? 'Online' :
                    emp.presenceStatus === 'away' ? 'Away' : 'Offline'
                }</span>
            </div>
          </div>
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
                <h1 className="text-2xl font-bold text-white">Team Directory</h1>
                <p className="text-white/80 text-sm">Manage your organization's workforce</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4">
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
              <div className="bg-white/15 backdrop-blur-md rounded-xl p-3 border border-white/30 shadow-lg hover:bg-white/20 transition-all">
                <p className="text-3xl font-bold text-white">{stats.inactive}</p>
                <p className="text-white/70 text-xs">Inactive</p>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <Tabs defaultValue="employees" className="w-full relative z-10">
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

              <div className="flex gap-2 w-full md:w-auto flex-wrap">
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
                      {limit}/page
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu onSelectionChange={handleLimitChange} selectedKeys={new Set([limit.toString()])} selectionMode="single" disallowEmptySelection>
                    <DropdownItem key="12">12 per page</DropdownItem>
                    <DropdownItem key="24">24 per page</DropdownItem>
                    <DropdownItem key="48">48 per page</DropdownItem>
                    <DropdownItem key="100">100 per page</DropdownItem>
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

                {/* Filter Dropdown */}
                <Dropdown>
                  <DropdownTrigger>
                    <Button
                      variant="flat"
                      startContent={<Filter size={14} />}
                      style={{
                        background: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.02)",
                        border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(0, 0, 0, 0.08)"
                      }}
                    >
                      {getFilterDisplayText()}
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu onSelectionChange={handleFilterChange} selectedKeys={new Set([filterStatus || 'all'])} selectionMode="single" disallowEmptySelection>
                    <DropdownItem key="all">All Status</DropdownItem>
                    <DropdownItem key="active">Active</DropdownItem>
                    <DropdownItem key="deleted">Deleted</DropdownItem>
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

            {/* Content */}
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
                  <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>Try adjusting your search or filters</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {employee.map((emp) => <EmployeeCard key={emp._id} user={emp} />)}
                </div>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex justify-center mt-6">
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
