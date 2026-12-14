import mongoose from 'mongoose';

/**
 * IT Project Schema
 * Text-based projects for IT management.
 * Only Super Admin and Super Developer can create/edit/delete/view.
 */
const itProjectSchema = new mongoose.Schema({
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
    // "support" = IT Support projects (the default), "development" = Development projects (see services/it/projectKind.ts)
    projectKind: {
        type: String,
        enum: ['support', 'development'],
        default: 'support'
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    // Feedback post this project was started from ("Track as project"); its tasks are the versions v1, v2…
    sourcePostId: {
        type: mongoose.Schema.ObjectId,
        ref: "ForumPost",
        default: undefined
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
itProjectSchema.index({ projectName: 'text', description: 'text', category: 'text' });
itProjectSchema.index({ isDeleted: 1, projectKind: 1 });
itProjectSchema.index({ category: 1 });

const ITProject = mongoose.model('ITProject', itProjectSchema);

export default ITProject;
