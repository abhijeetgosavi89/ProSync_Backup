// Push Token Model for Web Push subscriptions
import mongoose, { Schema, Document } from 'mongoose';

interface IPushToken extends Document {
    userId: mongoose.Types.ObjectId;
    subscription: {
        endpoint: string;
        keys: {
            p256dh: string;
            auth: string;
        };
    };
    device: string;
    browser?: string;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const PushTokenSchema = new Schema<IPushToken>({
    userId: {
        type: Schema.Types.ObjectId,
        ref: 'Employee',
        required: true
        // index: true - Covered by compound index below
    },
    subscription: {
        endpoint: { type: String, required: true },
        keys: {
            p256dh: { type: String, required: true },
            auth: { type: String, required: true }
        }
    },
    device: {
        type: String,
        enum: ['web', 'mobile', 'desktop'],
        default: 'web'
    },
    browser: String,
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Compound index for faster lookups
PushTokenSchema.index({ userId: 1, 'subscription.endpoint': 1 }, { unique: true });

const PushToken = mongoose.model<IPushToken>('PushToken', PushTokenSchema);

export default PushToken;
