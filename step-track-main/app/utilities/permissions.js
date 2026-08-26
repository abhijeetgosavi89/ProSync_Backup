// utils/permissions.js
// ═══════════════════════════════════════════════════════════════════════════════
// COMPREHENSIVE PERMISSION CHECKING UTILITY
// ═══════════════════════════════════════════════════════════════════════════════
// 
// Permission Key Format: {module}.{action}
// Examples: dashboard.view, employee.create, task_schedule.assign
//
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Module key mapping from frontend routes/names to backend permission keys
 */
const MODULE_KEY_MAP = {
  // Core
  'dashboard': 'dashboard',
  'profile': 'profile',
  'analytics': 'analytics',

  // People Management
  'employee': 'employee',
  'employees': 'employee',
  'teams': 'teams',
  'designations': 'designations',
  'coordinator': 'coordinator',
  'coordinators': 'coordinator',

  // Work Management
  'client': 'client',
  'clients': 'client',
  'project': 'project',
  'projects': 'project',
  'task_schedule': 'task_schedule',
  'taskSchedule': 'task_schedule',
  'taskScheduleV2': 'task_schedule',
  'tasks': 'task_schedule',
  'error': 'error',
  'errors': 'error',
  'error-management': 'error',

  // Leave & Attendance
  'leave': 'leave',
  'leaves': 'leave',
  'manageLeave': 'leave',
  'activity_monitor': 'activity_monitor',
  'activity-monitor': 'activity_monitor',

  // Reports & Analytics
  'reports': 'reports',
  'client_analytics': 'client_analytics',
  'client-analytics': 'client_analytics',

  // Administration
  'settings': 'settings_roles',
  'settings_roles': 'settings_roles',
  'roles': 'settings_roles',
  'system_status': 'system_status',
  'system-status': 'system_status',
  'notifications': 'notifications',
  'notifications-manager': 'notifications',
  'appearance': 'appearance',

  // Configuration
  'work_types': 'work_types',
  'work-types': 'work_types',
  'order_types': 'order_types',
  'order-types': 'order_types',
  'task_types': 'task_types',
  'task-types': 'task_types',
  'email_digest': 'email_digest',
  'email-digest': 'email_digest',
  'contribution_points': 'contribution_points',
  'contribution-points': 'contribution_points',
  'vacancy': 'vacancy',
  'vacancies': 'vacancy',
  'vaccancy': 'vacancy',
  'theme': 'appearance',
  'theme-generator': 'appearance',

  // Legacy mappings
  'live-tasks': 'task_schedule',
  'development-tasks': 'task_schedule',
  'training-tasks': 'task_schedule',
  'training-projects': 'project',
  'work-logs': 'task_schedule',
};

/**
 * Action type mapping for different permission checks
 */
const ACTION_MAP = {
  'view': ['view', 'view_details', 'view_analytics', 'view_all', 'view_own', 'view_team', 'view_company', 'view_history', 'view_salary', 'view_balance', 'view_calendar', 'view_logs', 'view_errors', 'view_performance', 'view_health', 'view_productivity', 'view_leave', 'view_project', 'view_applications', 'view_projects', 'view_metrics', 'view_activity', 'view_timeline'],
  'add': ['create', 'apply', 'send', 'generate', 'send_test'],
  'edit': ['edit', 'resolve', 'approve', 'manage', 'access', 'configure', 'manage_salary', 'manage_balance', 'manage_members', 'manage_settings', 'manage_templates', 'manage_branding', 'manage_leaderboard', 'manage_team', 'manage_cache', 'manage_notifications', 'assign', 'assign_projects', 'assign_clients', 'assign_lead', 'change_status', 'add_notes', 'bulk_operations', 'archive', 'cancel', 'run_diagnostics', 'change_password', 'change_theme', 'schedule'],
  'delete': ['delete'],
  'export': ['export']
};

/**
 * Super admin roles that have full access
 */
const SUPER_ROLES = ['Super', 'Super Developer', 'Super Admin'];

/**
 * Email whitelist for completed-task edit/delete (legacy, in addition to super roles)
 */
export const COMPLETED_TASK_EMAIL_WHITELIST = [
  'nitin.chalke@stepron.com',
  'it@stepron.com',
];

