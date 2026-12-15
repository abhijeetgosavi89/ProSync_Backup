"use client";
import { Button, Spinner } from "@heroui/react";
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import useClearSession from "@/components/hooksandhoc/useClearSession";
import { MoonIcon, SunIcon, ChevronRight } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { setDarkMode } from "@/app/redux/userSlice";
import { PostCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";

// ═══════════════════════════════════════════════════════════════
// ICONS - All menu icons defined here for cleanliness
// ═══════════════════════════════════════════════════════════════
const MenuIcons = {
  Dashboard: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  ),
  Employee: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20c0-4 3-6 7-6s7 2 7 6" />
    </svg>
  ),
  Client: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 21h18M5 21V7l8-4 8 4v14M9 21v-4h6v4" />
    </svg>
  ),
  Projects: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
    </svg>
  ),
  TaskSchedule: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </svg>
  ),
  Quality: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M9 12l2 2 4-4" />
      <path d="M12 3a9 9 0 100 18 9 9 0 000-18z" />
    </svg>
  ),
  Leave: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M8 2v4M16 2v4M3 10h18M21 8.5V17a2 2 0 01-2 2H5a2 2 0 01-2-2V8.5a2 2 0 012-2h14a2 2 0 012 2z" />
      <path d="M12 14l-2 2 2 2" />
    </svg>
  ),
  Reports: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 19h16M4 15l4-8 4 4 4-6 4 10" />
    </svg>
  ),
  Settings: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  ),
  SubItem: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="2" />
    </svg>
  ),
  Inventory: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M21 8l-9-5-9 5 9 5 9-5z" />
      <path d="M3 8v8l9 5 9-5V8" />
      <path d="M12 13v8" />
    </svg>
  ),
  HR: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" />
      <path d="M16 4.5l1.5 1.5L21 2.5" />
      <path d="M16.5 11.5h4.5M16.5 15h4.5" />
    </svg>
  ),
  MyAssets: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  ),
  Survey: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2" />
    </svg>
  ),
  Materials: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 3 3 7.5l9 4.5 9-4.5L12 3Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </svg>
  ),
  Company: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="9" y="2.5" width="6" height="5" rx="1" />
      <rect x="2.5" y="16.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
      <path d="M12 7.5v4.5M5.5 16.5V12h13v4.5" />
    </svg>
  ),
  Attendance: () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 10v2l1.5 1.5" />
      <circle cx="12" cy="12" r="9" />
      <path d="M8 3.5A9 9 0 0116 3.5" />
      <path d="M7 21h10" />
      <path d="M12 17v4" />
    </svg>
  ),
};

/** Menu hrefs are relative to the role prefix unless they start with "/". */
const resolveHref = (role, href) => (href?.startsWith("/") ? href : `/${role}/${href}`);

