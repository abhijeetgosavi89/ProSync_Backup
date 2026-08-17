import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/authService';
import Role from '../models/roleModel/role.model';

export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  console.log(`🔐 [Auth Middleware] Checking token for ${req.method} ${req.originalUrl} | Token present: ${!!token}`);

  // First verify token and attach basic user
  verifyToken(req, res, async () => {
    // If token valid, fetch dynamic role permissions
    if ((req as any).user) {
      console.log(`🔐 [Auth Middleware] Token valid for user: ${(req as any).user.email}`);
      try {
        const user = (req as any).user;
        // Find role by Name (since userRole is string)
        const roleConfig = await Role.findOne({ name: user.userRole });

        if (roleConfig) {
          (req as any).user.permissions = roleConfig.permissions;
          (req as any).user.clientAccess = roleConfig.clientAccess;
          (req as any).user.isSystemRole = roleConfig.isSystemRole;
        } else {
          // Fallback for legacy static roles (admin, Super) if they don't exist in DB yet
          // or just leave permissions empty/undefined.
          (req as any).user.permissions = [];
        }

        // Fetch assignedClients from Employee model to enforce data isolation
        if (user.userRole === 'Admin' || user.userRole === 'admin') {
          const Employee = require('../models/employeeModel/employee.model').default;
          const dbUser = await Employee.findById(user._id).select('assignedClients');
          if (dbUser && dbUser.assignedClients) {
            (req as any).user.assignedClients = dbUser.assignedClients;
          }
        }
      } catch (error) {
        console.error("Error fetching dynamic role:", error);
      }
    }
    next();
  });
};

// Check if user has specific role or permission
export const authorizeRoles = (...rolesOrPermissions: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).user;
    if (!user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    // Check if user has one of the allowed roles (Legacy check)
    const hasRole = rolesOrPermissions.some(
      (role) => role.toLowerCase() === user.userRole?.toLowerCase()
    );

    // Check if user has specific permission (Dynamic check)
    // We assume the argument could be a permission key like 'dashboard.view'
    // If the user has 'Super' role, they have all permissions implicitly (usually).
    const hasPermission = user.permissions && rolesOrPermissions.some(p => user.permissions.includes(p));

    // Super Admin Bypass
    if (user.userRole === 'Super' || user.userRole === 'Super Developer') {
      next();
      return;
    }

    if (hasRole || hasPermission) {
      next();
      return;
    }

    res.status(403).json({
      message: `Access denied. Requires one of: ${rolesOrPermissions.join(', ')}`
    });
    return;
  };
};