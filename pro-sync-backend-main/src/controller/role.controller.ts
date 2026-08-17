import { Request, Response } from "express";
import Role from "../models/roleModel/role.model";
import Employee from "../models/employeeModel/employee.model";

// ✅ Create Role
export const createRole = async (req: Request, res: Response): Promise<void> => {
    try {
        const { name, description, permissions, clientAccess, createdBy } = req.body;

        const existingRole = await Role.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
        if (existingRole) {
            res.status(400).json({ success: false, message: "Role name already exists" });
            return;
        }

        const newRole = new Role({
            name,
            description,
            permissions,
            clientAccess,
            createdBy,
            isSystemRole: false
        });

        await newRole.save();

        res.status(201).json({
            success: true,
            message: "Role created successfully",
            data: newRole,
        });
    } catch (error: any) {
        console.error("Error creating role:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Get All Roles with User Count
export const getAllRoles = async (req: Request, res: Response): Promise<void> => {
    try {
        const roles = await Role.aggregate([
            {
                $lookup: {
                    from: "users",
                    let: { roleName: "$name" },
                    pipeline: [
                        { $match: { $expr: { $eq: ["$userRole", "$$roleName"] }, isDeleted: false } }
                    ],
                    as: "users"
                }
            },
            {
                $addFields: {
                    usersCount: { $size: "$users" }
                }
            },
            {
                $project: {
                    users: {
                        _id: 1,
                        firstName: 1,
                        lastName: 1,
                        email: 1
                    },
                    name: 1,
                    description: 1,
                    permissions: 1,
                    clientAccess: 1,
                    isSystemRole: 1,
                    createdAt: 1,
                    usersCount: 1
                }
            },
            { $sort: { createdAt: -1 } }
        ]);

        res.status(200).json({ success: true, data: roles });
    } catch (error: any) {
        console.error("Error fetching roles:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Update Role
// System roles (Admin, Super, Employee) cannot be RENAMED,
// but Super Admin / Super Developer CAN edit their permissions and description
// through the Roles & Permissions UI.
export const updateRole = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id, name, description, permissions, clientAccess, updatedBy } = req.body;

        const role = await Role.findById(id);
        if (!role) {
            res.status(404).json({ success: false, message: "Role not found" });
            return;
        }

        // ─── Block renaming system roles (anyone) ────────────────────────────
        if (role.isSystemRole && name && name !== role.name) {
            res.status(403).json({
                success: false,
                message: `Cannot rename system role '${role.name}'. You can edit its permissions and description.`
            });
            return;
        }

        // ─── Block renaming custom roles to existing names ───────────────────
        if (name && name !== role.name) {
            const existing = await Role.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
            if (existing) {
                res.status(400).json({ success: false, message: "Role name already exists" });
                return;
            }
        }

        // ─── Check requester role for system role permission edits ───────────
        const requester = (req as any).user;
        const allowedToEditSystemRole = requester &&
            ['Super', 'Super Developer'].some(r => r.toLowerCase() === requester.userRole?.toLowerCase());

        if (role.isSystemRole && permissions && !allowedToEditSystemRole) {
            res.status(403).json({
                success: false,
                message: "Only Super Admin or Super Developer can edit system role permissions."
            });
            return;
        }

        // Apply updates
        if (!role.isSystemRole) {
            role.name = name || role.name; // custom roles can be renamed
        }
        role.description = description !== undefined ? description : role.description;
        role.permissions = permissions || role.permissions;
        role.clientAccess = clientAccess || role.clientAccess;
        (role as any).updatedBy = updatedBy;

        await role.save();

        res.status(200).json({
            success: true,
            message: "Role updated successfully",
            data: role,
        });
    } catch (error: any) {
        console.error("Error updating role:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Delete Role
export const deleteRole = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.body;

        const role = await Role.findById(id);
        if (!role) {
            res.status(404).json({ success: false, message: "Role not found" });
            return;
        }

        if (role.isSystemRole) {
            res.status(403).json({ success: false, message: "Cannot delete system roles" });
            return;
        }

        const usersWithRole = await Employee.countDocuments({ userRole: role.name, isDeleted: false });
        if (usersWithRole > 0) {
            res.status(400).json({ success: false, message: `Cannot delete role. Assigned to ${usersWithRole} active users.` });
            return;
        }

        await Role.findByIdAndDelete(id);

        res.status(200).json({
            success: true,
            message: "Role deleted successfully",
        });
    } catch (error: any) {
        console.error("Error deleting role:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Get Available Permissions - COMPREHENSIVE MODULE LIST
export const getSystemPermissions = (req: Request, res: Response): void => {
    /**
     * COMPREHENSIVE PERMISSION SYSTEM
     * ================================
     * Categories organize permissions into logical groups
     * Each module has specific actions that can be granted/denied
     * 
     * Permission Key Format: {module}.{action}
     * Example: dashboard.view, employee.create, task_schedule.assign
     */

    const permissionCategories = [
        // ═══════════════════════════════════════════════════════════════
        // 🏠 CORE - Essential pages every user interacts with
        // ═══════════════════════════════════════════════════════════════
        {
            category: "Core",
            icon: "🏠",
            description: "Essential dashboard and profile features",
            modules: [
                {
                    name: "Dashboard",
                    key: "dashboard",
                    icon: "📊",
                    description: "Main landing page with overview widgets",
                    actions: [
                        { label: "View Dashboard", value: "view", description: "Access the main dashboard" },
                        { label: "View Analytics Widgets", value: "view_analytics", description: "See charts and statistics" },
                        { label: "View Performance Metrics", value: "view_metrics", description: "See KPIs and performance data" },
                        { label: "View Recent Activity", value: "view_activity", description: "See team activity feed" }
                    ]
                },
                {
                    name: "Profile",
                    key: "profile",
                    icon: "👤",
                    description: "User profile management",
                    actions: [
                        { label: "View Own Profile", value: "view", description: "View personal information" },
                        { label: "Edit Own Profile", value: "edit", description: "Update personal details" },
                        { label: "Change Password", value: "change_password", description: "Update login credentials" },
                        { label: "Manage Notifications", value: "manage_notifications", description: "Configure notification preferences" }
                    ]
                },
                {
                    name: "Analytics",
                    key: "analytics",
                    icon: "📈",
                    description: "Advanced analytics and insights",
                    actions: [
                        { label: "View Analytics", value: "view", description: "Access analytics dashboard" },
                        { label: "View Team Analytics", value: "view_team", description: "See team-level insights" },
                        { label: "View Company Analytics", value: "view_company", description: "See organization-wide data" },
                        { label: "Export Analytics", value: "export", description: "Download analytics reports" }
                    ]
                }
            ]
        },

        // ═══════════════════════════════════════════════════════════════
        // 👥 PEOPLE MANAGEMENT - Users, teams, and organizational structure
        // ═══════════════════════════════════════════════════════════════
        {
            category: "People Management",
            icon: "👥",
            description: "Manage employees, teams, and organizational structure",
            modules: [
                {
                    name: "Employee Management",
                    key: "employee",
                    icon: "👨‍💼",
                    description: "Manage employee records and information",
                    actions: [
                        { label: "View Employee List", value: "view", description: "See list of employees" },
                        { label: "View Employee Details", value: "view_details", description: "See full employee profiles" },
                        { label: "Create Employee", value: "create", description: "Add new employees" },
                        { label: "Edit Employee", value: "edit", description: "Modify employee details" },
                        { label: "Delete Employee", value: "delete", description: "Remove employees" },
                        { label: "View Salary Info", value: "view_salary", description: "Access salary information" },
                        { label: "Manage Salary", value: "manage_salary", description: "Edit salary details" },
                        { label: "View Work History", value: "view_history", description: "See employee work history" },
                        { label: "Assign to Projects", value: "assign_projects", description: "Assign employees to projects" }
                    ]
                },
                {
                    name: "Teams",
                    key: "teams",
                    icon: "👨‍👩‍👧‍👦",
                    description: "Team creation and management",
                    actions: [
                        { label: "View Teams", value: "view", description: "See list of teams" },
                        { label: "Create Team", value: "create", description: "Create new teams" },
                        { label: "Edit Team", value: "edit", description: "Modify team details" },
                        { label: "Delete Team", value: "delete", description: "Remove teams" },
                        { label: "Manage Members", value: "manage_members", description: "Add/remove team members" },
                        { label: "Assign Team Lead", value: "assign_lead", description: "Set team leaders" }
                    ]
                },
                {
                    name: "Designations",
                    key: "designations",
                    icon: "🏷️",
                    description: "Job titles and designations",
                    actions: [
                        { label: "View Designations", value: "view", description: "See list of designations" },
                        { label: "Create Designation", value: "create", description: "Add new designations" },
                        { label: "Edit Designation", value: "edit", description: "Modify designation details" },
                        { label: "Delete Designation", value: "delete", description: "Remove designations" }
                    ]
                },
                {
                    name: "Coordinators",
                    key: "coordinator",
                    icon: "🎯",
                    description: "Client coordinators management",
                    actions: [
                        { label: "View Coordinators", value: "view", description: "See list of coordinators" },
                        { label: "Create Coordinator", value: "create", description: "Add new coordinators" },
                        { label: "Edit Coordinator", value: "edit", description: "Modify coordinator details" },
                        { label: "Delete Coordinator", value: "delete", description: "Remove coordinators" },
                        { label: "Assign to Clients", value: "assign_clients", description: "Link coordinators to clients" }
                    ]
                }
            ]
        },

        // ═══════════════════════════════════════════════════════════════
        // 💼 WORK MANAGEMENT - Projects, tasks, and work tracking
        // ═══════════════════════════════════════════════════════════════
        {
            category: "Work Management",
            icon: "💼",
            description: "Projects, tasks, and work tracking",
            modules: [
                {
                    name: "Client Management",
                    key: "client",
                    icon: "🏢",
                    description: "Client accounts and relationships",
                    actions: [
                        { label: "View Client List", value: "view", description: "See list of clients" },
                        { label: "View Client Details", value: "view_details", description: "See full client profiles" },
                        { label: "Create Client", value: "create", description: "Add new clients" },
                        { label: "Edit Client", value: "edit", description: "Modify client details" },
                        { label: "Delete Client", value: "delete", description: "Remove clients" },
                        { label: "View Client Projects", value: "view_projects", description: "See client's projects" },
                        { label: "View Client Analytics", value: "view_analytics", description: "See client performance data" },
                        { label: "Manage Client Settings", value: "manage_settings", description: "Configure client preferences" }
                    ]
                },
                {
                    name: "Project Management",
                    key: "project",
                    icon: "📁",
                    description: "Project creation and management",
                    actions: [
                        { label: "View Projects", value: "view", description: "See list of projects" },
                        { label: "View Project Details", value: "view_details", description: "See full project information" },
                        { label: "Create Project", value: "create", description: "Add new projects" },
                        { label: "Edit Project", value: "edit", description: "Modify project details" },
                        { label: "Delete Project", value: "delete", description: "Remove projects" },
                        { label: "Archive Project", value: "archive", description: "Archive completed projects" },
                        { label: "Manage Project Team", value: "manage_team", description: "Assign team to project" },
                        { label: "View Project Timeline", value: "view_timeline", description: "See project schedule" }
                    ]
                },
                {
                    name: "Task Schedule",
                    key: "task_schedule",
                    icon: "📅",
                    description: "Task creation, assignment, and scheduling",
                    actions: [
                        { label: "View Task Schedule", value: "view", description: "See task calendar" },
                        { label: "View All Tasks", value: "view_all", description: "See all team tasks" },
                        { label: "View Own Tasks", value: "view_own", description: "See personal tasks only" },
                        { label: "Create Task", value: "create", description: "Add new tasks" },
                        { label: "Edit Task", value: "edit", description: "Modify task details" },
                        { label: "Delete Task", value: "delete", description: "Remove tasks" },
                        { label: "Assign Task", value: "assign", description: "Assign tasks to employees" },
                        { label: "Change Task Status", value: "change_status", description: "Update task progress" },
                        { label: "Add Task Notes", value: "add_notes", description: "Add comments to tasks" },
                        { label: "View Task History", value: "view_history", description: "See task change log" },
                        { label: "Bulk Operations", value: "bulk_operations", description: "Perform bulk task actions" }
                    ]
                },
                {
                    name: "Error Management",
                    key: "error",
                    icon: "⚠️",
                    description: "QA errors and issue tracking",
                    actions: [
                        { label: "View Errors", value: "view", description: "See error list" },
                        { label: "View Error Details", value: "view_details", description: "See full error information" },
                        { label: "Create Error Report", value: "create", description: "Log new errors" },
                        { label: "Edit Error", value: "edit", description: "Modify error details" },
                        { label: "Resolve Error", value: "resolve", description: "Mark errors as fixed" },
                        { label: "Assign Error", value: "assign", description: "Assign errors to employees" },
                        { label: "Delete Error", value: "delete", description: "Remove error records" },
                        { label: "View Error Analytics", value: "view_analytics", description: "See error statistics" }
                    ]
                },
                {
                    name: "Error Categories",
                    key: "error_categories",
                    icon: "📋",
                    description: "Manage error classification categories",
                    actions: [
                        { label: "View Categories", value: "view", description: "See error categories" },
                        { label: "Create Category", value: "create", description: "Add new categories" },
                        { label: "Edit Category", value: "edit", description: "Modify category details" },
                        { label: "Delete Category", value: "delete", description: "Remove categories" }
                    ]
                },
                {
                    name: "Error Reports",
                    key: "error_reports",
                    icon: "📊",
                    description: "Error analytics and reporting",
                    actions: [
                        { label: "View Error Reports", value: "view", description: "Access error reports" },
                        { label: "Generate Reports", value: "generate", description: "Create error reports" },
                        { label: "Export Reports", value: "export", description: "Download error data" },
                        { label: "View Trends", value: "view_trends", description: "See error trends over time" }
                    ]
                },
                {
                    name: "Quality Hub",
                    key: "quality",
                    icon: "🔍",
                    description: "Comprehensive quality management dashboard",
                    actions: [
                        { label: "View Quality Hub", value: "view", description: "Access quality dashboard" },
                        { label: "View Quality Analytics", value: "view_analytics", description: "See quality metrics" },
                        { label: "Access AI Chat", value: "access_ai", description: "Use AI quality assistant" },
                        { label: "Export Quality Data", value: "export", description: "Download quality reports" }
                    ]
                }
            ]
        },

        // ═══════════════════════════════════════════════════════════════
        // 🏖️ LEAVE & ATTENDANCE - Time off and attendance management
        // ═══════════════════════════════════════════════════════════════
        {
            category: "Leave & Attendance",
            icon: "🏖️",
            description: "Leave applications and attendance tracking",
            modules: [
                {
                    name: "Leave Management",
                    key: "leave",
                    icon: "📋",
                    description: "Leave applications and approvals",
                    actions: [
                        { label: "View Own Leaves", value: "view", description: "See personal leave history" },
                        { label: "View All Leaves", value: "view_all", description: "See all employee leaves" },
                        { label: "Apply Leave", value: "apply", description: "Submit leave applications" },
                        { label: "Approve/Reject Leave", value: "approve", description: "Process leave requests" },
                        { label: "Cancel Leave", value: "cancel", description: "Cancel approved leaves" },
                        { label: "View Leave Balance", value: "view_balance", description: "See leave quota" },
                        { label: "Manage Leave Balance", value: "manage_balance", description: "Adjust leave quotas" },
                        { label: "View Leave Calendar", value: "view_calendar", description: "See team availability" },
                        { label: "Export Leave Reports", value: "export", description: "Download leave data" }
                    ]
                },
                {
                    name: "Activity Monitor",
                    key: "activity_monitor",
                    icon: "🟢",
                    description: "Real-time online status and activity tracking",
                    actions: [
                        { label: "View Activity Monitor", value: "view", description: "See online status" },
                        { label: "View Activity History", value: "view_history", description: "See login/logout history" },
                        { label: "View Team Activity", value: "view_team", description: "See team presence" },
                        { label: "Export Activity Data", value: "export", description: "Download activity reports" }
                    ]
                }
            ]
        },

        // ═══════════════════════════════════════════════════════════════
        // 📊 REPORTS & ANALYTICS - Data insights and reporting
        // ═══════════════════════════════════════════════════════════════
        {
            category: "Reports & Analytics",
            icon: "📊",
            description: "Reports, analytics, and data exports",
            modules: [
                {
                    name: "Reports",
                    key: "reports",
                    icon: "📑",
                    description: "Generate and view reports",
                    actions: [
                        { label: "View Reports", value: "view", description: "Access reports section" },
                        { label: "Generate Reports", value: "generate", description: "Create new reports" },
                        { label: "Export Reports", value: "export", description: "Download report data" },
                        { label: "View Productivity Report", value: "view_productivity", description: "See productivity metrics" },
                        { label: "View Error Report", value: "view_errors", description: "See error statistics" },
                        { label: "View Leave Report", value: "view_leave", description: "See leave analytics" },
                        { label: "View Project Report", value: "view_project", description: "See project progress" },
                        { label: "Schedule Reports", value: "schedule", description: "Set up automated reports" }
                    ]
                },
                {
                    name: "Client Analytics",
                    key: "client_analytics",
                    icon: "📈",
                    description: "Client-specific performance data",
                    actions: [
                        { label: "View Client Analytics", value: "view", description: "Access client analytics" },
                        { label: "Compare Clients", value: "compare", description: "Compare client performance" },
                        { label: "Export Client Data", value: "export", description: "Download client reports" }
                    ]
                }
            ]
        },

        // ═══════════════════════════════════════════════════════════════
        // ⚙️ ADMINISTRATION - System settings and configuration
        // ═══════════════════════════════════════════════════════════════
        {
            category: "Administration",
            icon: "⚙️",
            description: "System settings and configuration",
            modules: [
                {
                    name: "Role & Permission Management",
                    key: "settings_roles",
                    icon: "🔐",
                    description: "Manage user roles and permissions",
                    actions: [
                        { label: "View Roles", value: "view", description: "See list of roles" },
                        { label: "Create Role", value: "create", description: "Add new roles" },
                        { label: "Edit Role", value: "edit", description: "Modify role permissions" },
                        { label: "Delete Role", value: "delete", description: "Remove roles" },
                        { label: "Assign Role to Users", value: "assign", description: "Assign roles to employees" }
                    ]
                },
                {
                    name: "System Status",
                    key: "system_status",
                    icon: "🖥️",
                    description: "System health and monitoring",
                    actions: [
                        { label: "View System Status", value: "view", description: "See system health" },
                        { label: "View Server Logs", value: "view_logs", description: "Access server logs" },
                        { label: "View Error Logs", value: "view_errors", description: "See system errors" },
                        { label: "View Performance", value: "view_performance", description: "See system metrics" },
                        { label: "Manage Cache", value: "manage_cache", description: "Clear system cache" },
                        { label: "Run Diagnostics", value: "run_diagnostics", description: "Execute system checks" }
                    ]
                },
                {
                    name: "Active Sessions",
                    key: "sessions",
                    icon: "🔑",
                    description: "Monitor and manage user login sessions",
                    actions: [
                        { label: "View Sessions", value: "view", description: "See active user sessions" },
                        { label: "Revoke Session", value: "revoke", description: "Force logout users" }
                    ]
                },
                {
                    name: "Notifications Manager",
                    key: "notifications",
                    icon: "🔔",
                    description: "System notifications and broadcasts",
                    actions: [
                        { label: "View Notifications", value: "view", description: "See notification settings" },
                        { label: "Send Broadcast", value: "send", description: "Send company-wide messages" },
                        { label: "Manage Templates", value: "manage_templates", description: "Edit notification templates" },
                        { label: "View Notification Logs", value: "view_logs", description: "See sent notifications" }
                    ]
                },
                {
                    name: "Appearance Settings",
                    key: "appearance",
                    icon: "🎨",
                    description: "Theme and branding customization",
                    actions: [
                        { label: "Access Theme Generator", value: "access", description: "Use theme generator" },
                        { label: "Change System Theme", value: "change_theme", description: "Modify app appearance" },
                        { label: "Manage Branding", value: "manage_branding", description: "Update logos and colors" }
                    ]
                },
                {
                    name: "Calculations Settings",
                    key: "calculations",
                    icon: "🔢",
                    description: "Configure calculation formulas and rules",
                    actions: [
                        { label: "View Calculations", value: "view", description: "See calculation settings" },
                        { label: "Configure Calculations", value: "configure", description: "Modify calculation rules" },
                        { label: "Reset to Defaults", value: "reset", description: "Reset calculation settings" }
                    ]
                },
                {
                    name: "AI Bot",
                    key: "ai_bot",
                    icon: "🤖",
                    description: "AI assistant configuration",
                    actions: [
                        { label: "Access AI Bot", value: "access", description: "Use AI assistant" },
                        { label: "Configure AI Settings", value: "configure", description: "Modify AI behavior" },
                        { label: "View Chat History", value: "view_history", description: "See AI conversation logs" },
                        { label: "Manage Voice Settings", value: "manage_voice", description: "Configure voice options" }
                    ]
                },
                {
                    name: "Helpdesk",
                    key: "helpdesk",
                    icon: "🎫",
                    description: "Support ticket management",
                    actions: [
                        { label: "View Helpdesk", value: "view", description: "Access helpdesk" },
                        { label: "Create Tickets", value: "create", description: "Submit support tickets" },
                        { label: "Manage Tickets", value: "manage", description: "Handle support requests" },
                        { label: "Configure Helpdesk", value: "configure", description: "Modify helpdesk settings" }
                    ]
                }
            ]
        },

        // ═══════════════════════════════════════════════════════════════
        // 🛠️ CONFIGURATION - Application settings and types
        // ═══════════════════════════════════════════════════════════════
        {
            category: "Configuration",
            icon: "🛠️",
            description: "Application configuration and settings",
            modules: [
                {
                    name: "Work Types",
                    key: "work_types",
                    icon: "🔧",
                    description: "Configure work type categories",
                    actions: [
                        { label: "View Work Types", value: "view", description: "See work types" },
                        { label: "Create Work Type", value: "create", description: "Add new work types" },
                        { label: "Edit Work Type", value: "edit", description: "Modify work types" },
                        { label: "Delete Work Type", value: "delete", description: "Remove work types" }
                    ]
                },
                {
                    name: "Order Types",
                    key: "order_types",
                    icon: "📦",
                    description: "Configure order type categories",
                    actions: [
                        { label: "View Order Types", value: "view", description: "See order types" },
                        { label: "Create Order Type", value: "create", description: "Add new order types" },
                        { label: "Edit Order Type", value: "edit", description: "Modify order types" },
                        { label: "Delete Order Type", value: "delete", description: "Remove order types" }
                    ]
                },
                {
                    name: "Task Types",
                    key: "task_types",
                    icon: "✅",
                    description: "Configure task type categories",
                    actions: [
                        { label: "View Task Types", value: "view", description: "See task types" },
                        { label: "Create Task Type", value: "create", description: "Add new task types" },
                        { label: "Edit Task Type", value: "edit", description: "Modify task types" },
                        { label: "Delete Task Type", value: "delete", description: "Remove task types" }
                    ]
                },
                {
                    name: "Email Digest",
                    key: "email_digest",
                    icon: "📧",
                    description: "Configure email digest settings",
                    actions: [
                        { label: "View Email Digest Settings", value: "view", description: "See email digest config" },
                        { label: "Configure Email Digest", value: "configure", description: "Modify email settings" },
                        { label: "Send Test Email", value: "send_test", description: "Send test digest" }
                    ]
                },
                {
                    name: "Email Integration",
                    key: "email_integration",
                    icon: "📫",
                    description: "Configure inbox processing and synchronization",
                    actions: [
                        { label: "View Email Settings", value: "view", description: "Access email integration setup" },
                        { label: "Configure Integration", value: "configure", description: "Modify connection details" },
                        { label: "Manual Sync", value: "sync", description: "Force fetch new emails" }
                    ]
                },
                {
                    name: "Contribution Points",
                    key: "contribution_points",
                    icon: "⭐",
                    description: "Employee contribution point system",
                    actions: [
                        { label: "View Contribution Points", value: "view", description: "See points system" },
                        { label: "Configure Points", value: "configure", description: "Set point values" },
                        { label: "Manage Leaderboard", value: "manage_leaderboard", description: "Manage rankings" }
                    ]
                },
                {
                    name: "Vacancy Management",
                    key: "vacancy",
                    icon: "📢",
                    description: "Job postings and recruitment",
                    actions: [
                        { label: "View Vacancies", value: "view", description: "See job postings" },
                        { label: "Create Vacancy", value: "create", description: "Post new jobs" },
                        { label: "Edit Vacancy", value: "edit", description: "Modify job postings" },
                        { label: "Delete Vacancy", value: "delete", description: "Remove job postings" },
                        { label: "View Applications", value: "view_applications", description: "See applicants" }
                    ]
                }
            ]
        }
    ];

    res.status(200).json({
        success: true,
        data: permissionCategories,
        totalModules: permissionCategories.reduce((acc, cat) => acc + cat.modules.length, 0),
        totalActions: permissionCategories.reduce((acc, cat) =>
            acc + cat.modules.reduce((modAcc, mod) => modAcc + mod.actions.length, 0), 0
        )
    });
};
