import { Request, Response } from "express";
import {
    createErrorCategory,
    updateErrorCategory,
    deleteErrorCategory,
    getAllErrorCategories,
    getErrorCategoryById,
    seedDefaultCategories,
} from "../services/errorCategoryService";

// ✅ Create Category
export const createCategory = async (req: Request, res: Response) => {
    try {
        const result = await createErrorCategory(req.body);

        if (typeof result === "string") {
            res.status(400).json({
                success: false,
                message: result,
            });
            return;
        }

        res.status(201).json({
            success: true,
            message: "Category created successfully",
            data: result,
        });
    } catch (error: any) {
        console.error("Error in create category:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

// ✅ Update Category
export const updateCategory = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        if (!id) {
            res.status(400).json({
                success: false,
                message: "Category ID is required",
            });
            return;
        }

        const result = await updateErrorCategory(id, req.body);

        if (typeof result === "string") {
            res.status(400).json({
                success: false,
                message: result,
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Category updated successfully",
            data: result,
        });
    } catch (error: any) {
        console.error("Error in update category:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

// ✅ Delete Category (Soft Delete)
export const deleteCategory = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { updatedBy } = req.body;

        if (!id || !updatedBy) {
            res.status(400).json({
                success: false,
                message: "Category ID and updatedBy are required",
            });
            return;
        }

        const result = await deleteErrorCategory(id, updatedBy);

        if (typeof result === "string") {
            res.status(400).json({
                success: false,
                message: result,
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Category deleted successfully",
        });
    } catch (error: any) {
        console.error("Error in delete category:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

// ✅ Get All Categories
export const getCategories = async (req: Request, res: Response) => {
    try {
        const includeInactive = req.query.includeInactive === "true";
        const result = await getAllErrorCategories(includeInactive);

        if (typeof result === "string") {
            res.status(500).json({
                success: false,
                message: result,
            });
            return;
        }

        res.status(200).json({
            success: true,
            data: result,
            count: result.length,
        });
    } catch (error: any) {
        console.error("Error in get categories:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

// ✅ Get Category by ID
export const getCategoryById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        if (!id) {
            res.status(400).json({
                success: false,
                message: "Category ID is required",
            });
            return;
        }

        const result = await getErrorCategoryById(id);

        if (typeof result === "string") {
            res.status(404).json({
                success: false,
                message: result,
            });
            return;
        }

        res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error: any) {
        console.error("Error in get category by ID:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

// ✅ Seed Default Categories
export const seedCategories = async (req: Request, res: Response) => {
    try {
        const { createdBy } = req.body;

        if (!createdBy) {
            res.status(400).json({
                success: false,
                message: "createdBy is required",
            });
            return;
        }

        const result = await seedDefaultCategories(createdBy);

        res.status(200).json({
            success: true,
            message: result,
        });
    } catch (error: any) {
        console.error("Error in seed categories:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};