// ═══════════════════════════════════════════════════════════════
// MENU STRUCTURE - Hierarchical tree definition
// ═══════════════════════════════════════════════════════════════
const getMenuStructure = (role, user, { isAttendanceApprover = false } = {}) => {
  const isSuper = user?.userRole === "Super" || user?.userRole === "Super Developer";
  const isAdmin = isSuper || user?.userRole === "Admin" || user?.userRole === "admin";
  const isRestrictedAdmin = isAdmin && !isSuper;
  // Inventory belongs to the Super Developer account only — plain Super does not see it.
  // The backend enforces the same rule (requireExactRoles in inventory.routes.ts).
  const isSuperDev = String(user?.userRole || "").toLowerCase() === "super developer";
  // HR Access list members (and Super Developer) — flag comes from /hr/me/access.
  const isHrViewer = isSuperDev || !!user?.isHrAccess;
  // Admin inventory managers (delegated by Super Developer) — flag from /inventory/my/access.
  const canManageInventory = isSuperDev || (user?.inventoryScope || []).length > 0;
  const canSeeAttendanceAdmin = isHrViewer || isAttendanceApprover || isSuper;

  const structure = [
    // Dashboard - Always visible
    {
      id: "dashboard",
      name: "Dashboard",
      icon: MenuIcons.Dashboard,
      href: "",
      permissionKey: "dashboard.view",
    },
    // Errors - Employee only
    ...(role === "employee" ? [{
      id: "employee-error",
      name: "Errors",
      icon: MenuIcons.Quality,
      href: "error",
      permissionKey: "dashboard.view",
    }] : []),
    // Employee
    {
      id: "employee",
      name: role === "super-admin" ? "Employee" : "Colleague",
      icon: MenuIcons.Employee,
      href: "employee",
    },
    // Client (with children) - Super Admin only
    ...(isSuper ? [{
      id: "client-section",
      name: "Client",
      icon: MenuIcons.Client,
      permissionKey: "client.view",
      children: [
        { id: "client", name: "Client List", href: "client", permissionKey: "client.view" },
        { id: "coordinator", name: "Coordinator", href: "coordinator", permissionKey: "coordinator.view" },
        { id: "client-analytics", name: "Client Analytics", href: "client-analytics", permissionKey: "client_analytics.view" },
      ],
    }] : []),
    // Projects (Hidden for regular Employees)
    ...(role !== "employee" && user?.userRole?.toLowerCase() !== "employee" ? [{
      id: "projects",
      name: "Projects",
      icon: MenuIcons.Projects,
      href: "projects",
      permissionKey: "project.view",
    }] : []),
    // Task Schedule (Hidden for regular Employees)
    ...(role !== "employee" && user?.userRole?.toLowerCase() !== "employee" ? [{
      id: "task-schedule",
      name: "Task Schedule",
      icon: MenuIcons.TaskSchedule,
      href: "taskScheduleV2",
      permissionKey: "task_schedule.view",
    }] : []),
    // Task Roles (prominent shortcut to Work Types management) - Super Admin only
    ...(isSuper ? [{
      id: "task-roles",
      name: "Task Roles",
      icon: MenuIcons.Employee,
      href: "work-types",
      permissionKey: "work_types.view",
    }] : []),
    // Quality (with children)
    {
      id: "quality-section",
      name: "Quality",
      icon: MenuIcons.Quality,
      permissionKey: "error.view",
      children: [
        { id: "error", name: "Error", href: "error", permissionKey: "error.view" },
        ...(!isRestrictedAdmin ? [
          { id: "error-categories", name: "Error Management", href: "error-categories", permissionKey: "error_categories.view" },
          { id: "error-reports", name: "Error Reports", href: "error-reports", permissionKey: "error_reports.view" },
        ] : []),
        ...(isAdmin && !isRestrictedAdmin ? [{ id: "quality", name: "Quality Hub", href: "quality", permissionKey: "quality.view" }] : []),
      ],
    },
    // Attendance Module
    {
      id: "attendance-section",
      name: "Attendance",
      icon: MenuIcons.Attendance,
      children: [
        { id: "my-attendance", name: "My Attendance", href: "attendance/my-attendance" },
        { id: "my-requests", name: "My Requests", href: "attendance/my-requests" },
        { id: "manage-leave", name: "Manage Leave", href: "manageLeave" },
        // Team dashboard, log sheet, reports: Super roles, HR Access and attendance approvers.
        // Absolute hrefs so HR members with the employee role reach the same pages.
        ...(canSeeAttendanceAdmin ? [
          { id: "attendance-dashboard", name: "Dashboard", href: "/super-admin/attendance" },
          { id: "attendance-logsheet", name: "Biometric Log", href: "/super-admin/attendance/logsheet" },
          { id: "attendance-reports", name: "Reports & Export", href: "/super-admin/attendance/reports" },
        ] : []),
        // Settings (devices, eSSL credentials, rules): Super roles only — the backend enforces the same.
        ...(isSuper ? [
          { id: "attendance-settings", name: "Settings", href: "/super-admin/attendance/settings" },
        ] : []),
      ],
    },
    // HR - Super Developer + HR Access list
    ...(isHrViewer ? [{
      id: "hr-section",
      name: "HR",
      icon: MenuIcons.HR,
      children: [
        { id: "hr-dashboard", name: "Dashboard", href: "/hr" },
        { id: "hr-records", name: "Employee Records", href: "/hr/records" },
        { id: "hr-shifts", name: "Shifts & Roster", href: "/hr/shifts" },
        { id: "hr-onboarding", name: "Onboarding", href: "/hr/onboarding" },
        { id: "hr-documents", name: "Documents", href: "/hr/documents" },
        { id: "hr-probation", name: "Probation", href: "/hr/probation" },
        { id: "hr-exits", name: "Exits", href: "/hr/exits" },
        { id: "hr-letters", name: "Letters", href: "/hr/letters" },
        { id: "hr-policies", name: "Policies", href: "/hr/policies" },
        { id: "hr-settings", name: "Settings", href: "/hr/settings" },
        ...(isSuperDev ? [{ id: "hr-access", name: "HR Access", href: "/hr/access" }] : []),
      ],
    }] : []),
    // 360° Survey — managers (Super Developer + survey access list); "My Surveys" for everyone
    ...(user?.isSurveyManager ? [{
      id: "survey-section",
      name: "360° Survey",
      icon: MenuIcons.Survey,
      children: [
        { id: "survey-dashboard", name: "Surveys", href: "/survey" },
        { id: "survey-results", name: "Results", href: "/survey/results" },
        { id: "survey-forms", name: "Forms", href: "/survey/templates" },
        { id: "survey-routing", name: "Form routing", href: "/survey/routing" },
        { id: "survey-mine", name: `My Surveys${user?.surveyPending ? ` (${user.surveyPending})` : ""}`, href: "/survey/my" },
        ...(isSuperDev ? [{ id: "survey-admin", name: "Submissions", href: "/survey/admin" }, { id: "survey-access", name: "Access", href: "/survey/access" }] : []),
      ],
    }] : [{
      id: "survey-mine",
      name: `My Surveys${user?.surveyPending ? ` (${user.surveyPending})` : ""}`,
      icon: MenuIcons.Survey,
      href: "/survey/my",
    }]),
    // Company (Org Chart, Policies) — Super Admin & Super Developer only.
    // Employees still reach /policies from the "policies to acknowledge" banner when one is due.
    ...(isSuper ? [{
      id: "company-section",
      name: "Company",
      icon: MenuIcons.Company,
      children: [
        { id: "company-org-chart", name: "Org Chart", href: isHrViewer ? "/hr/org-chart" : "/org-chart" },
        { id: "company-policies", name: "Policies", href: "/policies" },
      ],
    }] : []),
    // Material Library - everyone: browse the catalog behind @material tags
    {
      id: "material-library",
      name: "Material Library",
      icon: MenuIcons.Materials,
      href: "/materials",
    },
    // My Assets - everyone: equipment & licenses issued to me
    {
      id: "my-assets",
      name: "My Assets",
      icon: MenuIcons.MyAssets,
      href: "my-assets",
    },
    // Inventory - Super Developer (IT + Admin) and Admin inventory managers (Admin only).
    // Absolute hrefs so managers with the employee role reach the same pages.
    ...(canManageInventory ? [{
      id: "inventory-section",
      name: "Inventory",
      icon: MenuIcons.Inventory,
      children: [
        { id: "inventory-dashboard", name: "Dashboard", href: "/super-admin/inventory" },
        { id: "inventory-assets", name: "Assets", href: "/super-admin/inventory/assets" },
        { id: "inventory-consumables", name: "Consumables", href: "/super-admin/inventory/consumables" },
        { id: "inventory-requests", name: "Requests", href: "/super-admin/inventory/requests" },
        ...(isSuperDev ? [{ id: "inventory-licenses", name: "Licenses", href: "/super-admin/inventory/licenses" }] : []),
        { id: "inventory-people", name: "People", href: "/super-admin/inventory/people" },
        { id: "inventory-pending", name: "Pending", href: "/super-admin/inventory/pending" },
        { id: "inventory-categories", name: "Categories", href: "/super-admin/inventory/categories" },
      ],
    }] : []),
    // Reports - Super Admin only
    ...(isSuper ? [{
      id: "reports",
      name: "Reports",
      icon: MenuIcons.Reports,
      href: "reports",
      permissionKey: "reports.view",
    }] : []),
    // Settings (with sub-groups) - Super Admin only
    ...(isSuper ? [{
      id: "settings-section",
      name: "Settings",
      icon: MenuIcons.Settings,
      permissionKey: "settings.view",
      children: [
        // Configuration sub-group
        {
          id: "config-group",
          name: "Configuration",
          isSubGroup: true,
          children: [
            { id: "teams", name: "Teams", href: "teams", permissionKey: "teams.view" },
            { id: "order-types", name: "Order Types", href: "order-types", permissionKey: "order_types.view" },
            { id: "task-types", name: "Task Types", href: "task-types", permissionKey: "task_types.view" },
            { id: "work-types", name: "Work Types", href: "work-types", permissionKey: "work_types.view" },
            { id: "departments", name: "Departments", href: "departments", permissionKey: "departments.view" },
            { id: "designations", name: "Designations", href: "designations", permissionKey: "designations.view" },
          ],
        },
        // Features sub-group
        {
          id: "features-group",
          name: "Features",
          isSubGroup: true,
          children: [
            { id: "contribution-points", name: "Points & Badges", href: "contribution-points", permissionKey: "contribution_points.view" },
            { id: "notifications-manager", name: "Notifications", href: "notifications-manager", permissionKey: "notifications.view" },
            { id: "celebrations", name: "Celebrations", href: "celebrations", permissionKey: "celebrations.view" },
            // Material Library management (categories, fields, items, files, tags) — Super roles only.
            ...(isSuper ? [{ id: "settings-materials", name: "Material Library", href: "/super-admin/settings/materials" }] : []),
            // QuickBase (Thermal Systems) integration: sync health, automations, mapping — Super roles only.
            ...(isSuper ? [{ id: "settings-quickbase", name: "QuickBase", href: "/super-admin/settings/quickbase" }] : []),
            // System Admin (IT) task categories / sub-categories — Super roles only.
            ...(isSuper ? [{ id: "settings-it-categories", name: "IT Support Categories", href: "/super-admin/settings/it-categories" }] : []),
            // Reasons offered when a task's Due Date changes — Super roles only.
            ...(isSuper ? [{ id: "settings-due-date-reasons", name: "Due Date Reasons", href: "/super-admin/settings/due-date-reasons" }] : []),
            ...(isSuper ? [{ id: "settings-error-reasons", name: "Error Reasons", href: "/super-admin/settings/error-reasons" }] : []),
            // Feedback & Ideas topics (what posts can be about) — Admin / Super.
            ...(isAdmin ? [{ id: "settings-feedback-topics", name: "Feedback Topics", href: "/super-admin/settings/feedback-topics" }] : []),
            // Subscriptions expose company financials (vendor contracts, spend,
            // renewal terms), so this is Super Admin only. The backend enforces
            // the same restriction independently — this only hides the link.
            ...(isSuper ? [
              { id: "subscriptions", name: "Subscriptions", href: "subscriptions", permissionKey: "subscriptions.view" },
            ] : []),
          ],
        },
        // Admin sub-group
        {
          id: "admin-group",
          name: "Admin",
          isSubGroup: true,
          children: [
            ...(isSuper ? [
              { id: "appearance", name: "Appearance", href: "appearance", permissionKey: "appearance.access" },
              { id: "calculations", name: "Calculations", href: "calculations", permissionKey: "calculations.view" },
              { id: "ai-dashboard", name: "AI Dashboard", href: "ai-dashboard", permissionKey: "ai_bot.access" },
              { id: "digests", name: "Email Digests", href: "digests", permissionKey: "email_digest.view" },
              { id: "ai-bot", name: "AI Bot", href: "ai-bot", permissionKey: "ai_bot.access" },
              { id: "help-desk", name: "Helpdesk", href: "help-desk", permissionKey: "helpdesk.view" },
            ] : []),
            { id: "activity-monitor", name: "Activity Monitor", href: "activity-monitor", permissionKey: "activity_monitor.view" },
            { id: "sessions", name: "Sessions", href: "sessions", permissionKey: "sessions.view" },
            ...((isSuperDev || user?.email === "it@stepron.com") ? [
              { id: "system-status", name: "System Status", href: "system-status" },
            ] : []),
            { id: "roles", name: "Roles & Permissions", href: "settings/roles", permissionKey: "settings_roles.view" },
          ],
        },
      ],
    }] : []),
  ];

  return structure;
};

