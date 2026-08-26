"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import useClearSession from "./useClearSession";
import useAuth from "./useAuth";
import { toast } from "sonner";

// Map routes to required permissions
const PATH_PERMISSIONS = {
  "/super-admin/sessions": "sessions.view",
  "/super-admin/activity-monitor": "activity_monitor.view",
  "/super-admin/appearance": "appearance.access",
  "/super-admin/theme-generator": "appearance.access",
  "/super-admin/calculations": "calculations.view",
  "/super-admin/ai-bot": "ai_bot.access",
  "/super-admin/ai-dashboard": "ai_bot.access",
  "/super-admin/help-desk": "helpdesk.view",
  "/super-admin/contribution-points": "contribution_points.view",
  "/super-admin/email-digest": "email_digest.view",
  "/super-admin/digests": "email_digest.view",
  "/super-admin/notifications-manager": "notifications.view",
  "/super-admin/error": "error.view",
  "/super-admin/error-categories": "error_categories.view",
  "/super-admin/error-reports": "error_reports.view",
  "/super-admin/quality": "quality.view",
  "/super-admin/teams": "teams.view",
  "/super-admin/order-types": "order_types.view",
  "/super-admin/task-types": "task_types.view",
  "/super-admin/work-types": "work_types.view",
  "/super-admin/designations": "designations.view",
  "/super-admin/employee": "employee.view",
  "/super-admin/client": "client.view",
  "/super-admin/coordinator": "coordinator.view",
  "/super-admin/client-analytics": "client_analytics.view",
  "/super-admin/projects": "project.view",
  "/super-admin/taskScheduleV2": "task_schedule.view",
  "/super-admin/manageLeave": "leave.view",
  "/super-admin/reports": "reports.view",
  "/super-admin/settings/roles": "settings_roles.view",
};

export default function isAuth(
  Component,
  roles = ["admin", "super", "super developer", "user", "employee"],
) {
  return function ProtectedRoute(props) {
    const router = useRouter();
    const pathname = usePathname();
    const loggedUser = useSelector((state) => state.user.user);
    const auth = useAuth();
    const clearSession = useClearSession();

    //! Role Validation
    useEffect(() => {
      const userRoleLower = loggedUser?.userRole?.toLowerCase();
      const allowedRolesLower = roles.map((r) => r.toLowerCase());
      if (!allowedRolesLower.includes(userRoleLower)) {
        console.warn(`[isAuth] Rejecting user with role '${userRoleLower}' for roles [${allowedRolesLower.join(", ")}]. Redirecting to /`);
        router.replace("/"); // Redirect to home if the role is not authorized
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loggedUser, roles, router]);

    //! Token & Permission Validation
    useEffect(() => {
      if (!auth || !loggedUser?.token) {
        clearSession();
        router.replace("/"); // Redirect to login if not authenticated or token is invalid
        return;
      }

      // Check specific route permissions
      if (pathname && loggedUser) {
        // Find if current path exactly matches or starts with one of the restricted paths
        const matchedPath = Object.keys(PATH_PERMISSIONS).find(
          (path) => pathname === path || pathname.startsWith(`${path}/`)
        );

        if (matchedPath) {
          const requiredPermission = PATH_PERMISSIONS[matchedPath];
          const userPermissions = loggedUser.permissions || [];
          const isSuperAdmin =
            loggedUser.userRole === "Super" ||
            loggedUser.userRole === "Super Developer" ||
            loggedUser.userRole?.toLowerCase() === "admin" ||
            userPermissions.includes("super_admin.access");

          // If not super admin and missing specific permission, redirect
          if (!isSuperAdmin && !userPermissions.includes(requiredPermission)) {
            console.warn(`[isAuth] Rejecting user lacking permission '${requiredPermission}' on path '${matchedPath}'. Redirecting to /super-admin`);
            toast.error("You do not have permission to access this page.");
            router.replace("/super-admin"); // Redirect to dashboard fallback
          }
        }
      }
    }, [auth, loggedUser, pathname, clearSession, router]);

    if (!auth || !loggedUser?.token) {
      return null; // Don't render the component if the user is not authenticated
    }

    return <Component {...props} />;
  };
}
