import crypto from "crypto";

/**
 * Field-level encryption for personal identifiers (Aadhaar, PAN, bank account).
 *
 * - AES-256-GCM with a random 12-byte IV per value; output "v1:<iv>:<tag>:<cipher>" (base64).
 * - A keyed HMAC-SHA256 of the normalised value supports uniqueness checks
 *   without decrypting anything.
 * - The key comes from PII_ENCRYPTION_KEY (32 bytes, base64 or 64 hex chars).
 *
 * Fails closed: without a valid key, encrypt/decrypt throw PiiKeyMissingError
 * and the HR private-data endpoints answer 503 rather than storing plain text.
 */

export class PiiKeyMissingError extends Error {
    constructor() {
        super("PII_ENCRYPTION_KEY is not configured. Private employee data is disabled until it is set.");
    }
}

let cachedKey: Buffer | null | undefined;

function loadKey(): Buffer | null {
    if (cachedKey !== undefined) return cachedKey;
    const raw = (process.env.PII_ENCRYPTION_KEY || "").trim();
    let key: Buffer | null = null;
    if (/^[0-9a-fA-F]{64}$/.test(raw)) key = Buffer.from(raw, "hex");
    else if (raw) {
        const b = Buffer.from(raw, "base64");
        if (b.length === 32) key = b;
    }
    cachedKey = key;
    return key;
}

export function isPiiKeyConfigured(): boolean {
    return loadKey() !== null;
}

function requireKey(): Buffer {
    const key = loadKey();
    if (!key) throw new PiiKeyMissingError();
    return key;
}

export function encrypt(plain: string): string {
    const key = requireKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

export function decrypt(payload: string): string {
    const key = requireKey();
    const [version, ivB64, tagB64, dataB64] = String(payload || "").split(":");
    if (version !== "v1" || !ivB64 || !tagB64 || dataB64 === undefined) throw new Error("Unrecognised encrypted value");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]).toString("utf8");
}

/** Keyed hash of the normalised value — stable across encryptions, useless without the key. */
export function hmac(value: string): string {
    const key = requireKey();
    return crypto.createHmac("sha256", key).update(normalise(value)).digest("hex");
}

export function normalise(value: string): string {
    return String(value || "").replace(/[\s-]/g, "").toUpperCase();
}

export function last4(value: string): string {
    return normalise(value).slice(-4);
}

// ─── Indian identifier validation ────────────────────────────────────

const VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function verhoeffValid(num: string): boolean {
    let c = 0;
    const digits = num.split("").reverse().map(Number);
    for (let i = 0; i < digits.length; i++) c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
    return c === 0;
}

/** 12 digits, cannot start with 0 or 1, valid Verhoeff checksum. */
export function isValidAadhaar(value: string): boolean {
    const v = normalise(value);
    return /^[2-9]\d{11}$/.test(v) && verhoeffValid(v);
}

export function isValidPan(value: string): boolean {
    return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalise(value));
}

export function isValidIfsc(value: string): boolean {
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalise(value));
}

export function isValidBankAccount(value: string): boolean {
    return /^\d{9,18}$/.test(normalise(value));
}

export function maskAadhaar(l4?: string): string {
    return l4 ? `XXXX XXXX ${l4}` : "";
}

export function maskPan(l4?: string): string {
    return l4 ? `XXXXXX${l4}` : "";
}

export function maskAccount(l4?: string): string {
    return l4 ? `XXXXXXXX${l4}` : "";
}
