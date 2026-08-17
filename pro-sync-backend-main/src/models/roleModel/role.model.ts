import mongoose from "mongoose";

const roleSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Role name is required"],
            unique: true,
            trim: true,
            minlength: [2, "Role name must be at least 2 characters"],
            maxlength: [50, "Role name cannot exceed 50 characters"],
        },
        description: {
            type: String,
            trim: true,
            maxlength: [200, "Description cannot exceed 200 characters"],
        },
        isSystemRole: {
            type: Boolean,
            default: false, // System roles (Admin, Super) cannot be deleted
        },
        permissions: {
            type: [String], // e.g. ['dashboard.view', 'employee.create']
            default: [],
        },
        clientAccess: {
            accessType: {
                type: String,
                enum: ["ALL", "SPECIFIC"],
                default: "ALL",
            },
            specificClientIds: [
                {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "clients",
                },
            ],
            canCreate: {
                type: Boolean,
                default: false,
            },
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "employees",
            required: false, // System roles might not have creator
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "employees",
            required: false,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

// Indexes
// roleSchema.index({ name: 1 }); // Already indexed by unique: true

const Role = mongoose.model("roles", roleSchema);

export default Role;
