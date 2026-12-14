import ITProject from '../models/projectModel/it.project.model';
import { kindFilter, normalizeKind } from './it/projectKind';

/**
 * IT Project Service
 * CRUD operations for IT projects
 */

// Create a new IT project
export const createITProject = async (data: {
    projectName: string;
    description?: string;
    category?: string;
    projectKind?: string;
    createdBy: string;
}) => {
    try {
        const project = new ITProject({
            projectName: data.projectName,
            description: data.description || '',
            category: data.category || 'General',
            projectKind: normalizeKind(data.projectKind),
            createdBy: data.createdBy,
            updatedBy: data.createdBy,
        });

        const saved = await project.save();
        return { success: true, project: saved };
    } catch (error: any) {
        console.error('Error creating IT project:', error);
        return { success: false, error: error.message };
    }
};

// Get all IT projects with pagination and search
export const getAllITProjects = async (params: {
    page?: number;
    limit?: number;
    search?: string;
    filter?: string;
    groupBy?: string;
    kind?: string;
}) => {
    try {
        const page = params.page || 1;
        const limit = params.limit || 10;
        const skip = (page - 1) * limit;
        const search = params.search || '';
        const filter = params.filter || 'active';

        // Build query
        let query: any = { ...kindFilter(params.kind) };

        // Filter by deleted status
        if (filter === 'active') {
            query.isDeleted = false;
        } else if (filter === 'deleted') {
            query.isDeleted = true;
        }
        // 'all' shows everything

        // Search
        if (search) {
            query.$or = [
                { projectName: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { category: { $regex: search, $options: 'i' } },
            ];
        }

        // Check if grouping is requested
        if (params.groupBy === 'category') {
            const grouped = await ITProject.aggregate([
                { $match: query },
                { $sort: { createdAt: -1 } },
                {
                    $group: {
                        _id: '$category',
                        projects: { $push: '$$ROOT' },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { _id: 1 } }
            ]);

            const formattedGroups = grouped.map(g => ({
                groupName: g._id || 'Uncategorized',
                projects: g.projects,
                count: g.count
            }));

            return {
                success: true,
                grouped: true,
                data: formattedGroups,
                pagination: {
                    totalItems: grouped.reduce((sum, g) => sum + g.count, 0)
                }
            };
        }

        // Regular paginated query
        const projects = await ITProject.find(query)
            .populate('createdBy', 'firstName lastName')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        const total = await ITProject.countDocuments(query);

        return {
            success: true,
            grouped: false,
            projects,
            pagination: {
                page,
                limit,
                totalItems: total,
                totalPages: Math.ceil(total / limit)
            }
        };
    } catch (error: any) {
        console.error('Error getting IT projects:', error);
        return { success: false, error: error.message };
    }
};

// Get single IT project by ID
export const getITProjectById = async (projectId: string) => {
    try {
        const project = await ITProject.findById(projectId).lean();
        if (!project) {
            return { success: false, error: 'Project not found' };
        }
        return { success: true, project };
    } catch (error: any) {
        console.error('Error getting IT project:', error);
        return { success: false, error: error.message };
    }
};

// Update IT project
export const updateITProject = async (
    projectId: string,
    data: {
        projectName?: string;
        description?: string;
        category?: string;
        updatedBy: string;
    }
) => {
    try {
        const updateData: any = {
            updatedBy: data.updatedBy,
            updatedAt: new Date()
        };

        if (data.projectName) updateData.projectName = data.projectName;
        if (data.description !== undefined) updateData.description = data.description;
        if (data.category !== undefined) updateData.category = data.category;

        const updated = await ITProject.findByIdAndUpdate(
            projectId,
            updateData,
            { new: true }
        );

        if (!updated) {
            return { success: false, error: 'Project not found' };
        }

        return { success: true, project: updated };
    } catch (error: any) {
        console.error('Error updating IT project:', error);
        return { success: false, error: error.message };
    }
};

// Soft delete IT project
export const deleteITProject = async (projectId: string, deletedBy: string) => {
    try {
        const updated = await ITProject.findByIdAndUpdate(
            projectId,
            {
                isDeleted: true,
                updatedBy: deletedBy,
                updatedAt: new Date()
            },
            { new: true }
        );

        if (!updated) {
            return { success: false, error: 'Project not found' };
        }

        return { success: true, message: 'Project deleted successfully' };
    } catch (error: any) {
        console.error('Error deleting IT project:', error);
        return { success: false, error: error.message };
    }
};

// Get all active IT projects (for dropdowns)
export const getActiveITProjects = async (kind?: string) => {
    try {
        const projects = await ITProject.find({ isDeleted: false, ...kindFilter(kind) })
            .sort({ projectName: 1 })
            .select('projectName category projectKind')
            .lean();

        return { success: true, projects };
    } catch (error: any) {
        console.error('Error getting active IT projects:', error);
        return { success: false, error: error.message };
    }
};

/** Ids of the Development projects (a handful of rows), used to mark IT tasks as Development in listings and live updates. */
export const developmentProjectIds = async (): Promise<Set<string>> => {
    const rows: any[] = await ITProject.find({ projectKind: 'development' }).select('_id').lean();
    return new Set(rows.map((r) => String(r._id)));
};

/** Adds `projectKind` ("development" | "support") to every task of IT task groups ({ projectName, tasks: [...] }). */
export const tagProjectKind = async (groups: any[]) => {
    if (!Array.isArray(groups) || !groups.length) return groups;
    const dev = await developmentProjectIds();
    for (const g of groups) for (const t of g?.tasks || []) t.projectKind = dev.has(String(t.projectId)) ? 'development' : 'support';
    return groups;
};

export const projectKindOf = async (projectId: any): Promise<'development' | 'support'> => {
    if (!projectId) return 'support';
    const p: any = await ITProject.findById(projectId).select('projectKind').lean();
    return normalizeKind(p?.projectKind);
};
