import mongoose from "mongoose";

const errorSchema = new mongoose.Schema({
    description: {
        type: String,
        required: [true, 'Error description is required'],
        trim: true,
        minlength: [3, 'Description must be at least 3 characters'],
        maxlength: [500, 'Description cannot exceed 500 characters']
    },
    errorTypeId: {
        type: String,
        required: [true, 'Error type ID is required'],
        unique: true,
        trim: true,
        uppercase: true,
        minlength: [2, 'Error type ID must be at least 2 characters'],
        maxlength: [20, 'Error type ID cannot exceed 20 characters'],
        match: [/^[A-Z0-9\-_]+$/, 'Error type ID can only contain uppercase letters, numbers, hyphens and underscores']
    },
    category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ErrorCategory',
        required: false, // Optional - errors without category show as "Uncategorized"
    },
    textColor: {
        type: String,
        required: [true, 'Text color is required'],
        match: [/^#[0-9A-Fa-f]{6}$/, 'Text color must be in hex format (#RRGGBB)']
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
    // false = disabled: not offered when adding errors to tasks; everything already recorded, reports and stats keep it
    isActive: {
        type: Boolean,
        default: true,
    },
    disabledAt: { type: Date, default: null },
    disabledBy: { type: mongoose.Schema.Types.ObjectId, ref: "employees", default: null },
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "employees",
        required: [true, 'Creator is required'],
        immutable: true
    },
    updatedAt: {
        type: Date,
        default: Date.now
    },
    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "employees",
        required: [true, 'Updater is required']
    }
}, {
    versionKey: false,
    toJSON: {
        virtuals: true,
        transform: function (doc: any, ret: any) {
            return ret;
        }
    },
    toObject: { virtuals: true }
});

// ========== INDEXES FOR PERFORMANCE ==========

// Single field indexes
errorSchema.index({ category: 1 });
errorSchema.index({ isDeleted: 1 });
errorSchema.index({ createdAt: -1 });

// Compound indexes for common queries
errorSchema.index({ category: 1, isDeleted: 1 });
errorSchema.index({ isDeleted: 1, createdAt: -1 });

// Text index for search functionality
errorSchema.index({
    description: 'text',
    errorTypeId: 'text'
});

// ========== VIRTUAL FIELDS ==========

// Virtual for display name (errorTypeId + description)
errorSchema.virtual('displayName').get(function () {
    return `${this.errorTypeId} - ${this.description}`;
});

// Virtual for error age in days
errorSchema.virtual('errorAge').get(function () {
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - this.createdAt.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// ========== MIDDLEWARE ==========

// Pre-save middleware to update timestamps
errorSchema.pre('save', function (next) {
    if (!this.isNew) {
        this.updatedAt = new Date();
    }

    // Ensure updatedBy is set for modifications
    if (!this.isNew && !this.updatedBy) {
        this.updatedBy = this.createdBy;
    }

    next();
});

// Pre-save middleware to auto-generate errorTypeId if not provided
errorSchema.pre('save', function (next) {
    if (this.isNew && !this.errorTypeId) {
        // Generate error type ID: ERR-XXX format
        const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        this.errorTypeId = `ERR-${randomSuffix}`;
    }
    next();
});

const Error = mongoose.model("errors", errorSchema);

export default Error;
