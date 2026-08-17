import mongoose, { Schema } from "mongoose";

const coordinatorSchema = new Schema({
    fullName: {
        type: String,
        required: [true, 'Full name is required'],
        trim: true,
        minlength: [2, 'Full name must be at least 2 characters'],
        maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    client: {
        type: Schema.Types.ObjectId,
        ref: 'clients',
        default: null
    },
    firstName: {
        type: String,
        trim: true
    },
    lastName: {
        type: String,
        trim: true
    },
    email: {
        type: String,
        trim: true,
        lowercase: true
    },
    department: {
        type: String,
        trim: true
    },
    designation: {
        type: String,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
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
coordinatorSchema.index({ fullName: 1 });
coordinatorSchema.index({ firstName: 1 });
coordinatorSchema.index({ lastName: 1 });
coordinatorSchema.index({ department: 1 });
coordinatorSchema.index({ isActive: 1 });
coordinatorSchema.index({ isDeleted: 1 });
coordinatorSchema.index({ createdAt: -1 });

// Compound indexes for common queries
coordinatorSchema.index({ isActive: 1, isDeleted: 1 });
coordinatorSchema.index({ department: 1, isActive: 1 });
coordinatorSchema.index({ isDeleted: 1, createdAt: -1 });

// Text index for search functionality
coordinatorSchema.index({
    fullName: 'text',
    firstName: 'text',
    lastName: 'text',
    email: 'text',
    department: 'text',
    designation: 'text'
});

// ========== VIRTUAL FIELDS ==========

// Virtual for display name (for consistency)
coordinatorSchema.virtual('displayName').get(function () {
    return this.fullName;
});

// Virtual for coordinator age in days
coordinatorSchema.virtual('coordinatorAge').get(function () {
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - this.createdAt.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// ========== MIDDLEWARE ==========

// Pre-save middleware to update timestamps
coordinatorSchema.pre('save', function (next) {
    if (!this.isNew) {
        this.updatedAt = new Date();
    }

    // Ensure updatedBy is set for modifications
    if (!this.isNew && !this.updatedBy) {
        this.updatedBy = this.createdBy;
    }

    next();
});

// Pre-save middleware to auto-generate names
coordinatorSchema.pre('save', function (next) {
    // If fullName is provided but firstName/lastName are not, try to split
    if (this.fullName && (!this.firstName || !this.lastName)) {
        const nameParts = this.fullName.trim().split(' ');
        if (nameParts.length >= 2) {
            this.firstName = nameParts[0];
            this.lastName = nameParts.slice(1).join(' ');
        }
    }

    // If firstName and lastName are provided but fullName is not, combine them
    if (this.firstName && this.lastName && !this.fullName) {
        this.fullName = `${this.firstName} ${this.lastName}`;
    }

    next();
});

const Coordinator = mongoose.model("coordinators", coordinatorSchema);

export default Coordinator;
