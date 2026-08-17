import ErrorCategory, { IErrorCategory } from "../models/errorCategoryModel/errorCategory.model";
import mongoose from "mongoose";

// ✅ Create Error Category
export const createErrorCategory = async (data: {
    name: string;
    code: string;
    description?: string;
    color?: string;
    createdBy: string;
}): Promise<IErrorCategory | string> => {
    try {
        if (!data.name || !data.code || !data.createdBy) {
            return "Required fields missing";
        }

        // Check if code already exists
        const existing = await ErrorCategory.findOne({
            code: data.code.toUpperCase(),
            isDeleted: false
        });
        if (existing) {
            return "Category code already exists";
        }

        const category = new ErrorCategory({
            name: data.name,
            code: data.code.toUpperCase(),
            description: data.description || "",
            color: data.color || "#6366F1",
            createdBy: new mongoose.Types.ObjectId(data.createdBy),
            updatedBy: new mongoose.Types.ObjectId(data.createdBy),
        });

        const saved = await category.save();
        return saved;
    } catch (error: any) {
        console.error("Error creating category:", error);
        return "Error creating category";
    }
};

// ✅ Update Error Category
export const updateErrorCategory = async (
    id: string,
    data: {
        name?: string;
        code?: string;
        description?: string;
        color?: string;
        isActive?: boolean;
        updatedBy: string;
    }
): Promise<IErrorCategory | string> => {
    try {
        if (!id || id.length !== 24) {
            return "Invalid category ID";
        }

        if (!data.updatedBy) {
            return "updatedBy is required";
        }

        // If updating code, check for duplicates
        if (data.code) {
            const existing = await ErrorCategory.findOne({
                code: data.code.toUpperCase(),
                _id: { $ne: new mongoose.Types.ObjectId(id) },
                isDeleted: false,
            });
            if (existing) {
                return "Category code already exists";
            }
        }

        const updateData: any = {
            updatedBy: new mongoose.Types.ObjectId(data.updatedBy),
            updatedAt: new Date(),
        };

        if (data.name) updateData.name = data.name;
        if (data.code) updateData.code = data.code.toUpperCase();
        if (data.description !== undefined) updateData.description = data.description;
        if (data.color) updateData.color = data.color;
        if (data.isActive !== undefined) updateData.isActive = data.isActive;

        const updated = await ErrorCategory.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true }
        );

        if (!updated) {
            return "Category not found";
        }

        return updated;
    } catch (error: any) {
        console.error("Error updating category:", error);
        return "Error updating category";
    }
};

// ✅ Delete Error Category (Soft Delete)
export const deleteErrorCategory = async (
    id: string,
    updatedBy: string
): Promise<boolean | string> => {
    try {
        if (!id || id.length !== 24) {
            return "Invalid category ID";
        }

        const updated = await ErrorCategory.findByIdAndUpdate(
            id,
            {
                $set: {
                    isDeleted: true,
                    isActive: false,
                    updatedBy: new mongoose.Types.ObjectId(updatedBy),
                    updatedAt: new Date(),
                },
            },
            { new: true }
        );

        if (!updated) {
            return "Category not found";
        }

        return true;
    } catch (error: any) {
        console.error("Error deleting category:", error);
        return "Error deleting category";
    }
};

// ✅ Get All Error Categories
export const getAllErrorCategories = async (
    includeInactive: boolean = false
): Promise<IErrorCategory[] | string> => {
    try {
        const query: any = { isDeleted: false };
        if (!includeInactive) {
            query.isActive = true;
        }

        const categories = await ErrorCategory.find(query)
            .sort({ name: 1 })
            .lean();

        return categories as IErrorCategory[];
    } catch (error: any) {
        console.error("Error fetching categories:", error);
        return "Error fetching categories";
    }
};

// ✅ Get Error Category by ID
export const getErrorCategoryById = async (
    id: string
): Promise<IErrorCategory | string> => {
    try {
        if (!id || id.length !== 24) {
            return "Invalid category ID";
        }

        const category = await ErrorCategory.findOne({
            _id: new mongoose.Types.ObjectId(id),
            isDeleted: false,
        }).lean();

        if (!category) {
            return "Category not found";
        }

        return category as IErrorCategory;
    } catch (error: any) {
        console.error("Error fetching category:", error);
        return "Error fetching category";
    }
};

// ✅ Seed Default Categories
export const seedDefaultCategories = async (createdBy: string): Promise<string> => {
    try {
        const defaultCategories = [
            { name: "Dimensional Error", code: "DIM", color: "#EF4444", description: "Errors related to incorrect dimensions or measurements" },
            { name: "Documentation Error", code: "DOC", color: "#F59E0B", description: "Errors in documentation, labels, or paperwork" },
            { name: "Material Error", code: "MAT", color: "#10B981", description: "Wrong material selection or specification" },
            { name: "Process Error", code: "PRC", color: "#3B82F6", description: "Errors in workflow or process execution" },
            { name: "Assembly Error", code: "ASM", color: "#8B5CF6", description: "Errors during assembly or construction" },
            { name: "Finishing Error", code: "FIN", color: "#EC4899", description: "Surface finish or coating defects" },
        ];

        let created = 0;
        for (const cat of defaultCategories) {
            const existing = await ErrorCategory.findOne({ code: cat.code });
            if (!existing) {
                await ErrorCategory.create({
                    ...cat,
                    createdBy: new mongoose.Types.ObjectId(createdBy),
                    updatedBy: new mongoose.Types.ObjectId(createdBy),
                });
                created++;
            }
        }

        return `Created ${created} default categories`;
    } catch (error: any) {
        console.error("Error seeding categories:", error);
        return "Error seeding categories";
    }
};
