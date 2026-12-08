import { Request, Response } from 'express';
import Department from '../models/departmentModel/department.model';
import Employee from '../models/employeeModel/employee.model';

/**
 * Department Controller - CRUD operations for departments
 */

export const departmentController = {
    /**
     * Create new department
     */
    async createDepartment(req: Request, res: Response) {
        try {
            const { name, code, description, createdBy, showInTaskSchedule } = req.body;

            // Check for duplicate name
            const existingName = await Department.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') }, isDeleted: false });
            if (existingName) {
                return res.status(400).json({
                    success: false,
                    message: 'Department with this name already exists'
                });
            }

            // Check for duplicate code
            const existingCode = await Department.findOne({ code: code.toUpperCase(), isDeleted: false });
            if (existingCode) {
                return res.status(400).json({
                    success: false,
                    message: 'Department with this code already exists'
                });
            }

            const department = await Department.create({
                name,
                code: code.toUpperCase(),
                description,
                createdBy,
                ...(typeof showInTaskSchedule === 'boolean' ? { showInTaskSchedule } : {})
            });

            res.status(201).json({
                success: true,
                message: 'Department created successfully',
                department
            });
        } catch (error: any) {
            console.error("Create Department Error:", error);
            res.status(400).json({ success: false, error: error.message });
        }
    },

    /**
     * Get all departments with employee counts
     */
    async getAllDepartments(req: Request, res: Response) {
        try {
            const includeInactive = req.query.includeInactive || req.body.includeInactive;

            const filter: any = { isDeleted: false };
            if (includeInactive !== 'true') {
                filter.isActive = true;
            }

            const departments = await Department.find(filter)
                .sort({ name: 1 })
                .lean();

            // Get employee counts for each department
            const departmentsWithCounts = await Promise.all(
                departments.map(async (dept) => {
                    const employeeCount = await Employee.countDocuments({
                        departmentId: dept._id,
                        isDeleted: { $ne: true }
                    });
                    return {
                        ...dept,
                        employeeCount
                    };
                })
            );

            res.status(200).json({
                success: true,
                departments: departmentsWithCounts,
                total: departmentsWithCounts.length
            });
        } catch (error: any) {
            console.error("Get All Departments Error:", error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Get single department by ID
     */
    async getDepartmentById(req: Request, res: Response) {
        try {
            const department = await Department.findById(req.params.id).lean();

            if (!department || department.isDeleted) {
                return res.status(404).json({
                    success: false,
                    message: 'Department not found'
                });
            }

            // Get employees in this department
            const employees = await Employee.find({
                departmentId: department._id,
                isDeleted: { $ne: true }
            }).select('firstName lastName email initials color designation').lean();

            res.status(200).json({
                success: true,
                department: {
                    ...department,
                    employees,
                    employeeCount: employees.length
                }
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Update department
     */
    async updateDepartment(req: Request, res: Response) {
        try {
            const { name, code, description, isActive, updatedBy, showInTaskSchedule } = req.body;

            // Check for duplicate name (excluding current)
            if (name) {
                const existingName = await Department.findOne({
                    name: { $regex: new RegExp(`^${name}$`, 'i') },
                    _id: { $ne: req.params.id },
                    isDeleted: false
                });
                if (existingName) {
                    return res.status(400).json({
                        success: false,
                        message: 'Department with this name already exists'
                    });
                }
            }

            // Check for duplicate code (excluding current)
            if (code) {
                const existingCode = await Department.findOne({
                    code: code.toUpperCase(),
                    _id: { $ne: req.params.id },
                    isDeleted: false
                });
                if (existingCode) {
                    return res.status(400).json({
                        success: false,
                        message: 'Department with this code already exists'
                    });
                }
            }

            const department = await Department.findByIdAndUpdate(
                req.params.id,
                {
                    name,
                    code: code?.toUpperCase(),
                    description,
                    isActive,
                    ...(typeof showInTaskSchedule === 'boolean' ? { showInTaskSchedule } : {}),
                    updatedBy,
                    updatedAt: new Date()
                },
                { new: true, runValidators: true }
            );

            if (!department) {
                return res.status(404).json({
                    success: false,
                    message: 'Department not found'
                });
            }

            res.status(200).json({
                success: true,
                message: 'Department updated successfully',
                department
            });
        } catch (error: any) {
            res.status(400).json({ success: false, error: error.message });
        }
    },

    /**
     * Delete department (soft delete)
     */
    async deleteDepartment(req: Request, res: Response) {
        try {
            // Check if any employees are assigned to this department
            const employeeCount = await Employee.countDocuments({
                departmentId: req.params.id,
                isDeleted: { $ne: true }
            });

            if (employeeCount > 0) {
                return res.status(400).json({
                    success: false,
                    message: `Cannot delete department. ${employeeCount} employee(s) are still assigned to it.`,
                    employeeCount
                });
            }

            const department = await Department.findByIdAndUpdate(req.params.id, { 
                isDeleted: true,
                isActive: false,
                updatedAt: new Date()
            });

            if (!department) {
                return res.status(404).json({
                    success: false,
                    message: 'Department not found'
                });
            }

            res.status(200).json({
                success: true,
                message: 'Department deleted successfully'
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};
