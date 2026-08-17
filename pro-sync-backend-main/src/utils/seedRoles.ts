import Role from "../models/roleModel/role.model";
import Employee from "../models/employeeModel/employee.model";

const ALL_MODULES = [
    "dashboard", "employee", "client", "project", "task_schedule", "leave", "reports",
    "settings", "error", "system_status", "coordinator", "notifications", "vacancy",
    "theme", "configurations", "client_analytics", "teams", "designations", "work_types",
    "order_types", "task_types", "contribution_points", "email_digest", "activity_monitor",
    "error_categories", "error_reports", "quality", "calculations", "ai_bot", "helpdesk",
    "settings_roles", "appearance", "profile", "analytics"
];

// ─── Permission Sets ───────────────────────────────────────────────────────────

const getFullPermissions = () => {
    return ALL_MODULES.flatMap(module => [
        `${module}.view`, `${module}.create`, `${module}.edit`, `${module}.delete`,
        `${module}.export`, `${module}.approve`, `${module}.resolve`, `${module}.manage`, `${module}.send`
    ]);
};

const getEmployeePermissions = () => [
    "dashboard.view",
    "task_schedule.view",
    "leave.view",
    "leave.apply",
    "project.view",
    "notifications.view",
    "profile.view",
    "profile.edit",
];

/**
 * Admin permissions — scoped to assigned clients only.
 * Can view and manage client, project, tasks, reports, and analytics
 * for the specific clients assigned to them. No system-level access.
 */
const getAdminPermissions = () => [
    // Dashboard
    "dashboard.view",
    // Client management (their assigned clients only — enforced in middleware)
    "client.view",
    "client.create",
    "client.edit",
    // Projects within assigned clients
    "project.view",
    "project.create",
    "project.edit",
    // Task schedule within assigned clients
    "task_schedule.view",
    "task_schedule.create",
    "task_schedule.edit",
    "task_schedule.export",
    // Reports for assigned clients
    "reports.view",
    "reports.export",
    // Client analytics
    "client_analytics.view",
    // Notifications
    "notifications.view",
    "notifications.send",
    // Own profile
    "profile.view",
    "profile.edit",
    // People management (view only)
    "employee.view",
    "employee.export",
    // Quality view
    "quality.view",
    // Leave visibility
    "leave.view",
    "leave.apply", // Admin can also apply leaves
];

// ─── Seed Function ─────────────────────────────────────────────────────────────

export const seedSystemRoles = async () => {
    try {
        console.log("🔍 [Role Seeder] Synchronizing System Roles...");

        // 1. Rename 'Client Admin' users/role to 'Admin' if it exists
        try {
            const clientAdminRole = await Role.findOne({ name: 'Client Admin' });
            if (clientAdminRole) {
                console.log("🔄 [Role Seeder] Found 'Client Admin' role. Migrating users and cleaning up...");
                
                // Check if 'Admin' already exists
                const existingAdmin = await Role.findOne({ name: 'Admin' });
                
                if (existingAdmin) {
                    // Just migrate users and delete the old role
                    await Employee.updateMany(
                        { userRole: 'Client Admin' },
                        { $set: { userRole: 'Admin' } }
                    );
                    await Role.deleteOne({ _id: clientAdminRole._id });
                    console.log("✅ [Role Seeder] 'Admin' role already exists. Migrated users and deleted 'Client Admin' role.");
                } else {
                    // Rename the role itself
                    clientAdminRole.name = 'Admin';
                    clientAdminRole.description = "Client-scoped administrator. Manages projects, tasks, and reports only for assigned clients.";
                    clientAdminRole.permissions = getAdminPermissions();
                    clientAdminRole.clientAccess = { accessType: "SPECIFIC", canCreate: false, specificClientIds: [] } as any;
                    clientAdminRole.isSystemRole = true;
                    await clientAdminRole.save();

                    // Migrate users
                    const updateResult = await Employee.updateMany(
                        { userRole: 'Client Admin' },
                        { $set: { userRole: 'Admin' } }
                    );
                    console.log(`✅ [Role Seeder] Migrated ${updateResult.modifiedCount} users from 'Client Admin' to 'Admin'`);
                }
            }
        } catch (err) {
            console.error("❌ [Role Seeder] Error migrating 'Client Admin' to 'Admin':", err);
        }

        const rolesToSeed = [
            {
                name: "Super",
                description: "Super Administrator with full access",
                permissions: getFullPermissions(),
                isSystemRole: true,
                clientAccess: { accessType: "ALL", canCreate: true, specificClientIds: [] }
            },
            {
                name: "Admin",
                description: "Client-scoped administrator. Manages projects, tasks, and reports only for assigned clients.",
                permissions: getAdminPermissions(),
                isSystemRole: true,
                clientAccess: { accessType: "SPECIFIC", canCreate: false, specificClientIds: [] }
            },
            {
                name: "Employee",
                description: "Standard User",
                permissions: getEmployeePermissions(),
                isSystemRole: true,
                clientAccess: { accessType: "ALL", canCreate: false, specificClientIds: [] }
            }
        ];

        for (const roleData of rolesToSeed) {
            // Find by exact name (case-insensitive)
            let existing = await Role.findOne({ name: { $regex: new RegExp(`^${roleData.name}$`, 'i') } });

            if (!existing) {
                await Role.create(roleData);
                console.log(`✅ [Role Seeder] Created system role: ${roleData.name}`);
            } else {
                // Ensure name is exactly as defined (correct casing)
                if (existing.name !== roleData.name) {
                    existing.name = roleData.name;
                }

                // Force update system roles to ensure consistency
                existing.isSystemRole = true;
                existing.description = roleData.description;
                existing.permissions = roleData.permissions;
                existing.clientAccess = roleData.clientAccess as any;
                
                await existing.save();
                console.log(`🔄 [Role Seeder] Updated system role: ${roleData.name}`);
            }
        }

        // Cleanup any duplicate broad Admin roles that might be hanging around
        // (e.g. if there was a lowercase 'admin' and uppercase 'Admin' role)
        const allAdmins = await Role.find({ name: { $regex: /^Admin$/i } });
        if (allAdmins.length > 1) {
            console.log("🧹 [Role Seeder] Cleaning up duplicate Admin roles...");
            // Keep the first one, delete others
            const mainAdmin = allAdmins[0];
            for (let i = 1; i < allAdmins.length; i++) {
                await Role.deleteOne({ _id: allAdmins[i]._id });
            }
        }

        console.log("✅ [Role Seeder] System Roles synchronization complete.");

    } catch (error) {
        console.error("❌ [Role Seeder] Critical error during seeding:", error);
    }
};
