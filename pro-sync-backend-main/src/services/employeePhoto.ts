import crypto from "crypto";
import mongoose from "mongoose";
import EmployeePhoto from "../models/employeePhotoModel/employeePhoto.model";
import Employee from "../models/employeeModel/employee.model";

/**
 * Profile photos.
 * - Stored in `employee_photos` (one per employee) and served by GET /employee-photo/:id.
 * - The employee's `profileImage` holds the URL with a random key. <img> tags can't send the auth
 *   header, so the unguessable key is what stops people enumerating photos; the key changes on
 *   every update, so browsers can cache a photo forever.
 */
export const PHOTO_MAX_BYTES = 300 * 1024;
export const PHOTO_MIMES = ["image/webp", "image/jpeg", "image/png"];

export class PhotoError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}

export const newPhotoKey = () => crypto.randomBytes(16).toString("base64url");
export const photoUrl = (id: string, key: string) => `/employee-photo/${id}?k=${key}`;
export const keyMatches = (want: string, got: string) =>
    typeof got === "string" && got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));

/** Detects the real image type from the bytes (never trust the declared type). */
export function sniffMime(buf: Buffer): string | null {
    if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
    if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
    if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
    return null;
}

/** Accepts a data URL or raw base64; returns the decoded image. */
export function decodeImage(input: string): { buf: Buffer; mime: string } {
    if (typeof input !== "string" || !input) throw new PhotoError("Please choose a photo.");
    const b64 = input.startsWith("data:") ? input.slice(input.indexOf(",") + 1) : input;
    if (b64.length > Math.ceil(PHOTO_MAX_BYTES * 4 / 3) + 8) throw new PhotoError("The photo is too large (max 300 KB after cropping).", 413);
    const buf = Buffer.from(b64, "base64");
    if (!buf.length) throw new PhotoError("The photo could not be read.");
    if (buf.length > PHOTO_MAX_BYTES) throw new PhotoError("The photo is too large (max 300 KB after cropping).", 413);
    const mime = sniffMime(buf);
    if (!mime || !PHOTO_MIMES.includes(mime)) throw new PhotoError("Use a JPG, PNG or WebP image.");
    return { buf, mime };
}

export async function savePhoto(employeeId: string, buf: Buffer, mime: string, actorId?: string, source: "upload" | "bulk-import" = "upload") {
    if (!mongoose.isValidObjectId(employeeId)) throw new PhotoError("Invalid employee id.");
    const emp = await Employee.findById(employeeId).select("_id").lean();
    if (!emp) throw new PhotoError("Employee not found.", 404);
    const at = new Date();
    const key = newPhotoKey();
    await EmployeePhoto.updateOne(
        { employeeId },
        { $set: { data: buf, mime, key, bytes: buf.length, source, updatedAt: at, ...(actorId && mongoose.isValidObjectId(actorId) ? { updatedBy: actorId } : {}) } },
        { upsert: true }
    );
    const url = photoUrl(String(employeeId), key);
    await Employee.updateOne({ _id: employeeId }, { $set: { profileImage: url } });
    return url;
}

export async function removePhoto(employeeId: string) {
    if (!mongoose.isValidObjectId(employeeId)) throw new PhotoError("Invalid employee id.");
    await EmployeePhoto.deleteOne({ employeeId });
    await Employee.updateOne({ _id: employeeId }, { $set: { profileImage: "" } });
}
