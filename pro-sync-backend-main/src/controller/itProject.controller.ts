import { Request, Response } from 'express';
import * as itProjectService from '../services/it.project.service';

/**
 * IT Project Controller
 * Only Super Admin and Super Developer can create/edit/delete/view
 */

// Check if user is Super Admin or Super Developer
const isSuperUser = (user: any): boolean => {
    return user?.userRole === 'Super' ||
        user?.userRole === 'Super Developer' ||
        user?.role === 'super-admin';
};

// Create IT project (Super Admin/Developer only)
export const createITProjectController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperUser(user)) {
            res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
            return;
        }

        const { projectName, description, category, projectKind } = req.body;

        if (!projectName) {
            res.status(400).json({ message: 'Project name is required' });
            return;
        }

        const result = await itProjectService.createITProject({
            projectName,
            description,
            category,
            projectKind,
            createdBy: user._id || user.id,
        });

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(201).json({
            success: true,
            message: 'IT project created successfully',
            project: result.project
        });
    } catch (error) {
        console.error('Error in createITProjectController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Get all IT projects (Super Admin/Developer only)
export const getAllITProjectsController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperUser(user)) {
            res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
            return;
        }

        const { page, limit, search, filter, groupBy, kind } = req.body;

        const result = await itProjectService.getAllITProjects({
            page: parseInt(page) || 1,
            limit: parseInt(limit) || 10,
            search: search || '',
            filter: filter || 'active',
            groupBy: groupBy || '',
            kind
        });

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json(result);
    } catch (error) {
        console.error('Error in getAllITProjectsController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Get active IT projects (Super Admin/Developer only)
export const getActiveITProjectsController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperUser(user)) {
            res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
            return;
        }

        const result = await itProjectService.getActiveITProjects(req.query.kind as string | undefined);

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json({
            success: true,
            projects: result.projects
        });
    } catch (error) {
        console.error('Error in getActiveITProjectsController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Update IT project (Super Admin/Developer only)
export const updateITProjectController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperUser(user)) {
            res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
            return;
        }

        const { projectId, projectName, description, category } = req.body;

        if (!projectId) {
            res.status(400).json({ message: 'Project ID is required' });
            return;
        }

        const result = await itProjectService.updateITProject(projectId, {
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
            message: 'IT project updated successfully',
            project: result.project
        });
    } catch (error) {
        console.error('Error in updateITProjectController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// Delete IT project (Super Admin/Developer only)
export const deleteITProjectController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        if (!isSuperUser(user)) {
            res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
            return;
        }

        const { projectId } = req.body;

        if (!projectId) {
            res.status(400).json({ message: 'Project ID is required' });
            return;
        }

        const result = await itProjectService.deleteITProject(
            projectId,
            user._id || user.id
        );

        if (!result.success) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json({
            success: true,
            message: 'IT project deleted successfully'
        });
    } catch (error) {
        console.error('Error in deleteITProjectController:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
