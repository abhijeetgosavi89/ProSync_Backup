// src/models/UserSession/UserSession.ts
import mongoose, { Document, Schema } from 'mongoose';

/**
 * 🔐 User Session Model
 * Tracks login sessions with device info, location, and revocation support.
 * Used for session management admin page and suspicious login detection.
 */

interface ILocation {
  country?: string;
  city?: string;
  timezone?: string;
  ip?: string;
}

interface IDeviceInfo {
  browser?: string;
  browserVersion?: string;
  os?: string;
  osVersion?: string;
  device?: string; // desktop, mobile, tablet
  isMobile?: boolean;
}

export interface IUserSession extends Document {
  userId: mongoose.Types.ObjectId;
  ipAddress: string;
  userAgent?: string;
  location?: ILocation;
  deviceInfo?: IDeviceInfo;
  loginTime: Date;
  lastActivityAt?: Date;
  logoutTime?: Date;
  isActive: boolean;
  sessionToken?: string;
  // Revocation fields
  revokedAt?: Date;
  revokedBy?: mongoose.Types.ObjectId;
  revokedReason?: string;
  // Suspicious login detection
  isSuspicious?: boolean;
  suspiciousReason?: string;
  // Metadata
  createdAt: Date;
  updatedAt: Date;
}

const userSessionSchema = new Schema<IUserSession>({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'employees',
    required: true
  },
  ipAddress: {
    type: String,
    required: true
  },
  userAgent: String,
  location: {
    country: String,
    city: String,
    timezone: String,
    ip: String
  },
  deviceInfo: {
    browser: String,
    browserVersion: String,
    os: String,
    osVersion: String,
    device: {
      type: String,
      enum: ['desktop', 'mobile', 'tablet', 'unknown'],
      default: 'unknown'
    },
    isMobile: { type: Boolean, default: false }
  },
  loginTime: {
    type: Date,
    default: Date.now
  },
  lastActivityAt: {
    type: Date,
    default: Date.now
  },
  logoutTime: Date,
  isActive: {
    type: Boolean,
    default: true
  },
  sessionToken: String,
  // Revocation fields
  revokedAt: Date,
  revokedBy: {
    type: Schema.Types.ObjectId,
    ref: 'employees'
  },
  revokedReason: String,
  // Suspicious login detection
  isSuspicious: {
    type: Boolean,
    default: false
  },
  suspiciousReason: String
}, {
  timestamps: true
});

// ========== INDEXES FOR PERFORMANCE ==========
userSessionSchema.index({ userId: 1, isActive: 1 });
userSessionSchema.index({ loginTime: -1 });
userSessionSchema.index({ isActive: 1, loginTime: -1 });
userSessionSchema.index({ isSuspicious: 1, isActive: 1 });
userSessionSchema.index({ userId: 1, loginTime: -1 });
userSessionSchema.index({ lastActivityAt: -1 });

// Auto-expire old inactive sessions after 30 days
userSessionSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export default mongoose.model<IUserSession>('UserSession', userSessionSchema);
