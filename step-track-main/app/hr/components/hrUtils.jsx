/** Shared labels/colours for HR screens. */

import axios from "axios";
import { addToast } from "@heroui/toast";
import { resolveApiUrl } from "@/app/assets/apicall";

export const ONBOARDING_BADGE = {
    submitted: { label: "Completed", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
    draft: { label: "In progress", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
    not_started: { label: "Invited · not started", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" },
    not_initiated: { label: "Not initiated", cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
    exempt: { label: "Exempt", cls: "bg-muted text-muted-foreground" },
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Document vault categories (mirrors the backend enum). */
export const DOCUMENT_CATEGORIES = [
    { value: "id_proof", label: "ID proof (Aadhaar / PAN / passport)" },
    { value: "address_proof", label: "Address proof" },
    { value: "education", label: "Education certificate" },
    { value: "experience", label: "Previous experience letter" },
    { value: "offer_letter", label: "Offer letter" },
    { value: "appointment_letter", label: "Appointment letter" },
    { value: "confirmation_letter", label: "Confirmation letter" },
    { value: "relieving_letter", label: "Relieving letter" },
    { value: "experience_letter", label: "Experience letter (issued)" },
    { value: "certificate", label: "Certificate / training" },
    { value: "policy", label: "Signed policy" },
    { value: "payslip", label: "Payslip" },
    { value: "other", label: "Other" },
];

export const categoryLabel = (v) => DOCUMENT_CATEGORIES.find((c) => c.value === v)?.label || v;

export const fmtDate = (d, opts = { day: "numeric", month: "short", year: "numeric" }) =>
    d ? new Date(d).toLocaleDateString("en-IN", opts) : "—";

export const personName = (e) => (e ? `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email || "—" : "—");

/** Categories an employee may upload themselves (mirrors the backend). */
export const SELF_UPLOAD_CATEGORIES = ["id_proof", "address_proof", "education", "experience", "certificate", "other"];

export const fmtSize = (b) => (!b ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

export const daysUntil = (d) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 864e5) : null);

/** Tailwind classes for an expiry chip. */
export function expiryTone(d) {
    const n = daysUntil(d);
    if (n === null) return null;
    if (n < 0) return { label: `Expired ${fmtDate(d)}`, cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" };
    if (n <= 30) return { label: `Expires in ${n}d`, cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" };
    return { label: `Valid till ${fmtDate(d)}`, cls: "bg-muted text-muted-foreground" };
}

/**
 * Fetch a private file (vault document) with the auth header.
 * mode "open" shows it in a new tab, "save" downloads it.
 */
export async function fetchPrivateFile(path, token, { name = "document", mode = "open" } = {}) {
    // Open the tab synchronously so pop-up blockers allow it.
    const win = mode === "open" ? window.open("", "_blank") : null;
    try {
        const res = await axios.get(resolveApiUrl(path), { responseType: "blob", timeout: 120000, headers: { Authorization: `Bearer ${token}` } });
        const url = URL.createObjectURL(res.data);
        if (win) {
            win.location.href = url;
        } else {
            const disposition = res.headers?.["content-disposition"] || "";
            const a = document.createElement("a");
            a.href = url;
            a.download = /filename="?([^"]+)"?/.exec(disposition)?.[1] || name;
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return true;
    } catch (err) {
        win?.close();
        let message = "Please try again.";
        try { message = JSON.parse(await err?.response?.data?.text?.())?.message || message; } catch { /* not JSON */ }
        addToast({ title: "Couldn't open the file", description: message, color: "danger" });
        return false;
    }
}

export const EXIT_TYPES = [
    { value: "resignation", label: "Resignation" },
    { value: "termination", label: "Termination" },
    { value: "retirement", label: "Retirement" },
    { value: "contract_end", label: "Contract end" },
    { value: "absconding", label: "Absconding" },
];

export const OWNER_LABEL = { hr: "HR", it: "IT", admin: "Admin", manager: "Manager", finance: "Finance", employee: "Employee" };

export const Avatar = ({ person, size = 8 }) => (
    <span
        className="rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
        style={{ background: person?.color || "#64748b", height: `${size * 4}px`, width: `${size * 4}px` }}
    >
        {person?.initials || (person?.firstName || person?.name || "?")[0]}
    </span>
);

/** Small progress ring (percent in the middle). */
export function Ring({ percent = 0, accent, size = 44 }) {
    const r = (size - 6) / 2;
    const c = 2 * Math.PI * r;
    return (
        <span className="relative inline-flex items-center justify-center shrink-0" style={{ height: size, width: size }}>
            <svg width={size} height={size} className="-rotate-90">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="5" className="stroke-muted" />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="5" stroke={accent} strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} strokeLinecap="round" />
            </svg>
            <span className="absolute text-[10px] font-semibold text-foreground">{percent}%</span>
        </span>
    );
}
