import { Request, Response, NextFunction } from "express";
import logger from "../utils/logger";

/**
 * Roles permitted to use the AI assistant.
 *
 * Deliberately NOT including "Admin"/"admin": the AI has broad, cross-entity
 * read access (employees, worklogs, attendance, leave, salary-adjacent fields),
 * so its audience is narrower than the general admin area.
 *
 * Matched case-insensitively because role strings are inconsistent across the
 * codebase — both "Admin" and "admin" exist in seeded data.
 */
export const AI_ALLOWED_ROLES = ["super", "super developer"];

/**
 * Gate a route to Super / Super Developer only.
 *
 * MUST be applied after `authMiddleware`, which is what populates `req.user`.
 *
 * This is the actual access control for the assistant. Hiding the mascot in the
 * frontend and passing a role array to `isAuth` are presentation concerns — any
 * authenticated user can still `curl` the endpoint directly, so the guard has to
 * live here.
 */
export const requireSuperRole = (req: Request, res: Response, next: NextFunction): void => {
  const user = (req as any).user;

  if (!user) {
    // authMiddleware should already have rejected this, but never assume
    // ordering holds after a future refactor.
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const role = String(user.userRole || "").toLowerCase();

  if (!AI_ALLOWED_ROLES.includes(role)) {
    logger.warn(
      `[requireSuperRole] Denied ${req.method} ${req.originalUrl} for user ${user.email || user._id} (role: ${user.userRole || "none"})`
    );
    res.status(403).json({
      message: "The AI assistant is available to Super administrators only.",
      code: "AI_FORBIDDEN",
    });
    return;
  }

  next();
};

/** Same rule, reusable outside Express (services, cron, socket handlers). */
export const isAiAllowedRole = (userRole?: string): boolean =>
  AI_ALLOWED_ROLES.includes(String(userRole || "").toLowerCase());

export default requireSuperRole;
