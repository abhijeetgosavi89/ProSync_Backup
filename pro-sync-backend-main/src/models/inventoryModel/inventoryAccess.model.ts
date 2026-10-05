import mongoose, { Document, Schema } from "mongoose";

/**
 * Singleton: people Super Developer has delegated the ADMIN (office)
 * inventory to. IT inventory and licenses stay Super Developer only.
 */
export interface IInventoryAccess extends Document {
    key: string;
    adminManagers: { employeeId: mongoose.Types.ObjectId; addedBy?: mongoose.Types.ObjectId; addedAt: Date }[];
}

const schema = new Schema<IInventoryAccess>(
    {
        key: { type: String, default: "inventory-access", unique: true },
        adminManagers: [
            {
                employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
                addedBy: { type: Schema.Types.ObjectId, ref: "employees" },
                addedAt: { type: Date, default: Date.now },
            },
        ],
    },
    { timestamps: true }
);

const InventoryAccess = mongoose.model<IInventoryAccess>("InventoryAccess", schema);
export default InventoryAccess;
