import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema({
  projectDate: { 
    type: Date, 
    default: Date.now,
    required: [true, 'Project date is required'],
  },
  projectName: { 
    type: String, 
    required: [true, 'Project name is required'],
    trim: true,
    minlength: [1, 'Project name must be at least 3 characters'],
    maxlength: [200, 'Project name cannot exceed 200 characters'],
  },
  projectNumber: { 
    type: String, 
    required: [true, 'Project number is required'],
    unique: true,
    trim: true,
    uppercase: true,
    index: true,
    minlength: [1, 'Project number must be at least 3 characters'],
    maxlength: [50, 'Project number cannot exceed 50 characters'],
    // match: [/^[A-Z0-9\-_]+$/, 'Project number can only contain uppercase letters, numbers, hyphens and underscores']
  },
  clientName: {
    type: String, 
    required: [true, 'Client name is required'],
    trim: true,
    minlength: [2, 'Client name must be at least 2 characters'],
    maxlength: [100, 'Client name cannot exceed 100 characters'],
  },
  clientDepartment: {
    type: String, 
    required: [true, 'Client department is required'],
    trim: true,
    minlength: [2, 'Client department must be at least 2 characters'],
    maxlength: [100, 'Client department cannot exceed 100 characters'],
  },
  clientId: {
    type: mongoose.Schema.Types.ObjectId, 
    required: [true, 'Client ID is required'], 
    ref: "clients",
  },
  projectType: {
    type: String, 
    required: [true, 'Project type is required'],
    trim: true,
    minlength: [2, 'Project type must be at least 2 characters'],
    maxlength: [100, 'Project type cannot exceed 100 characters'],
  },
  // Extra QuickBase keys (billing numbers / job names) that mean this project — for odd cases such as
  // a billing number that holds a date or a ProSync number of "TBD". Used by services/quickbase/match.ts.
  qbKeys: { type: [String], default: undefined },
  // Linked Projects: symmetric peer-linking for project number changes
  // When a project number changes, the old and new project are linked together
  // so that all their tasks can be viewed/searched as one unified project.
  linkedProjectIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'projects',
  }],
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
    transform: function(doc: any, ret: any) {
      return ret;
    }
  },
  toObject: { virtuals: true }
});

// ========== INDEXES FOR PERFORMANCE ==========

// Single field indexes
projectSchema.index({ projectName: 1 });
projectSchema.index({ clientName: 1 });
projectSchema.index({ clientDepartment: 1 });
projectSchema.index({ clientId: 1 });
projectSchema.index({ projectType: 1 });
projectSchema.index({ projectDate: -1 });
projectSchema.index({ isDeleted: 1 });
projectSchema.index({ createdAt: -1 });
projectSchema.index({ linkedProjectIds: 1 });
projectSchema.index({ qbKeys: 1 }, { sparse: true });

// Compound indexes for common queries
projectSchema.index({ clientId: 1, isDeleted: 1 });
projectSchema.index({ clientName: 1, isDeleted: 1 });
projectSchema.index({ projectType: 1, isDeleted: 1 });
projectSchema.index({ isDeleted: 1, projectDate: -1 });
projectSchema.index({ clientId: 1, clientDepartment: 1 });
projectSchema.index({ createdBy: 1, isDeleted: 1 });

// Text index for search functionality
projectSchema.index({ 
  projectName: 'text',
  projectNumber: 'text', 
  clientName: 'text',
  clientDepartment: 'text',
  projectType: 'text'
});

// ========== VIRTUAL FIELDS ==========

// Virtual for project display name (number + name)
projectSchema.virtual('displayName').get(function() {
  return `${this.projectNumber} - ${this.projectName}`;
});

// Virtual for project age in days
projectSchema.virtual('projectAge').get(function() {
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - this.projectDate.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// ========== MIDDLEWARE ==========

// Pre-save middleware to update timestamps
projectSchema.pre('save', function(next) {
  if (!this.isNew) {
    this.updatedAt = new Date();
  }
  
  // Ensure updatedBy is set for modifications
  if (!this.isNew && !this.updatedBy) {
    this.updatedBy = this.createdBy;
  }
  
  next();
});

// Pre-save middleware to generate project number if not provided
projectSchema.pre('save', function(next) {
  if (this.isNew && !this.projectNumber) {
    // Generate project number: PROJ-YYYYMMDD-XXX format
    const date = new Date();
    const dateStr = date.getFullYear().toString() + 
                   (date.getMonth() + 1).toString().padStart(2, '0') + 
                   date.getDate().toString().padStart(2, '0');
    
    const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.projectNumber = `PROJ-${dateStr}-${randomSuffix}`;
  }
  next();
});

const Project = mongoose.model('projects', projectSchema);

export default Project;
