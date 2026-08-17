import { Request, Response } from "express";
import * as workTypeService from "../services/workTypeService";

export const getWorkTypes = async (req: Request, res: Response) => {
    try {
        const workTypes = await workTypeService.getAllWorkTypes() ?? [];
        res.status(200).json({ workTypes });
    } catch (error: any) {
        console.error("[WorkType Controller] ERROR:", error.message);
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

export const createWorkType = async (req: Request, res: Response) => {
    try {
        const newType = await workTypeService.createWorkType(req.body);
        res.status(201).json(newType);
    } catch (error: any) {
        console.error("Error in createWorkType:", error);
        if (error.code === 11000) {
            return res.status(400).json({ message: "Work type with this name already exists" });
        }
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateWorkType = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        console.log(`✏️ [WorkType Controller] UPDATE request for id: ${id}`);

        // Validate ObjectId format
        if (!id || !id.match(/^[0-9a-fA-F]{24}$/)) {
            console.warn(`⚠️ [WorkType Controller] Invalid ObjectId format: ${id}`);
            return res.status(400).json({ message: "Invalid work type ID format" });
        }

        const updated = await workTypeService.updateWorkType(id, req.body);
        if (!updated) {
            return res.status(404).json({ message: "Work type not found" });
        }
        res.status(200).json(updated);
    } catch (error: any) {
        console.error("🔥 Error in updateWorkType:", error.message);
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

export const deleteWorkType = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        console.log(`🗑️ [WorkType Controller] DELETE request for id: ${id}`);

        // Validate ObjectId format
        if (!id || !id.match(/^[0-9a-fA-F]{24}$/)) {
            console.warn(`⚠️ [WorkType Controller] Invalid ObjectId format: ${id}`);
            return res.status(400).json({ message: "Invalid work type ID format" });
        }

        const deleted = await workTypeService.deleteWorkType(id);
        if (!deleted) {
            return res.status(404).json({ message: "Work type not found" });
        }
        res.status(200).json({ message: "Work type deleted successfully" });
    } catch (error: any) {
        console.error("🔥 Error in deleteWorkType:", error.message);
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};
