import ManagementProject from '../models/projectModel/management.project.model';

/**
 * Management Project Service
 * CRUD operations for internal project management
 */

// Create a new management project
export const createManagementProject = async (data: {
    projectName: string;
    description?: string;
    category?: string;
    createdBy: string;
}) => {
    try {
        const project = new ManagementProject({
            projectName: data.projectName,
            description: data.description || '',
            category: data.category || 'General',
            createdBy: data.createdBy,
            updatedBy: data.createdBy,
        });

        const saved = await project.save();
        return { success: true, project: saved };
    } catch (error: any) {
        console.error('Error creating management project:', error);
        return { success: false, error: error.message };
    }
};

// Get all management projects with pagination and search
export const getAllManagementProjects = async (params: {
    page?: number;
    limit?: number;
    search?: string;
    filter?: string;
    groupBy?: string;
}) => {
    try {
        const page = params.page || 1;
        const limit = params.limit || 10;
        const skip = (page - 1) * limit;
        const search = params.search || '';
        const filter = params.filter || 'active';

        // Build query
        let query: any = {};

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
            const grouped = await ManagementProject.aggregate([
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
        const projects = await ManagementProject.find(query)
            .populate('createdBy', 'firstName lastName')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        const total = await ManagementProject.countDocuments(query);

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
        console.error('Error getting management projects:', error);
        return { success: false, error: error.message };
    }
};

// Get single management project by ID
export const getManagementProjectById = async (projectId: string) => {
    try {
        const project = await ManagementProject.findById(projectId).lean();
        if (!project) {
            return { success: false, error: 'Project not found' };
        }
        return { success: true, project };
    } catch (error: any) {
        console.error('Error getting management project:', error);
        return { success: false, error: error.message };
    }
};

// Update management project
export const updateManagementProject = async (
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

        const updated = await ManagementProject.findByIdAndUpdate(
            projectId,
            updateData,
            { new: true }
        );

        if (!updated) {
            return { success: false, error: 'Project not found' };
        }

        return { success: true, project: updated };
    } catch (error: any) {
        console.error('Error updating management project:', error);
        return { success: false, error: error.message };
    }
};

// Soft delete management project
export const deleteManagementProject = async (projectId: string, deletedBy: string) => {
    try {
        const updated = await ManagementProject.findByIdAndUpdate(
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
        console.error('Error deleting management project:', error);
        return { success: false, error: error.message };
    }
};

// Get all active management projects (for dropdowns)
export const getActiveManagementProjects = async () => {
    try {
        const projects = await ManagementProject.find({ isDeleted: false })
            .sort({ projectName: 1 })
            .select('projectName category')
            .lean();

        return { success: true, projects };
    } catch (error: any) {
        console.error('Error getting active management projects:', error);
        return { success: false, error: error.message };
    }
};
