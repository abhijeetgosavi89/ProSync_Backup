import mongoose, { Document, Schema } from "mongoose";

/**
 * Profile photo, stored apart from the employee document so user lists stay light.
 * Images are small square avatars (≈256px WebP/JPEG, ≤ 300 KB) — see services/employeePhoto.ts.
 */
export interface IEmployeePhoto extends Document {
    employeeId: mongoose.Types.ObjectId;
    data: Buffer;
    mime: string;
    /** Random key in the photo URL: unguessable, and new on every update (cache-busting). */
    key: string;
    bytes: number;
    source: "upload" | "bulk-import";
    updatedBy?: mongoose.Types.ObjectId;
    updatedAt: Date;
}

const employeePhotoSchema = new Schema<IEmployeePhoto>({
    employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true, unique: true },
    data: { type: Buffer, required: true },
    mime: { type: String, required: true },
    key: { type: String, required: true },
    bytes: { type: Number, required: true },
    source: { type: String, enum: ["upload", "bulk-import"], default: "upload" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },
    updatedAt: { type: Date, default: Date.now },
}, { collection: "employee_photos" });

const EmployeePhoto = mongoose.model<IEmployeePhoto>("EmployeePhoto", employeePhotoSchema);
export default EmployeePhoto;
