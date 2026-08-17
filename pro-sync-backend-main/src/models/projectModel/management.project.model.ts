import mongoose from 'mongoose';

/**
 * Management Project Schema
 * Simple text-based projects for internal project management
 * Only Super Admin can create/edit/delete
 */
const managementProjectSchema = new mongoose.Schema({
    projectName: {
        type: String,
        required: [true, 'Project name is required'],
        trim: true,
        minlength: [2, 'Project name must be at least 2 characters'],
        maxlength: [200, 'Project name cannot exceed 200 characters']
    },
    description: {
        type: String,
        trim: true,
        maxlength: [500, 'Description cannot exceed 500 characters'],
        default: ''
    },
    category: {
        type: String,
        trim: true,
        maxlength: [50, 'Category cannot exceed 50 characters'],
        default: 'General'
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    createdBy: {
        type: mongoose.Schema.ObjectId,
        required: true,
        ref: "employees"
    },
    updatedBy: {
        type: mongoose.Schema.ObjectId,
        required: true,
        ref: "employees"
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    },
});

// Index for search
managementProjectSchema.index({ projectName: 'text', description: 'text', category: 'text' });
managementProjectSchema.index({ isDeleted: 1 });
managementProjectSchema.index({ category: 1 });

const ManagementProject = mongoose.model('ManagementProject', managementProjectSchema);

export default ManagementProject;
