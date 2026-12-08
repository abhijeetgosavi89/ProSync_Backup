/**
 * IT task categories (Settings → IT Categories). An IT task's category is also its orderType[0], so the
 * existing filters, counts and reports work unchanged. Reading never creates documents: when the
 * collection is empty the defaults below are returned until a Super user saves the list.
 */
import mongoose, { Schema } from "mongoose";

const ItCategorySchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        color: { type: String, default: "#2563EB" },
        icon: { type: String, default: "" },
        order: { type: Number, default: 0 },
        subCategories: { type: [String], default: [] },
        isActive: { type: Boolean, default: true },
        updatedBy: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
    },
    { collection: "it_categories", versionKey: false }
);
ItCategorySchema.index({ name: 1 }, { unique: true });

export const ItCategory = mongoose.models.ItCategory || mongoose.model("ItCategory", ItCategorySchema);

export const DEFAULT_IT_CATEGORIES = [
    { name: "Hardware / Network", color: "#0EA5E9", icon: "server", order: 1, subCategories: ["Repair", "New device", "Setup", "Network / Wi-Fi", "Server", "Printer"] },
    { name: "Software & Licences", color: "#8B5CF6", icon: "app-window", order: 2, subCategories: ["Install", "Update", "Licence", "Office 365", "CAD apps"] },
    { name: "Access & Accounts", color: "#F59E0B", icon: "key-round", order: 3, subCategories: ["New joiner", "Leaver", "Email", "VPN", "Permissions", "Password"] },
    { name: "ProSync development", color: "#10B981", icon: "code", order: 4, subCategories: ["Feature", "Bug", "Improvement", "Report", "Data fix"] },
    { name: "Other", color: "#64748B", icon: "circle-help", order: 5, subCategories: [] },
];
