import mongoose from 'mongoose';

// Define constants for validation
const USER_ROLES = ['employee', 'Admin', 'Manager', 'Super', 'Guest', 'Super Developer'];
const GENDERS = ['male', 'female', 'other', 'prefer-not-to-say'];

const employeeSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    minlength: [2, 'First name must be at least 2 characters'],
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  middleName: {
    type: String,
    required: false,   // ✅ Not all employees have a middle name
    default: '',       // Default to empty string
    trim: true,
    maxlength: [50, 'Middle name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    minlength: [2, 'Last name must be at least 2 characters'],
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Please enter a valid email address']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    maxlength: [128, 'Password cannot exceed 128 characters']
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true,
    maxlength: [100, 'Department name cannot exceed 100 characters'],
  },
  departmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    default: null,
    required: false
  },
  userRole: {
    type: String,
    enum: {
      values: USER_ROLES,
      message: '{VALUE} is not a valid user role. Must be one of: ' + USER_ROLES.join(', ')
    },
    default: "employee",
  },
  assignedClients: {
    type: [String],
    default: [],
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  dateOfJoining: {
    type: Date,
    default: Date.now,
    required: [true, 'Date of joining is required'],
    validate: {
      validator: function (value: Date) {
        return value <= new Date();
      },
      message: 'Date of joining cannot be in the future'
    }
  },
  dateOfConfirmation: {
    type: Date,
    default: null,
    validate: {
      validator: function (this: any, value: Date | null) {
        // Relaxed validation: only check if both dates exist and are valid objects
        if (!value || !this || !this.dateOfJoining) return true;
        try {
          const joiningDate = new Date(this.dateOfJoining);
          return value >= joiningDate;
        } catch (e) {
          return true; // Don't block if date parsing fails
        }
      },
      message: 'Date of confirmation cannot be before date of joining'
    }
  },
  gender: {
    type: String,
    required: [true, 'Gender is required'],
    enum: {
      values: GENDERS,
      message: '{VALUE} is not a valid gender. Must be one of: ' + GENDERS.join(', ')
    }
  },
  workLog: [{
    date: {
      type: Date,
      required: false,
      default: () => {
        const date = new Date();
        return new Date(date.setUTCHours(0, 0, 0, 0));
      }
    },
    totalHours: {
      type: Number,
      required: false,
      default: 9,
      min: [0, 'Total hours cannot be negative'],
      max: [9, 'Total hours cannot exceed 9 hours']
    },
    // Hours really booked on tasks that day (can exceed 9 when someone is over-booked); kept by services/task/hoursLedger
    bookedHours: { type: Number, required: false }
  }],
  color: {
    type: String,
    required: [true, 'Color is required'],
    match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be in hex format (#RRGGBB)']
  },
  initials: {
    type: String,
    required: [true, 'Initials are required'],
    trim: true,
    uppercase: true,
    minlength: [2, 'Initials must be at least 2 characters'],
    maxlength: [4, 'Initials cannot exceed 4 characters']
  },
  pushTokenId: {
    type: String,
    required: false,
    default: '',
    trim: true,
    maxlength: [500, 'Push token ID too long']
  },
  designation: {
    type: String,
    required: [true, 'Designation is required'],
    trim: true,
    minlength: [2, 'Designation must be at least 2 characters'],
    maxlength: [100, 'Designation cannot exceed 100 characters']
  },
  otp: {
    type: Number,
    required: false,
    expires: '10m',
    min: [100000, 'OTP must be 6 digits'],
    max: [999999, 'OTP must be 6 digits']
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
  },
  lastLoginAt: {
    type: Date,
    default: Date.now
  },
  // ✅ Real-time Presence Tracking
  presenceStatus: {
    type: String,
    enum: ['online', 'away', 'offline'],
    default: 'offline'
  },
  lastSeenAt: {
    type: Date,
    default: null
  },
  lastActivityAt: {
    type: Date,
    default: null
  },
  fcmDevice: {
    type: String,
  },
  fcmBrowser: { type: String },
  fcmLastUpdated: { type: Date },
  lastBrowserData: { type: String },
  // ✅ User Theme Preference
  themePreference: {
    type: String,
    enum: ['light', 'dark', 'system'],
    default: 'system'
  },
  // ✅ Date of birth — personal data, so treat it carefully.
  // Only day/month should be exposed to non-HR roles; the year is stored for
  // age/records but must not be surfaced in the celebration banner.
  dateOfBirth: {
    type: Date,
    validate: {
      validator: function (value: Date) {
        if (!value) return true;
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);
        return value <= endOfToday;
      },
      message: 'Date of birth cannot be in the future'
    }
  },
  // ✅ Celebration visibility — opt-in by design. Some people actively dislike
  // company-wide birthday announcements, so nothing is shared unless enabled.
  // Per-user UI layout preferences (column order/visibility, view mode…), keyed by screen. See router/uiPrefs.routes.ts.
  uiPrefs: { type: mongoose.Schema.Types.Mixed, default: {} },
  // Signed, versioned URL of the profile photo (GET /employee-photo/:id). Empty = no photo.
  profileImage: { type: String, default: "" },
  celebrationPreferences: {
    showBirthday: { type: Boolean, default: true },
    showAnniversary: { type: Boolean, default: true },
    allowWishes: { type: Boolean, default: true },
  },
  // ✅ Biometric Attendance Integration
  biometricId: {
    type: String,
    unique: true,
    sparse: true,   // Allows multiple nulls (not all employees may have biometric)
    trim: true,
    default: undefined
  },
  // ✅ Reporting hierarchy (for regularisation approvals)
  reportingTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'employees',
    default: null
  },
  // ✅ Probation & employment lifecycle (Core HR)
  probationEndDate: { type: Date, default: null },
  confirmationStatus: {
    type: String,
    enum: ['on_probation', 'extended', 'confirmed', 'not_applicable'],
    default: undefined
  },
  employmentStatus: {
    type: String,
    enum: ['active', 'notice', 'exited'],
    default: 'active'
  },
  // ✅ HR onboarding wizard — service/shared accounts can be exempted by Super Developer
  onboardingExempt: {
    type: Boolean,
    default: false
  },
}, {
  versionKey: false,
  toJSON: {
    virtuals: true,
    transform: function (doc: any, ret: any) {
      delete ret.password;
      delete ret.otp;
      return ret;
    }
  },
  toObject: { virtuals: true }
});

