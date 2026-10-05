import { Request, Response, NextFunction, RequestHandler } from "express";
import mongoose from "mongoose";
import InventoryAccess from "../models/inventoryModel/inventoryAccess.model";
import Asset from "../models/inventoryModel/asset.model";
import AssetCategory from "../models/inventoryModel/assetCategory.model";
import { hasExactRole } from "./requireExactRoles";

/**
 * Inventory scope:
 *   Super Developer          → ["it", "admin"]  (everything, incl. licenses)
 *   Admin inventory manager  → ["admin"]        (office assets + consumables)
 *   everyone else            → []               (only /inventory/my/*)
 */

export type Domain = "it" | "admin";
let cache: { ids: Set<string>; at: number } | null = null;

export function clearInventoryAccessCache() {
    cache = null;
}

export async function getInventoryAccessDoc() {
    let doc = await InventoryAccess.findOne({ key: "inventory-access" });
    if (!doc) doc = await InventoryAccess.create({ key: "inventory-access", adminManagers: [] });
    return doc;
}

export async function isAdminInventoryManager(userId?: any): Promise<boolean> {
    if (!userId) return false;
    if (!cache || Date.now() - cache.at > 60_000) {
        const doc = await getInventoryAccessDoc();
        cache = { ids: new Set(doc.adminManagers.map((m) => String(m.employeeId))), at: Date.now() };
    }
    return cache.ids.has(String(userId));
}

export async function inventoryScopeFor(user: any): Promise<Domain[]> {
    if (!user) return [];
    if (hasExactRole(user.userRole, "super developer")) return ["it", "admin"];
    return (await isAdminInventoryManager(user._id)) ? ["admin"] : [];
}

/** Gate for management routes; attaches req.inventoryScope. */
export const requireInventoryAccess: RequestHandler = async (req, res, next) => {
    try {
        const scope = await inventoryScopeFor((req as any).user);
        if (!scope.length) {
            res.status(403).json({ success: false, message: "You do not have access to inventory management.", code: "FORBIDDEN" });
            return;
        }
        (req as any).inventoryScope = scope;
        next();
    } catch (err) {
        next(err);
    }
};

export class DomainForbiddenError extends Error {
    status = 403;
    constructor() {
        super("You don't have access to this part of the inventory.");
    }
}

/** The domain a list request is about (?domain=), defaulting to the first allowed one. */
export function resolveDomain(req: Request): Domain {
    const scope: Domain[] = (req as any).inventoryScope || [];
    const asked = String((req.query as any)?.domain || (req.body as any)?.domain || "").toLowerCase() as Domain;
    if (!asked) return scope[0];
    if (!scope.includes(asked)) throw new DomainForbiddenError();
    return asked;
}

async function domainOfCategory(categoryId: any): Promise<Domain> {
    const cat: any = await AssetCategory.findById(categoryId).select("domain").lean();
    return (cat?.domain as Domain) || "it";
}

/** For /assets/:id, /stock/:assetId — the asset's category must be in the caller's scope. */
export const assetInScope = (param = "id"): RequestHandler => async (req, res, next) => {
    try {
        const id = req.params[param];
        if (!mongoose.isValidObjectId(id)) return next(); // the controller answers "invalid id"
        const asset: any = await Asset.findById(id).select("categoryId").lean();
        if (!asset) return next(); // 404 from the controller
        const scope: Domain[] = (req as any).inventoryScope || [];
        if (!scope.includes(await domainOfCategory(asset.categoryId))) throw new DomainForbiddenError();
        next();
    } catch (err: any) {
        res.status(err.status || 500).json({ success: false, message: err.message });
    }
};

/** For /categories/:id. */
export const categoryInScope: RequestHandler = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return next();
        const scope: Domain[] = (req as any).inventoryScope || [];
        if (!scope.includes(await domainOfCategory(req.params.id))) throw new DomainForbiddenError();
        next();
    } catch (err: any) {
        res.status(err.status || 500).json({ success: false, message: err.message });
    }
};

/** Licenses, subscriptions, IT people view — Super Developer only. */
export const itScopeOnly: RequestHandler = (req, res, next) => {
    const scope: Domain[] = (req as any).inventoryScope || [];
    if (!scope.includes("it")) {
        res.status(403).json({ success: false, message: "Software licenses are managed by the Super Developer only." });
        return;
    }
    next();
};

/** POST/PUT /assets with a categoryId in the body — that category must be in scope too. */
export const categoryOfBodyInScope: RequestHandler = async (req, res, next) => {
    try {
        const categoryId = (req.body as any)?.categoryId;
        if (!categoryId || !mongoose.isValidObjectId(categoryId)) return next();
        const scope: Domain[] = (req as any).inventoryScope || [];
        if (!scope.includes(await domainOfCategory(categoryId))) throw new DomainForbiddenError();
        next();
    } catch (err: any) {
        res.status(err.status || 500).json({ success: false, message: err.message });
    }
};
