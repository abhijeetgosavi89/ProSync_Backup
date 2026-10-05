import { Request, Response, NextFunction, RequestHandler } from "express";
import logger from "../utils/logger";

/**
 * Gate a route to an exact list of roles — no implicit bypass.
 *
 * `authorizeRoles` always lets Super / Super Developer through, which is right
 * for most admin areas but wrong when a feature belongs to one role only
 * (e.g. Inventory is Super Developer only, so plain "Super" must get a 403).
 *
 * Matched case-insensitively because role strings are inconsistent across the
 * codebase. MUST be applied after `authMiddleware`.
 */
export const requireExactRoles = (...roles: string[]): RequestHandler => {
    const allowed = roles.map((r) => r.toLowerCase());

    return (req: Request, res: Response, next: NextFunction): void => {
        const user = (req as any).user;
        if (!user) {
            res.status(401).json({ success: false, message: "Authentication required." });
            return;
        }

        const role = String(user.userRole || "").toLowerCase();
        if (!allowed.includes(role)) {
            logger.warn(
                `[requireExactRoles] Denied ${req.method} ${req.originalUrl} for user ${user.email || user._id} (role: ${user.userRole || "none"})`
            );
            res.status(403).json({
                success: false,
                message: "You do not have access to this area.",
                code: "FORBIDDEN",
            });
            return;
        }

        next();
    };
};

export const hasExactRole = (userRole: string | undefined, ...roles: string[]): boolean =>
    roles.map((r) => r.toLowerCase()).includes(String(userRole || "").toLowerCase());

export default requireExactRoles;
