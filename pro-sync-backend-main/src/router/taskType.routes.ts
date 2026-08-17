import { Router, Request, Response } from "express";
import TaskType from "../models/taskTypeModel/taskType.model";
import { authMiddleware } from "../middleware/authMiddleware";

const router = Router();

/**
 * GET /task-types
 * Get all task types
 */
router.get("/", authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const taskTypes = await TaskType.find().sort({ name: 1 });
        res.status(200).json({
            success: true,
            taskTypes,
            count: taskTypes.length
        });
    } catch (error: any) {
        console.error("Error fetching task types:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch task types",
            error: error.message
        });
    }
});

/**
 * GET /task-types/active
 * Get only active task types (for dropdowns)
 */
router.get("/active", authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const taskTypes = await TaskType.find({ isActive: true }).sort({ name: 1 });
        res.status(200).json({
            success: true,
            taskTypes,
            names: taskTypes.map(t => t.name),
            count: taskTypes.length
        });
    } catch (error: any) {
        console.error("Error fetching active task types:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch task types",
            error: error.message
        });
    }
});

/**
 * POST /task-types
 * Create a new task type
 */
router.post("/", authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const { name, description } = req.body;

        if (!name || typeof name !== "string" || name.trim() === "") {
            res.status(400).json({
                success: false,
                message: "Task type name is required"
            });
            return;
        }

        // Check for duplicate
        const existing = await TaskType.findOne({ name: name.trim() });
        if (existing) {
            res.status(409).json({
                success: false,
                message: "A task type with this name already exists"
            });
            return;
        }

        const taskType = await TaskType.create({
            name: name.trim(),
            description: description?.trim() || ""
        });

        res.status(201).json({
            success: true,
            message: "Task type created successfully",
            taskType
        });
    } catch (error: any) {
        console.error("Error creating task type:", error);
        res.status(500).json({
            success: false,
            message: "Failed to create task type",
            error: error.message
        });
    }
});

/**
 * PUT /task-types/:id
 * Update a task type
 */
router.put("/:id", authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { name, description, isActive } = req.body;

        const taskType = await TaskType.findById(id);
        if (!taskType) {
            res.status(404).json({
                success: false,
                message: "Task type not found"
            });
            return;
        }

        // Check for duplicate name (excluding current)
        if (name && name.trim() !== taskType.name) {
            const existing = await TaskType.findOne({ name: name.trim(), _id: { $ne: id } });
            if (existing) {
                res.status(409).json({
                    success: false,
                    message: "A task type with this name already exists"
                });
                return;
            }
        }

        // Update fields
        if (name !== undefined) taskType.name = name.trim();
        if (description !== undefined) taskType.description = description.trim();
        if (isActive !== undefined) taskType.isActive = isActive;

        await taskType.save();

        res.status(200).json({
            success: true,
            message: "Task type updated successfully",
            taskType
        });
    } catch (error: any) {
        console.error("Error updating task type:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update task type",
            error: error.message
        });
    }
});

/**
 * DELETE /task-types/:id
 * Delete a task type (soft delete - sets isActive to false)
 */
router.delete("/:id", authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;

        const taskType = await TaskType.findByIdAndUpdate(
            id,
            { isActive: false },
            { new: true }
        );

        if (!taskType) {
            res.status(404).json({
                success: false,
                message: "Task type not found"
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Task type deactivated successfully",
            taskType
        });
    } catch (error: any) {
        console.error("Error deleting task type:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete task type",
            error: error.message
        });
    }
});

/**
 * POST /task-types/seed
 * Seed default task types (if none exist)
 */
router.post("/seed", authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const count = await TaskType.countDocuments();
        if (count > 0) {
            res.status(200).json({
                success: true,
                message: "Task types already exist, skipping seed",
                count
            });
            return;
        }

        const defaultTypes = [
            { name: "New", description: "New task from scratch" },
            { name: "Revision", description: "Revision of existing work" },
            { name: "Legacy", description: "Legacy/historical task" }
        ];

        await TaskType.insertMany(defaultTypes);

        res.status(201).json({
            success: true,
            message: "Default task types created",
            taskTypes: defaultTypes
        });
    } catch (error: any) {
        console.error("Error seeding task types:", error);
        res.status(500).json({
            success: false,
            message: "Failed to seed task types",
            error: error.message
        });
    }
});

export default router;
