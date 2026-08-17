import mongoose, { Document, Schema } from "mongoose";

export interface IOrderType extends Document {
    name: string;
    description?: string;
    color: string;
    teams: mongoose.Types.ObjectId[];
    taskCategories: {
        name: string;
        defaultHours: number;
        description?: string;
        isTemplate: boolean;
    }[];
    isActive: boolean;
    createdBy: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const orderTypeSchema = new Schema<IOrderType>({
    name: {
        type: String,
        required: [true, "Order type name is required"],
        unique: true,
        trim: true
    },
    description: {
        type: String,
        required: false,
        trim: true
    },
    color: {
        type: String,
        default: "#3B82F6" // Default Blue
    },
    teams: [{
        type: Schema.Types.ObjectId,
        ref: 'Team'
    }],
    taskCategories: [{
        name: { type: String, required: true },
        defaultHours: { type: Number, default: 0 },
        description: { type: String },
        isTemplate: { type: Boolean, default: true }
    }],
    isActive: {
        type: Boolean,
        default: true
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update the updatedAt field before saving
orderTypeSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

const OrderType = mongoose.model<IOrderType>('OrderType', orderTypeSchema);
export default OrderType;
