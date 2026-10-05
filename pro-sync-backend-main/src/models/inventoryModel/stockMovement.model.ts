import mongoose, { Document, Schema } from "mongoose";

/**
 * Ledger for consumable stock. Every change to a consumable's on-hand
 * quantity writes one row, so "who took what, when" is always answerable and
 * the balance can be reconstructed.
 *
 *   receive   +qty   stock arrived (GRN / invoice)
 *   issue     −qty   handed to an employee / department
 *   return    +qty   unused stock came back
 *   adjust    ±qty   stock-take correction
 *   write_off −qty   damaged / expired
 */

export type MovementType = "receive" | "issue" | "return" | "adjust" | "write_off";

export interface IStockMovement extends Document {
    assetId: mongoose.Types.ObjectId;
    type: MovementType;
    /** Signed change to on-hand quantity. */
    qty: number;
    balanceAfter: number;
    unitCost?: number;
    employeeId?: mongoose.Types.ObjectId;
    department?: string;
    requestId?: mongoose.Types.ObjectId;
    reference?: string;
    notes?: string;
    by?: mongoose.Types.ObjectId;
    createdAt: Date;
}

const schema = new Schema<IStockMovement>(
    {
        assetId: { type: Schema.Types.ObjectId, ref: "Asset", required: true },
        type: { type: String, enum: ["receive", "issue", "return", "adjust", "write_off"], required: true },
        qty: { type: Number, required: true },
        balanceAfter: { type: Number, required: true },
        unitCost: { type: Number, min: 0 },
        employeeId: { type: Schema.Types.ObjectId, ref: "employees" },
        department: { type: String, trim: true },
        requestId: { type: Schema.Types.ObjectId, ref: "ItemRequest" },
        reference: { type: String, trim: true },
        notes: { type: String, trim: true },
        by: { type: Schema.Types.ObjectId, ref: "employees" },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

schema.index({ assetId: 1, createdAt: -1 });
schema.index({ type: 1, createdAt: -1 });
schema.index({ employeeId: 1, createdAt: -1 });

const StockMovement = mongoose.model<IStockMovement>("StockMovement", schema);
export default StockMovement;
