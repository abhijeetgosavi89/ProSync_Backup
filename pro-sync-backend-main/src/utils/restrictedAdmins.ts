import { Request, Response, NextFunction } from "express";

/**
 * Sensitive switches (remove / change a QuickBase link, disable a team, disable an error) are limited to named people.
 * Defaults: Nitin Chalke and Abhijeet Gosavi. Override with RESTRICTED_ADMIN_EMAILS (comma-separated) in the backend .env.
 * Keep step-track-main/app/utilities/restrictedAdmins.js in step with this list.
 */
const DEFAULT_EMAILS = ["nitin.chalke@stepron.com", "it@stepron.com"];

export const restrictedAdminEmails = (): string[] => {
    const fromEnv = (process.env.RESTRICTED_ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    return fromEnv.length ? fromEnv : DEFAULT_EMAILS;
};

export const isRestrictedAdmin = (user: any): boolean => !!user?.email && restrictedAdminEmails().includes(String(user.email).trim().toLowerCase());

export const requireRestrictedAdmin = (req: Request, res: Response, next: NextFunction): void => {
    if (isRestrictedAdmin((req as any).user)) {
        next();
        return;
    }
    res.status(403).json({ success: false, message: "Only Nitin Chalke or Abhijeet Gosavi can do this." });
};
