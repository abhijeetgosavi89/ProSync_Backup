// lib/validations/schemas.js
// ✅ Zod validation schemas for PROSync forms
import { z } from "zod";

// ===========================================
// Task Schemas
// ===========================================

export const taskSchema = z.object({
    projectId: z.string().min(1, "Project is required"),
    assignDate: z.date({
        required_error: "Assign date is required",
        invalid_type_error: "Invalid date",
    }),
    dueDate: z.date({
        required_error: "Due date is required",
        invalid_type_error: "Invalid date",
    }),
    taskType: z.enum(["New", "Revision", "Legacy", "Rework", "Additional"], {
        errorMap: () => ({ message: "Please select a valid task type" }),
    }),
    priority: z.enum(["High", "Moderate", "Low"], {
        errorMap: () => ({ message: "Please select a valid priority" }),
    }),
    orderType: z.array(z.string()).optional(),
    draftingStatus: z.enum([
        "Pending",
        "In Progress",
        "On Hold",
        "Completed",
        "Delivered",
        "Not Started",
    ]).optional(),
    panels: z.number().min(0, "Panels must be 0 or more").optional(),
    sheets: z.number().min(0, "Sheets must be 0 or more").optional(),
    employees: z.array(z.object({
        employeeId: z.string().min(1, "Employee ID is required"),
        workType: z.string().optional(),
    })).min(1, "At least one employee is required"),
}).refine((data) => data.dueDate >= data.assignDate, {
    message: "Due date must be on or after assign date",
    path: ["dueDate"],
});

export const taskEmployeeSchema = z.object({
    employeeId: z.string().min(1, "Employee is required"),
    workType: z.string().optional(),
    hours: z.number().min(0).max(24, "Hours cannot exceed 24").optional(),
});

// ===========================================
// Employee Schemas
// ===========================================

export const employeeSchema = z.object({
    name: z.string()
        .min(2, "Name must be at least 2 characters")
        .max(100, "Name cannot exceed 100 characters"),
    email: z.string()
        .email("Please enter a valid email address"),
    phone: z.string()
        .regex(/^\+?[0-9]{10,15}$/, "Please enter a valid phone number")
        .optional()
        .or(z.literal("")),
    employeeId: z.string()
        .min(1, "Employee ID is required")
        .max(20, "Employee ID cannot exceed 20 characters"),
    designation: z.string()
        .min(1, "Designation is required"),
    department: z.string()
        .min(1, "Department is required"),
    joiningDate: z.date({
        required_error: "Joining date is required",
    }),
    userRole: z.enum(["Employee", "Admin", "Super", "Super Developer"], {
        errorMap: () => ({ message: "Please select a valid role" }),
    }),
    gender: z.enum(["Male", "Female", "Other"]).optional(),
    isActive: z.boolean().default(true),
});

// ===========================================
// Project Schemas
// ===========================================

export const projectSchema = z.object({
    projectName: z.string()
        .min(2, "Project name must be at least 2 characters")
        .max(200, "Project name cannot exceed 200 characters"),
    projectNumber: z.string()
        .min(1, "Project number is required")
        .max(50, "Project number cannot exceed 50 characters"),
    clientName: z.string()
        .min(1, "Client name is required"),
    clientId: z.string().optional(),
    projectType: z.string()
        .min(1, "Project type is required"),
    startDate: z.date().optional(),
    dueDate: z.date().optional(),
    description: z.string().max(1000, "Description cannot exceed 1000 characters").optional(),
    status: z.enum(["Active", "On Hold", "Completed", "Cancelled"]).default("Active"),
});

// ===========================================
// Error/QC Schemas
// ===========================================

export const errorSchema = z.object({
    errorCode: z.string()
        .min(1, "Error code is required")
        .max(20, "Error code cannot exceed 20 characters"),
    errorName: z.string()
        .min(2, "Error name must be at least 2 characters")
        .max(100, "Error name cannot exceed 100 characters"),
    category: z.string()
        .min(1, "Category is required"),
    severity: z.enum(["Low", "Medium", "High", "Critical"], {
        errorMap: () => ({ message: "Please select a severity level" }),
    }),
    description: z.string().max(500).optional(),
    isActive: z.boolean().default(true),
});

// ===========================================
// Work Log Schema
// ===========================================

export const workLogSchema = z.object({
    date: z.date({
        required_error: "Date is required",
    }),
    hours: z.number()
        .min(0.25, "Minimum 15 minutes (0.25 hours)")
        .max(24, "Hours cannot exceed 24"),
    description: z.string()
        .min(1, "Description is required")
        .max(500, "Description cannot exceed 500 characters"),
    taskId: z.string().optional(),
});

// ===========================================
// Order Type Schema
// ===========================================

export const orderTypeSchema = z.object({
    name: z.string()
        .min(1, "Name is required")
        .max(50, "Name cannot exceed 50 characters"),
    color: z.string()
        .regex(/^#[0-9A-Fa-f]{6}$/, "Please enter a valid hex color"),
    isActive: z.boolean().default(true),
});

// ===========================================
// Login Schema
// ===========================================

export const loginSchema = z.object({
    email: z.string()
        .email("Please enter a valid email address"),
    password: z.string()
        .min(6, "Password must be at least 6 characters"),
});

// ===========================================
// Helper function to validate form data
// ===========================================

export function validateForm(schema, data) {
    const result = schema.safeParse(data);

    if (result.success) {
        return { success: true, data: result.data, errors: null };
    }

    // Format errors into a simple object
    const errors = {};
    result.error.issues.forEach((issue) => {
        const path = issue.path.join(".");
        if (!errors[path]) {
            errors[path] = issue.message;
        }
    });

    return { success: false, data: null, errors };
}

// ===========================================
// Real-time field validation helper
// ===========================================

export function validateField(schema, fieldName, value) {
    try {
        const fieldSchema = schema.shape[fieldName];
        if (!fieldSchema) return null;

        fieldSchema.parse(value);
        return null; // No error
    } catch (error) {
        if (error.issues && error.issues.length > 0) {
            return error.issues[0].message;
        }
        return "Invalid value";
    }
}
