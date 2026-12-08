import { Request, Response } from 'express';
import {
    createProject,
    editProject,
    getAllLiveProjects_V2,
    getAllProjects,
    getProjectById,
    removeProject,
    linkProjects,
    unlinkProjects,
    unlinkProjectFromGroup,
    getLinkedProjects,
} from '../services/projectService';

export const createProjectController = async (req: Request, res: Response) => {
    try {
        let body = req.body;
        body.isDeleted = false;
        const project = await createProject(body);
        if (project === "Project already exists") {
            res.status(409).json({ message: "Project already exists" });
        } else if (project === "Error creating project") {
            res.status(500).json({ message: "Error creating project" });
        } else {
            res
                .status(201)
                .json({ message: "project added succesfully", projectId: project });
        }
    } catch (error) {
        console.error("Error in adding of project :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateProjectController = async (req: Request, res: Response) => {
    try {
        const { projectId } = req.body;
        const project = await editProject(projectId, req.body);
        switch (project) {
            case "Some fields are missing":
                res.status(400).json({ message: "Some fields are missing" });
                break;
            case "Project not found":
                res.status(404).json({ message: "Project not found" });
                break;
            case "Id must be of 24 character":
                res.status(400).json({ message: "Error id must be of 24 character" });
                break;
            default:
                res
                    .status(200)
                    .json({ message: "Project updated successfully", id: project });
        }
    } catch (error) {
        console.error("Error in adding of project :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const deleteProjectController = async (req: Request, res: Response) => {
    try {
        if (req.body.projectId) {
            const project = await removeProject(
                req.body.projectId,
                req.body.updatedBy
            );
            if (project === "Project not found") {
                res.status(404).json({ message: "Project not found" });
            } else if (project === "Id must be of 24 character") {
                res.status(400).json({ message: "Error id must be of 24 character" });
            } else if (project === "Cannot delete project with active tasks") {
                res.status(409).json({ message: "Project has active tasks and cannot be deleted" });
            } else {
                res.status(200).json({
                    message: "Project removed successfully",
                    id: req.body.projectId,
                });
            }
        } else {
            res.status(400).json({ message: "Project id is missing" });
        }
    } catch (error) {
        console.error("Error in adding of project :", error);
        res.status(501).json({ message: "Internal server error" });
    }
};

export const getProjectByIdController = async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
        if (id === "all" || id === "All") {
            const assignedClients = (req as any).user?.assignedClients;
            const projects = await getAllProjects(assignedClients);
            if (projects === "No projects found") {
                res.status(204).json({ message: projects });
            } else {
                res.status(200).json(projects);
            }
        } else {
            const project = await getProjectById(id);
            if (project === "Project not found") {
                res.status(404).json({ message: project });
            } else if (project === "Id must be of 24 character") {
                res.status(400).json({ message: "Error id must be of 24 character" });
            } else {
                res.status(200).json(project);
            }
        }
    } catch (error) {
        console.error("Error in fetching project :", error);
        res.status(501).json({ message: "Internal server error" });
    }
};

export const getAllLiveProjectsV2Controller = async (req: Request, res: Response) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = "",
            filter = "active",
            groupBy = "",
            clientFilter = "",
            sortBy = "clientName",
            sortOrder = "asc",
        } = req.body;
        const user = (req as any).user;
        const assignedClients = user?.assignedClients;
        const result = await getAllLiveProjects_V2(
            page,
            limit,
            search,
            filter,
            groupBy,
            clientFilter,
            sortBy,
            sortOrder,
            assignedClients
        );

        res.status(200).json(result);
    } catch (error) {
        console.error("Error in fetching live projects:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

// ============================================================================
// PROJECT LINKING CONTROLLERS
// ============================================================================

export const linkProjectsController = async (req: Request, res: Response) => {
    try {
        const { projectIdA, projectIdB } = req.body;
        const user = (req as any).user;

        if (!projectIdA || !projectIdB) {
            res.status(400).json({ message: "Both projectIdA and projectIdB are required" });
            return;
        }

        const result = await linkProjects(
            projectIdA,
            projectIdB,
            user?._id?.toString(),
            user ? `${user.firstName} ${user.lastName}` : 'System',
            user?.email || 'system@prosync.com'
        );

        if (typeof result === 'string') {
            res.status(400).json({ message: result });
        } else {
            res.status(200).json({
                message: "Projects linked successfully",
                data: result
            });
        }
    } catch (error) {
        console.error("Error linking projects:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const unlinkProjectsController = async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        // Restrict to Super Developer only
        if (!user || (user.userRole !== 'Super Developer' && user.email !== 'it@stepron.com')) {
            res.status(403).json({ message: "Only Super Developer can unlink projects" });
            return;
        }

        // Check if the request is to unlink from entire group (single ID) 
        // or unlink A from B specifically
        const { projectId, projectIdA, projectIdB } = req.body;

        if (!projectId && (!projectIdA || !projectIdB)) {
            res.status(400).json({ message: "Either projectId (for group unlink) or both projectIdA & projectIdB are required" });
            return;
        }

        let result;

        if (projectId) {
            // Unlink from entire group
            result = await unlinkProjectFromGroup(
                projectId,
                user._id?.toString(),
                `${user.firstName} ${user.lastName}`,
                user.email
            );
        } else {
            // Specific A from B unlink
            result = await unlinkProjects(
                projectIdA,
                projectIdB,
                user._id?.toString(),
                `${user.firstName} ${user.lastName}`,
                user.email
            );
        }

        if (typeof result === 'string') {
            res.status(400).json({ message: result });
        } else {
            res.status(200).json({ message: "Project(s) unlinked successfully" });
        }
    } catch (error) {
        console.error("Error unlinking projects:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getLinkedProjectsController = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        if (!id || id.length !== 24) {
            res.status(400).json({ message: "Valid project ID is required" });
            return;
        }

        const linkedProjects = await getLinkedProjects(id);
        res.status(200).json({
            success: true,
            linkedProjects,
            count: linkedProjects.length
        });
    } catch (error) {
        console.error("Error fetching linked projects:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

/** GET /project/check?number=ABC-01 → { exists, projects: [...] } (case-insensitive exact project number). */
export const checkProjectNumberController = async (req: Request, res: Response) => {
    try {
        const number = String(req.query.number || "").trim();
        if (!number) {
            res.json({ exists: false, projects: [] });
            return;
        }
        const Project = (await import("../models/projectModel/project.model")).default;
        const esc = number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const projects = await Project.find({ projectNumber: { $regex: `^${esc}$`, $options: "i" }, isDeleted: { $ne: true } })
            .limit(10)
            .lean();
        res.json({ exists: projects.length > 0, projects });
    } catch (error) {
        console.error("Error checking project number:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};