// ═══════════════════════════════════════════════════════════════
// TREE MENU ITEM COMPONENT
// ═══════════════════════════════════════════════════════════════
const TreeMenuItem = ({
  item,
  role,
  pathname,
  onNavigate,
  expandedSections,
  toggleSection,
  theme,
  colorScheme,
  depth = 0,
  isLoggingOut,
  userPermissions,
}) => {
  const hasChildren = item.children && item.children.length > 0;
  const isExpanded = expandedSections[item.id];

  // Check if current item or any child is active
  const isActive = item.href !== undefined && pathname === resolveHref(role, item.href);
  const isChildActive = hasChildren && item.children.some(child => {
    if (child.children) {
      return child.children.some(subChild => pathname === resolveHref(role, subChild.href));
    }
    return pathname === resolveHref(role, child.href);
  });

  // Color schemes for active states
  const schemeColors = {
    ocean: { bg: "bg-blue-500/10", text: "text-blue-500", darkBg: "bg-blue-500/20", darkText: "text-blue-400" },
    forest: { bg: "bg-green-500/10", text: "text-green-600", darkBg: "bg-green-500/20", darkText: "text-green-400" },
    sunset: { bg: "bg-orange-500/10", text: "text-orange-600", darkBg: "bg-orange-500/20", darkText: "text-orange-400" },
    lavender: { bg: "bg-violet-500/10", text: "text-violet-600", darkBg: "bg-violet-500/20", darkText: "text-violet-400" },
    rose: { bg: "bg-pink-500/10", text: "text-pink-600", darkBg: "bg-pink-500/20", darkText: "text-pink-400" },
    midnight: { bg: "bg-indigo-500/10", text: "text-indigo-600", darkBg: "bg-indigo-500/20", darkText: "text-indigo-400" },
    slate: { bg: "bg-slate-500/10", text: "text-slate-600", darkBg: "bg-slate-500/20", darkText: "text-slate-400" },
    teal: { bg: "bg-teal-500/10", text: "text-teal-600", darkBg: "bg-teal-500/20", darkText: "text-teal-400" },
    nord: { bg: "bg-sky-500/10", text: "text-sky-700", darkBg: "bg-sky-500/20", darkText: "text-sky-300" },
    amber: { bg: "bg-amber-500/10", text: "text-amber-700", darkBg: "bg-amber-500/20", darkText: "text-amber-300" },
    obsidian: { bg: "bg-emerald-500/10", text: "text-emerald-700", darkBg: "bg-emerald-400/20", darkText: "text-emerald-300" },
    contrast: { bg: "bg-blue-800/10", text: "text-blue-800", darkBg: "bg-blue-400/25", darkText: "text-blue-200" },
  };
  const colors = schemeColors[colorScheme] || schemeColors.ocean;

  const handleClick = () => {
    if (isLoggingOut) return;

    if (hasChildren) {
      toggleSection(item.id);
    } else if (item.href !== undefined) {
      onNavigate(item.href);
    }
  };

  // Check permission
  const isSuperAdmin = role === "super-admin" || role === "admin" || (Array.isArray(userPermissions) && userPermissions.includes("super_admin.access"));

  // If no permission key is required (e.g. Dashboard), or user is super admin, allow access
  // Otherwise check if user has the specific permission
  const hasPermission =
    item.id === "dashboard" ||
    item.id === "employee" ||
    !item.permissionKey ||
    isSuperAdmin ||
    (Array.isArray(userPermissions) && userPermissions.includes(item.permissionKey));

  if (!hasPermission) return null;

  const Icon = item.icon || MenuIcons.SubItem;
  const isSubGroup = item.isSubGroup;

  return (
    <div className="w-full">
      {/* Main Item */}
      <div
        onClick={handleClick}
        className={cn(
          "flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-200 group",
          // Depth-based indentation
          depth === 1 && "ml-4 pl-4 border-l-2 border-dashed border-gray-300 dark:border-gray-600",
          depth === 2 && "ml-8 pl-3 text-sm",
          // Active states
          isActive && (theme === "dark" ? `${colors.darkBg} ${colors.darkText}` : `${colors.bg} ${colors.text}`),
          isChildActive && !isActive && (theme === "dark" ? "bg-white/5" : "bg-gray-50"),
          // Hover states
          !isActive && !isChildActive && (theme === "dark" ? "hover:bg-white/5" : "hover:bg-gray-100/50"),
          // Sub-group styling
          isSubGroup && "mt-3 mb-1 font-semibold text-xs uppercase tracking-wide text-gray-400 dark:text-gray-500 cursor-default hover:bg-transparent"
        )}
      >
        <div className="flex items-center gap-3">
          {!isSubGroup && (
            <div className={cn(
              "transition-transform duration-200 group-hover:scale-110",
              isActive ? (theme === "dark" ? colors.darkText : colors.text) : "text-gray-500 dark:text-gray-400"
            )}>
              <Icon />
            </div>
          )}
          <span className={cn(
            "text-sm font-medium",
            isSubGroup && "text-xs",
            isActive ? (theme === "dark" ? colors.darkText : colors.text) : (theme === "dark" ? "text-gray-300" : "text-gray-600")
          )}>
            {item.name}
          </span>
        </div>

        {hasChildren && !isSubGroup && (
          <div className={cn(
            "transition-transform duration-200",
            isExpanded && "rotate-90"
          )}>
            <ChevronRight size={16} className="text-gray-400" />
          </div>
        )}
      </div>

      {/* Children */}
      {hasChildren && (
        <div className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          isExpanded ? "max-h-[1000px] opacity-100" : "max-h-0 opacity-0"
        )}>
          {item.children.map((child) => (
            <TreeMenuItem
              key={child.id}
              item={child}
              role={role}
              pathname={pathname}
              onNavigate={onNavigate}
              expandedSections={expandedSections}
              toggleSection={toggleSection}
              theme={theme}
              colorScheme={colorScheme}
              depth={child.isSubGroup ? 1 : depth + 1}
              isLoggingOut={isLoggingOut}
              userPermissions={userPermissions}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
// MAIN SIDEBAR COMPONENT
// ═══════════════════════════════════════════════════════════════
export default function SideBar({ setHandelSideBar }) {
  // ✅ ALL HOOKS AT THE TOP
  const user = useSelector((state) => state.user.user);
  const [role, setRole] = useState("");
  const [theme, setTheme] = useState("light");
  const [isAttendanceApprover, setIsAttendanceApprover] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [expandedSections, setExpandedSections] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sidebar-expanded");
      return saved ? JSON.parse(saved) : {};
    }
    return {};
  });

  const router = useRouter();
  const pathname = usePathname();
  const clearSession = useClearSession();
  const dispatch = useDispatch();

  const {
    theme: globalTheme,
    colorScheme,
    currentColors,
    toggleTheme: globalToggleTheme,
  } = useTheme();

  // ✅ Memoized functions
  const toggleDarkMode = useCallback(
    (val) => dispatch(setDarkMode(val)),
    [dispatch]
  );

  const handleNavigate = useCallback(
    (href) => {
      if (isLoggingOut || !isMounted) return;
      if (href?.startsWith("/")) router.push(href);
      else if (role) router.push(`/${role}/${href}`);
    },
    [isLoggingOut, isMounted, role, router]
  );

  const toggleSection = useCallback((sectionId) => {
    setExpandedSections((prev) => {
      const newState = { ...prev, [sectionId]: !prev[sectionId] };
      localStorage.setItem("sidebar-expanded", JSON.stringify(newState));
      return newState;
    });
  }, []);

  const handelLogout = useCallback(async () => {
    if (isLoggingOut || !isMounted) return;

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
      setTimeout(() => { window.location.href = "/"; }, 100);
    } catch (error) {
      console.log("Logout error:", error);
      window.location.href = "/";
    }
  }, [isLoggingOut, isMounted, clearSession, router, user]);

  const toggleTheme = useCallback(() => {
    if (isLoggingOut || !isMounted) return;
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    toggleDarkMode(newTheme === "dark");
    localStorage.setItem("theme", newTheme);
    localStorage.setItem("prosync-theme", newTheme);
    if (globalToggleTheme) globalToggleTheme();
    document.documentElement.classList.toggle("dark", newTheme === "dark");
  }, [theme, isLoggingOut, isMounted, toggleDarkMode, globalToggleTheme]);

  // ✅ Effects
  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    const savedTheme = localStorage.getItem("prosync-theme") || localStorage.getItem("theme") || "light";
    setTheme(savedTheme);
    document.documentElement.classList.toggle("dark", savedTheme === "dark");
  }, [isMounted, globalTheme]);

  useEffect(() => {
    if (!isMounted || !user?.userRole) return;
    if (user.userRole === "Super" || user.userRole === "admin" || user.userRole === "Admin" || user.userRole === "Super Developer") {
      setRole("super-admin");
    } else {
      setRole(user.userRole.toLowerCase());
    }
  }, [user?.userRole, isMounted]);

  // Check if user is an attendance approver
  useEffect(() => {
    if (!user?.token) return;
    GetCall("attendance/check-approver", null, user.token, { silent: true })
      .then(res => { if (res?.data?.success) setIsAttendanceApprover(res.data.isApprover); })
      .catch(() => { });
  }, [user?.token]);

  // Auto-expand section if child is active
  useEffect(() => {
    if (!pathname || !role) return;
    const menuStructure = getMenuStructure(role, user, { isAttendanceApprover });

    menuStructure.forEach((item) => {
      if (item.children) {
        const hasActiveChild = item.children.some((child) => {
          if (child.children) {
            return child.children.some((subChild) => pathname === resolveHref(role, subChild.href));
          }
          return pathname === resolveHref(role, child.href);
        });

        if (hasActiveChild && !expandedSections[item.id]) {
          setExpandedSections((prev) => ({ ...prev, [item.id]: true }));
        }
      }
    });
  }, [pathname, role, user]);

  // ✅ Menu structure
  const menuStructure = useMemo(() => getMenuStructure(role, user, { isAttendanceApprover }), [role, user?.userRole, user?.email, user?.permissions, user?.isHrAccess, user?.inventoryScope, user?.isSurveyManager, user?.surveyPending, isAttendanceApprover]);

  // ✅ Render states
  if (isLoggingOut) {
    return (
      <div className={`w-full px-4 h-screen flex items-center justify-center ${theme === "dark" ? "bg-gray-800 text-white" : "bg-white text-gray-800"}`}>
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" color="danger" />
          <div className="text-center">
            <p className={`text-lg font-medium ${theme === "dark" ? "text-gray-200" : "text-gray-700"}`}>Logging out...</p>
            <p className={`text-sm ${theme === "dark" ? "text-gray-400" : "text-gray-500"}`}>Please wait</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="w-full px-4 h-screen flex items-center justify-center bg-white dark:bg-gray-800">
        <div className="text-gray-500">Loading user...</div>
      </div>
    );
  }

  const initials = `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}`;

  return (
    <>
      {/* Logout Overlay */}
      {isLoggingOut && (
        <div className="fixed inset-0 bg-black bg-opacity-60 backdrop-blur-sm flex items-center justify-center z-[9999]">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-8 flex flex-col items-center gap-6 min-w-[300px]">
            <Spinner size="lg" color="danger" />
            <div className="text-center space-y-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-gray-200">Logging out...</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">Please wait</p>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar Content */}
      <div className={`w-full px-3 h-screen flex flex-col transition-colors duration-300 ${theme === "dark" ? "text-white" : "text-gray-800"} ${isLoggingOut ? "pointer-events-none opacity-50" : ""}`}>
        <div className="w-full flex gap-4 flex-col flex-1 min-h-0 overflow-hidden">

          {/* Header with Logo, Theme & Profile */}
          <div className="w-full pt-4 flex justify-between items-center gap-2">
            {/* Logo */}
            <div className="flex pl-2 items-center">
              <h2 className={`text-xl font-bold ${theme === "dark" ? "text-gray-300" : "text-gray-500"}`}>PRO</h2>
              <h2 className="text-xl font-bold" style={{ color: currentColors ? `hsl(${currentColors.primary})` : '#EF4444' }}>SYNC</h2>
            </div>

            {/* Theme & Profile */}
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className={`p-2 rounded-lg transition-all duration-200 hover:scale-105 ${theme === "dark" ? "bg-white/10 text-yellow-300 hover:bg-white/20" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                aria-label="Toggle theme"
                disabled={isLoggingOut}
              >
                {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
              </button>
            </div>
          </div>

          {/* Menu Section */}
          <div className="w-full flex-1 flex flex-col min-h-0">
            <div className="w-full h-8 px-2 items-center flex flex-shrink-0">
              <h6 className={`text-xs font-semibold leading-4 ${theme === "dark" ? "text-gray-400" : "text-gray-500"}`}>
                MENU
              </h6>
            </div>

            {/* Tree Menu */}
            <ul className="flex-col gap-0.5 flex overflow-y-auto overflow-x-hidden flex-1 pr-1 scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-600 scrollbar-track-transparent">
              {menuStructure.map((item) => (
                <TreeMenuItem
                  key={item.id}
                  item={item}
                  role={role}
                  pathname={pathname}
                  onNavigate={handleNavigate}
                  expandedSections={expandedSections}
                  toggleSection={toggleSection}
                  theme={theme}
                  colorScheme={colorScheme}
                  depth={0}
                  isLoggingOut={isLoggingOut}
                  userPermissions={user?.permissions}
                />
              ))}
            </ul>
          </div>
        </div>

        {/* Logout Button */}
        <div className="pb-4 w-full flex flex-col gap-2 flex-shrink-0">
          <Button
            onPress={handelLogout}
            className={`w-full ${theme === "dark" ? "bg-red-600 hover:bg-red-700" : "bg-red-500 hover:bg-red-600 text-white"} ${isLoggingOut ? "opacity-80" : ""}`}
            disabled={!user || isLoggingOut}
            isLoading={isLoggingOut}
            spinner={<Spinner size="sm" color="current" />}
          >
            {isLoggingOut ? "Logging out..." : "Logout"}
          </Button>
        </div>
      </div>
    </>
  );
}
