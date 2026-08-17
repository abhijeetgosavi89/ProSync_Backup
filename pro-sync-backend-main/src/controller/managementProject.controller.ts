import { Request, Response } from 'express';
import * as managementProjectService from '../services/management.project.service';

/**
 * Management Project Controller
 * Only Super Admin can create/edit/delete
 * All admins can view for task scheduling
 */

// Check if user is Super Admin
const isSuperAdmin = (user: any): boolean => {
    return user?.userRole === 'Super' ||
        user?.userRole === 'Super Developer' ||
        user?.role === 'super-admin';
};

// Create management project (Super Admin only)
export const createManagementProjectController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperAdmin(user)) {
            res.status(403).json({ message: 'Only Super Admin can create management projects' });
            return;
        }

        const { projectName, description, category } = req.body;

        if (!projectName) {
            res.status(400).json({ message: 'Project name is required' });
            return;
        }

        const result = await managementProjectService.createManagementProject({
            projectName,
            description,
            category,
            createdBy: user._id || user.id,
        });

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(201).json({
            success: true,
            message: 'Management project created successfully',
            project: result.project
        });
    } catch (error) {
        console.error('Error in createManagementProjectController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Get all management projects
export const getAllManagementProjectsController = async (req: Request, res: Response) => {
    try {
        const { page, limit, search, filter, groupBy } = req.body;

        const result = await managementProjectService.getAllManagementProjects({
            page: parseInt(page) || 1,
            limit: parseInt(limit) || 10,
            search: search || '',
            filter: filter || 'active',
            groupBy: groupBy || ''
        });

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json(result);
    } catch (error) {
        console.error('Error in getAllManagementProjectsController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Get active management projects (for dropdowns)
export const getActiveManagementProjectsController = async (req: Request, res: Response) => {
    try {
        const result = await managementProjectService.getActiveManagementProjects();

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json({
            success: true,
            projects: result.projects
        });
    } catch (error) {
        console.error('Error in getActiveManagementProjectsController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Update management project (Super Admin only)
export const updateManagementProjectController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperAdmin(user)) {
            res.status(403).json({ message: 'Only Super Admin can update management projects' });
            return;
        }

        const { projectId, projectName, description, category } = req.body;

        if (!projectId) {
            res.status(400).json({ message: 'Project ID is required' });
            return;
        }

        const result = await managementProjectService.updateManagementProject(projectId, {
            projectName,
            description,
            category,
            updatedBy: user._id || user.id,
        });

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json({
            success: true,
            message: 'Management project updated successfully',
            project: result.project
        });
    } catch (error) {
        console.error('Error in updateManagementProjectController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Delete management project (Super Admin only)
export const deleteManagementProjectController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperAdmin(user)) {
            res.status(403).json({ message: 'Only Super Admin can delete management projects' });
            return;
        }

        const { projectId } = req.body;

        if (!projectId) {
            res.status(400).json({ message: 'Project ID is required' });
            return;
        }

        const result = await managementProjectService.deleteManagementProject(
            projectId,
            user._id || user.id
        );

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json({
            success: true,
            message: 'Management project deleted successfully'
        });
    } catch (error) {
        console.error('Error in deleteManagementProjectController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
