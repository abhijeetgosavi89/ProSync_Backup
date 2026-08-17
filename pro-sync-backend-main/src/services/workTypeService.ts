import WorkType, { IWorkType } from "../models/workTypeModel/workType.model";
import { getOrSetCache, delCache } from "../models/cacheModel/cache.model";

const WORK_TYPES_CACHE_KEY = "static:work_types:all";
const WORK_TYPES_ACTIVE_CACHE_KEY = "static:work_types:active";
const WORK_TYPES_TTL = 30 * 60; // 30 minutes — work types change very rarely

// Default roles to seed if empty
const DEFAULT_WORK_TYPES = [
    { name: "Designer", color: "#3B82F6", icon: "Briefcase", pointsMultiplier: 1.0, description: "Primary drafting and design work" },
    { name: "Record Owner", color: "#10B981", icon: "Crown", pointsMultiplier: 1.2, description: "Project owner and main coordinator" },
    { name: "Task Leader", color: "#F59E0B", icon: "UserCheck", pointsMultiplier: 1.3, description: "Leads task execution and coordination" },
    { name: "QC Member", color: "#8B5CF6", icon: "Shield", pointsMultiplier: 1.1, description: "Quality control review" },
    { name: "QC+Task Leader", color: "#EC4899", icon: "UserCheck", pointsMultiplier: 1.4, description: "Combined QC and task leadership role" },
    { name: "QC+Record Owner", color: "#14B8A6", icon: "Shield", pointsMultiplier: 1.4, description: "Combined QC and record ownership role" },
    { name: "Record Owner+Task Leader", color: "#F97316", icon: "Crown", pointsMultiplier: 1.5, description: "Combined record owner and task leader role" },
];

// Explicit seeding function to be called on server startup
export const seedDefaultWorkTypes = async () => {
    try {
        console.log("🌱 Checking Work Types...");
        const count = await WorkType.countDocuments();
        console.log(`Current WorkType count: ${count}`);

        if (count === 0) {
            console.log("Seeding default work types...");
            await WorkType.insertMany(DEFAULT_WORK_TYPES);
            console.log("Default work types seeded successfully.");
        } else {
            console.log("✨ Work Types verified.");
        }
    } catch (error) {
        console.error("Error seeding work types:", error);
    }
};

export const getAllWorkTypes = async () => {
    try {
        return await getOrSetCache(
            WORK_TYPES_CACHE_KEY,
            () => WorkType.find().sort({ isActive: -1, name: 1 }).lean(),
            WORK_TYPES_TTL
        );
    } catch (error: any) {
        console.error("[WorkType Service] Query Error:", error.message);
        throw error;
    }
};

export const getActiveWorkTypes = async () => {
    return await getOrSetCache(
        WORK_TYPES_ACTIVE_CACHE_KEY,
        () => WorkType.find({ isActive: true }).sort({ name: 1 }).lean(),
        WORK_TYPES_TTL
    );
};

export const createWorkType = async (data: Partial<IWorkType>) => {
    const result = await WorkType.create(data);
    // Invalidate caches on write
    await Promise.all([delCache(WORK_TYPES_CACHE_KEY), delCache(WORK_TYPES_ACTIVE_CACHE_KEY)]);
    return result;
};

export const updateWorkType = async (id: string, data: Partial<IWorkType>) => {
    const result = await WorkType.findByIdAndUpdate(id, data, { new: true });
    await Promise.all([delCache(WORK_TYPES_CACHE_KEY), delCache(WORK_TYPES_ACTIVE_CACHE_KEY)]);
    return result;
};

export const deleteWorkType = async (id: string) => {
    const result = await WorkType.findByIdAndDelete(id);
    await Promise.all([delCache(WORK_TYPES_CACHE_KEY), delCache(WORK_TYPES_ACTIVE_CACHE_KEY)]);
    return result;
};
