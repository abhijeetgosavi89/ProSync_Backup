import { Request, Response } from 'express';
import Designation from '../models/designationModel/designation.model';
import Employee from '../models/employeeModel/employee.model';

/**
 * Designation Controller - CRUD operations for designations
 * 
 * Features:
 * - Full CRUD with validation
 * - Employee count per designation
 * - Bulk operations support
 * - Soft delete
 */

export const designationController = {
    /**
     * Create new designation
     */
    async createDesignation(req: Request, res: Response) {
        try {
            const { name, code, level, description, color, createdBy } = req.body;

            // Check for duplicate name
            const existingName = await Designation.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
            if (existingName) {
                return res.status(400).json({
                    success: false,
                    message: 'Designation with this name already exists'
                });
            }

            // Check for duplicate code
            const existingCode = await Designation.findOne({ code: code.toUpperCase() });
            if (existingCode) {
                return res.status(400).json({
                    success: false,
                    message: 'Designation with this code already exists'
                });
            }

            const designation = await Designation.create({
                name,
                code: code.toUpperCase(),
                level: level || 5,
                description,
                color: color || '#3498DB',
                createdBy
            });

            res.status(201).json({
                success: true,
                message: 'Designation created successfully',
                designation
            });
        } catch (error: any) {
            console.error("Create Designation Error:", error);
            res.status(400).json({ success: false, error: error.message });
        }
    },

    /**
     * Get all designations with employee counts
     */
    async getAllDesignations(req: Request, res: Response) {
        try {
            const { includeInactive } = req.query;

            const filter = includeInactive === 'true' ? {} : { isActive: true };
            const designations = await Designation.find(filter)
                .sort({ level: 1, name: 1 })
                .lean();

            // Get employee counts for each designation
            const designationsWithCounts = await Promise.all(
                designations.map(async (designation) => {
                    const employeeCount = await Employee.countDocuments({
                        designation: designation.name,
                        isDeleted: { $ne: true }
                    });
                    return {
                        ...designation,
                        employeeCount
                    };
                })
            );

            res.status(200).json({
                success: true,
                designations: designationsWithCounts,
                total: designationsWithCounts.length
            });
        } catch (error: any) {
            console.error("Get All Designations Error:", error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Get single designation by ID
     */
    async getDesignationById(req: Request, res: Response) {
        try {
            const designation = await Designation.findById(req.params.id).lean();

            if (!designation) {
                return res.status(404).json({
                    success: false,
                    message: 'Designation not found'
                });
            }

            // Get employees with this designation
            const employees = await Employee.find({
                designation: designation.name,
                isDeleted: { $ne: true }
            }).select('firstName lastName email initials color').lean();

            res.status(200).json({
                success: true,
                designation: {
                    ...designation,
                    employees,
                    employeeCount: employees.length
                }
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Update designation
     */
    async updateDesignation(req: Request, res: Response) {
        try {
            const { name, code, level, description, color, isActive, updatedBy } = req.body;

            // Check for duplicate name (excluding current)
            if (name) {
                const existingName = await Designation.findOne({
                    name: { $regex: new RegExp(`^${name}$`, 'i') },
                    _id: { $ne: req.params.id }
                });
                if (existingName) {
                    return res.status(400).json({
                        success: false,
                        message: 'Designation with this name already exists'
                    });
                }
            }

            // Check for duplicate code (excluding current)
            if (code) {
                const existingCode = await Designation.findOne({
                    code: code.toUpperCase(),
                    _id: { $ne: req.params.id }
                });
                if (existingCode) {
                    return res.status(400).json({
                        success: false,
                        message: 'Designation with this code already exists'
                    });
                }
            }

            const oldDesignation = await Designation.findById(req.params.id);
            if (!oldDesignation) {
                return res.status(404).json({
                    success: false,
                    message: 'Designation not found'
                });
            }

            const designation = await Designation.findByIdAndUpdate(
                req.params.id,
                {
                    name,
                    code: code?.toUpperCase(),
                    level,
                    description,
                    color,
                    isActive,
                    updatedBy,
                    updatedAt: new Date()
                },
                { new: true, runValidators: true }
            );

            // Update employees if designation name changed
            if (name && oldDesignation.name !== name) {
                await Employee.updateMany(
                    { designation: oldDesignation.name },
                    { designation: name }
                );
            }

            res.status(200).json({
                success: true,
                message: 'Designation updated successfully',
                designation
            });
        } catch (error: any) {
            res.status(400).json({ success: false, error: error.message });
        }
    },

    /**
     * Delete designation (soft delete)
     */
    async deleteDesignation(req: Request, res: Response) {
        try {
            const designation = await Designation.findById(req.params.id);

            if (!designation) {
                return res.status(404).json({
                    success: false,
                    message: 'Designation not found'
                });
            }

            // Check if any employees have this designation
            const employeeCount = await Employee.countDocuments({
                designation: designation.name,
                isDeleted: { $ne: true }
            });

            if (employeeCount > 0) {
                return res.status(400).json({
                    success: false,
                    message: `Cannot delete designation. ${employeeCount} employee(s) are still using it.`,
                    employeeCount
                });
            }

            await Designation.findByIdAndUpdate(req.params.id, { isActive: false });

            res.status(200).json({
                success: true,
                message: 'Designation deleted successfully'
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Get designation statistics for dashboard
     */
    async getDesignationStats(req: Request, res: Response) {
        try {
            const designations = await Designation.find({ isActive: true })
                .sort({ level: 1 })
                .lean();

            const stats = await Promise.all(
                designations.map(async (designation) => {
                    const employeeCount = await Employee.countDocuments({
                        designation: designation.name,
                        isDeleted: { $ne: true }
                    });
                    return {
                        _id: designation._id,
                        name: designation.name,
                        code: designation.code,
                        level: designation.level,
                        color: designation.color,
                        employeeCount
                    };
                })
            );

            // Calculate totals
            const totalEmployees = stats.reduce((sum, s) => sum + s.employeeCount, 0);
            const totalDesignations = stats.length;

            res.status(200).json({
                success: true,
                stats,
                summary: {
                    totalDesignations,
                    totalEmployees,
                    byLevel: stats.reduce((acc, s) => {
                        acc[`level_${s.level}`] = (acc[`level_${s.level}`] || 0) + s.employeeCount;
                        return acc;
                    }, {} as Record<string, number>)
                }
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Seed default designations
     */
    async seedDefaults(req: Request, res: Response) {
        try {
            const defaults = [
                { name: "Manager", code: "MGR", level: 1, color: "#E74C3C" },
                { name: "Asst. Manager", code: "AM", level: 2, color: "#E67E22" },
                { name: "Team Leader", code: "TL", level: 3, color: "#F39C12" },
                { name: "Asst. Team Leader", code: "ATL", level: 4, color: "#F1C40F" },
                { name: "Senior Design Engineer", code: "SDE", level: 5, color: "#2ECC71" },
                { name: "Design Engineer", code: "DE", level: 6, color: "#3498DB" },
                { name: "Junior Design Engineer", code: "JDE", level: 7, color: "#9B59B6" },
                { name: "Trainee Design Engineer", code: "TDE", level: 8, color: "#1ABC9C" },
                { name: "Intern Trainee Design Engineer", code: "ITDE", level: 9, color: "#16A085" },
                { name: "Intern", code: "INT", level: 10, color: "#95A5A6" }
            ];

            const results = [];
            for (const def of defaults) {
                const exists = await Designation.findOne({ code: def.code });
                if (!exists) {
                    const created = await Designation.create(def);
                    results.push({ ...def, status: 'created' });
                } else {
                    results.push({ ...def, status: 'already_exists' });
                }
            }

            res.status(200).json({
                success: true,
                message: 'Default designations seeded',
                results
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};
