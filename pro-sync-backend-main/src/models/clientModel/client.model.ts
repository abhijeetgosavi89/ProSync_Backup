import mongoose from "mongoose";

const clientSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Client name is required"],
      trim: true,
      minlength: [2, "Client name must be at least 2 characters"],
      maxlength: [100, "Client name cannot exceed 100 characters"],
    },
    shortName: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [10, "Short name cannot exceed 10 characters"],
    },
    teams: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
    }],
    department: [
      {
        type: String,
        required: [true, "Department name is required"],
        trim: true,
        minlength: [2, "Department name must be at least 2 characters"],
        maxlength: [100, "Department name cannot exceed 100 characters"],
      },
    ],
    email: {
      type: String,
      required: [true, "Email is required"],
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        "Please enter a valid email address",
      ],
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
      minlength: [10, "Phone number must be at least 10 characters"],
      maxlength: [15, "Phone number cannot exceed 15 characters"],
      match: [/^[\+]?[0-9\-\(\)\s]+$/, "Please enter a valid phone number"],
    },
    address: {
      type: String,
      required: [true, "Street address is required"],
      trim: true,
      maxlength: [200, "Street address cannot exceed 200 characters"],
    },
    active: {
      type: Boolean,
      default: true,
    },
    // 2nd QC – Rework Cause Verification ("Task Review Form") when a task is marked Completed:
    //   mandatory — must be filled before saving; optional — shown, can be skipped; off — not shown.
    // Clients saved before this field existed: taskReviewFormEnabled=true → mandatory, else optional.
    taskReviewFormMode: {
      type: String,
      enum: ["mandatory", "optional", "off"],
      default: "optional",
    },
    /** @deprecated superseded by taskReviewFormMode; kept so older records resolve correctly. */
    taskReviewFormEnabled: {
      type: Boolean,
      default: false,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "employees",
      required: [true, "Creator is required"],
      immutable: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "employees",
      required: [true, "Updater is required"],
    },
  },
  {
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: function (_: any, ret: any) {
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

// ========== INDEXES FOR PERFORMANCE ==========

// Single field indexes
clientSchema.index({ name: 1 });
clientSchema.index({ email: 1 });
clientSchema.index({ active: 1 });
clientSchema.index({ isDeleted: 1 });
clientSchema.index({ createdAt: -1 });
clientSchema.index({ "address.city": 1 });
clientSchema.index({ "address.state": 1 });

// Compound indexes for common queries
clientSchema.index({ active: 1, isDeleted: 1 });
clientSchema.index({ name: 1, active: 1 });
clientSchema.index({ isDeleted: 1, createdAt: -1 });

// Text index for search functionality
clientSchema.index({
  name: "text",
  email: "text",
  department: "text",
  "address.street": "text",
  "address.city": "text",
});

// ========== VIRTUAL FIELDS ==========

// Virtual for full address
// clientSchema.virtual("fullAddress").get(function () {
//   const address: {
//     street?: string;
//     city?: string;
//     state?: string;
//     zipCode?: string;
//     country?: string;
//   } = this.address ?? {};
//   const street = address.street ?? "";
//   const city = address.city ?? "";
//   const state = address.state ?? "";
//   const zipCode = address.zipCode ?? "";
//   const country = address.country ?? "";
//   return `${street}, ${city}, ${state} ${zipCode}, ${country}`;
// });

// Virtual for client age in days
clientSchema.virtual("clientAge").get(function () {
  if (!this.createdAt) return 0;
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - this.createdAt.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Virtual for department count
clientSchema.virtual("departmentCount").get(function () {
  return this.department ? this.department.length : 0;
});

// ========== MIDDLEWARE ==========

// Pre-save middleware to update timestamps
clientSchema.pre("save", function (next) {
  if (!this.isNew) {
    this.updatedAt = new Date();
  }

  // Ensure updatedBy is set for modifications
  if (!this.isNew && !this.updatedBy) {
    this.updatedBy = this.createdBy;
  }

  // Validate and clean department array
  if (this.department && Array.isArray(this.department)) {
    if (this.department.length === 0) {
      this.department = undefined;
    } else {
      // Remove empty strings and duplicates
      this.department = [
        ...new Set(this.department.filter((dept: any) => dept && typeof dept === 'string' && dept.trim().length > 0))
      ];
    }
  }
  next();
});

const Client = mongoose.model("clients", clientSchema);

export default Client;