// ========== INDEXES FOR PERFORMANCE ==========

employeeSchema.index({ department: 1 });
employeeSchema.index({ userRole: 1 });
employeeSchema.index({ isDeleted: 1 });
employeeSchema.index({ dateOfJoining: -1 });
employeeSchema.index({ createdAt: -1 });
employeeSchema.index({ lastLoginAt: -1 });

// Compound indexes for common queries
employeeSchema.index({ department: 1, isDeleted: 1 });
employeeSchema.index({ userRole: 1, isDeleted: 1 });
employeeSchema.index({ isDeleted: 1, dateOfJoining: -1 });
employeeSchema.index({ department: 1, userRole: 1, isDeleted: 1 });
// Biometric mapping lookups: { isDeleted: false, biometricId: ... }
employeeSchema.index({ isDeleted: 1, biometricId: 1 });

// ✅ Index for workLog date lookups (critical for task creation performance)
employeeSchema.index({ 'workLog.date': 1 });

// Text index for search functionality
employeeSchema.index({
  firstName: 'text',
  lastName: 'text',
  email: 'text',
  designation: 'text'
});

// ========== VIRTUAL FIELDS ==========

employeeSchema.virtual('fullName').get(function () {
  return `${this.firstName} ${this.middleName} ${this.lastName}`.replace(/\s+/g, ' ').trim();
});

employeeSchema.virtual('displayName').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

// ========== MIDDLEWARE ==========

employeeSchema.pre('save', function (next) {
  if (!this.isNew) {
    this.updatedAt = new Date();
  }

  // ✅ Generate 3-letter initials from First + Middle + Last name
  if (this.isModified('firstName') || this.isModified('middleName') || this.isModified('lastName')) {
    const first = this.firstName?.charAt(0) || '';
    const middle = this.middleName?.charAt(0) || '';
    const last = this.lastName?.charAt(0) || '';
    this.initials = (first + middle + last).toUpperCase();
  }

  if (!this.isNew && !this.updatedBy) {
    this.updatedBy = this.createdBy;
  }

  next();
});

employeeSchema.pre('save', async function (next) {
  if (this.isModified('password') && !this.password.startsWith('$')) {
    // Add your password hashing logic here
    // const bcrypt = require('bcrypt');
    // this.password = await bcrypt.hash(this.password, 10);
  }
  next();
});

const Employee = mongoose.model('employees', employeeSchema);

// Register 'Employee' alias if not registered, so schemas referencing 'Employee' resolve properly
if (!mongoose.models.Employee) {
  mongoose.model('Employee', employeeSchema);
}

export default Employee;
