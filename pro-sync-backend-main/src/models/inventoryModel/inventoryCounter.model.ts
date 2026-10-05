import mongoose, { Schema } from "mongoose";

/** Atomic per-prefix sequence for asset tags (STP-LAP-0001, STP-LAP-0002, …). */
const inventoryCounterSchema = new Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
});

const InventoryCounter = mongoose.model("InventoryCounter", inventoryCounterSchema);
export default InventoryCounter;