/**
 * Whether the user may edit or delete completed/delivered tasks.
 * Restricted to two accounts only — all roles (including Super) are excluded otherwise.
 */
export const canManageCompletedTasks = (user) => {
  if (!user) return false;
  return COMPLETED_TASK_EMAIL_WHITELIST.includes((user.email || '').toLowerCase().trim());
};

/**
 * Get permission object for a user/role on a specific module
 * 
 * @param {Object|string} userOrRole - User object with permissions array OR role string (legacy)
 * @param {string} module - Module name (e.g., 'employee', 'clients', 'dashboard')
 * @returns {Object} Permission object with canView, canEdit, canDelete, canAdd, canExport
 */
export const getPermissions = (userOrRole, module = "default") => {
  // ═══════════════════════════════════════════════════════════════
  // DYNAMIC PERMISSIONS (User Object)
  // ═══════════════════════════════════════════════════════════════
  if (typeof userOrRole === 'object' && userOrRole !== null) {
    const user = userOrRole;

    // Super Admins always have full access
    if (SUPER_ROLES.includes(user.userRole)) {
      return {
        canView: true,
        canEdit: true,
        canDelete: true,
        canAdd: true,
        canExport: true,
        userRole: user.userRole,
        module,
        permissions: {},
        isSuperAdmin: true
      };
    }

    const permissions = user.permissions || [];
    const permKey = MODULE_KEY_MAP[module] || module;

    // Check permissions using action mappings
    let canView = ACTION_MAP.view.some(action => permissions.includes(`${permKey}.${action}`));
    let canAdd = ACTION_MAP.add.some(action => permissions.includes(`${permKey}.${action}`));
    let canEdit = ACTION_MAP.edit.some(action => permissions.includes(`${permKey}.${action}`));
    let canDelete = ACTION_MAP.delete.some(action => permissions.includes(`${permKey}.${action}`));
    let canExport = ACTION_MAP.export.some(action => permissions.includes(`${permKey}.${action}`));

    // Special Case: Client Creation (using Data Scope)
    if ((module === 'clients' || module === 'client') && user.clientAccess) {
      canAdd = user.clientAccess.canCreate;
    }

    return {
      canView,
      canEdit,
      canDelete,
      canAdd,
      canExport,
      userRole: user.userRole,
      module,
      permissions: {},
      isSuperAdmin: false
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // LEGACY STRING ROLE SUPPORT
  // ═══════════════════════════════════════════════════════════════
  const userRole = userOrRole;

  // Super roles get full access
  if (SUPER_ROLES.includes(userRole)) {
    return {
      canView: true,
      canEdit: true,
      canDelete: true,
      canAdd: true,
      canExport: true,
      userRole,
      module,
      permissions: {},
      isSuperAdmin: true
    };
  }

  const modulePermissions = {
    employee: {
      Admin: { view: true, edit: true, delete: false, add: true },
      Manager: { view: true, edit: true, delete: false, add: false },
      employee: { view: true, edit: false, delete: false, add: false },
      Guest: { view: false, edit: false, delete: false, add: false },
    },
    clients: {
      Admin: { view: true, edit: true, delete: false, add: false },
      Manager: { view: true, edit: true, delete: false, add: false },
      employee: { view: true, edit: false, delete: false, add: false },
      Guest: { view: false, edit: false, delete: false, add: false },
    },
    projects: {
      Admin: { view: true, edit: true, delete: false, add: true },
      Manager: { view: true, edit: true, delete: false, add: true },
      employee: { view: true, edit: false, delete: false, add: false },
      Guest: { view: false, edit: false, delete: false, add: false },
    },
    leaves: {
      Admin: { view: true, edit: true, delete: false, add: true },
      Manager: { view: true, edit: false, delete: false, add: true },
      employee: { view: true, edit: false, delete: false, add: true },
      Guest: { view: false, edit: false, delete: false, add: false },
    },
    default: {
      Admin: { view: true, edit: true, delete: false, add: true },
      Manager: { view: true, edit: false, delete: false, add: false },
      employee: { view: true, edit: false, delete: false, add: false },
      Guest: { view: false, edit: false, delete: false, add: false },
    },
  };

  const modulePerms = modulePermissions[module] || modulePermissions.default;
  const rolePerms = modulePerms[userRole] || modulePerms.Guest;

  return {
    canView: rolePerms.view,
    canEdit: rolePerms.edit,
    canDelete: rolePerms.delete,
    canAdd: rolePerms.add,
    canExport: rolePerms.view,
    userRole,
    module,
    permissions: rolePerms,
    isSuperAdmin: false
  };
};

/**
 * Check if user has a specific permission
 * 
 * @param {Object|string} userOrRole - User object or role string
 * @param {string} module - Module name
 * @param {string} action - Action to check (view, edit, delete, add, export)
 * @returns {boolean}
 */
export const hasPermission = (userOrRole, module, action) => {
  const perms = getPermissions(userOrRole, module);

  switch (action.toLowerCase()) {
    case "view": return perms.canView;
    case "edit": return perms.canEdit;
    case "delete": return perms.canDelete;
    case "add": case "create": return perms.canAdd;
    case "export": return perms.canExport;
    default: return false;
  }
};

/**
 * Check if user has a specific exact permission key
 * 
 * @param {Object} user - User object with permissions array
 * @param {string} permissionKey - Exact permission key (e.g., 'employee.view_salary')
 * @returns {boolean}
 */
export const hasExactPermission = (user, permissionKey) => {
  if (!user) return false;
  if (SUPER_ROLES.includes(user.userRole)) return true;
  return (user.permissions || []).includes(permissionKey);
};

/**
 * Get all permissions for a user across all modules
 * 
 * @param {Object|string} userOrRole - User object or role string
 * @returns {Object} Object with module permissions
 */
export const getAllUserPermissions = (userOrRole) => {
  const modules = Object.keys(MODULE_KEY_MAP);
  const result = {};

  modules.forEach(module => {
    result[module] = getPermissions(userOrRole, module);
  });

  return result;
};

/**
 * Check if user can access a specific menu item based on permissions
 * 
 * @param {Object} user - User object
 * @param {string} menuKey - Menu item key (matches module key)
 * @returns {boolean}
 */
export const canAccessMenu = (user, menuKey) => {
  // Super admins can access everything
  if (SUPER_ROLES.includes(user?.userRole)) return true;

  // Check if user has view permission for the module
  const perms = getPermissions(user, menuKey);
  return perms.canView;
};

/**
 * Filter sidebar menu items based on user permissions
 * 
 * @param {Array} menuItems - Array of menu items with 'key' or 'href' property
 * @param {Object} user - User object
 * @returns {Array} Filtered menu items
 */
export const filterMenuByPermissions = (menuItems, user) => {
  if (!user) return [];
  if (SUPER_ROLES.includes(user.userRole)) return menuItems;

  return menuItems.filter(item => {
    const key = item.key || item.href || item.name?.toLowerCase();
    return canAccessMenu(user, key);
  });
};

/**
 * Get permission summary for display
 * 
 * @param {Object} user - User object
 * @returns {Object} Summary with counts
 */
export const getPermissionSummary = (user) => {
  const permissions = user?.permissions || [];

  if (SUPER_ROLES.includes(user?.userRole)) {
    return {
      total: 'All',
      isSuperAdmin: true,
      permissions: []
    };
  }

  // Group by module
  const byModule = {};
  permissions.forEach(perm => {
    const [module, action] = perm.split('.');
    if (!byModule[module]) byModule[module] = [];
    byModule[module].push(action);
  });

  return {
    total: permissions.length,
    isSuperAdmin: false,
    byModule,
    permissions
  };
};

/**
 * Roles permitted to use the AI assistant.
 *
 * Mirrors AI_ALLOWED_ROLES in the backend's middleware/requireSuperRole.ts.
 * Deliberately excludes "Admin": the assistant reads across employees,
 * worklogs, attendance and leave, so its audience is narrower than the admin
 * area generally.
 *
 * This is a PRESENTATION check only — it stops the mascot mounting and stops
 * pointless /ai/* polling for other roles. The actual access control is
 * requireSuperRole on the backend routes; anyone can call those directly.
 */
export const AI_ALLOWED_ROLES = ["super", "super developer"];

export const canUseAiAssistant = (user) =>
  AI_ALLOWED_ROLES.includes(String(user?.userRole || "").toLowerCase());
