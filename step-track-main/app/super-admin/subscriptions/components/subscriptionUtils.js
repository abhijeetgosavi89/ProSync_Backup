/** Shared formatting + display helpers for the subscription screens. */

export const BILLING_CYCLES = [
    { value: "monthly", label: "Monthly" },
    { value: "quarterly", label: "Quarterly" },
    { value: "half-yearly", label: "Half-yearly" },
    { value: "annual", label: "Annual" },
    { value: "one-time", label: "One-time" },
];

export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AUD", "AED", "SGD"];

export const DEFAULT_REMINDERS = [90, 60, 30, 7];

export function formatMoney(amount, currency = "INR") {
    const value = Number(amount) || 0;
    try {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currency || "INR",
            maximumFractionDigits: value % 1 === 0 ? 0 : 2,
        }).format(value);
    } catch {
        return `${currency || ""} ${value.toFixed(2)}`.trim();
    }
}

export function formatDate(date) {
    if (!date) return "—";
    const d = new Date(date);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

export function formatDateTime(date) {
    if (!date) return "—";
    const d = new Date(date);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

/** Convert "days until renewal" into a badge label + variant. */
export function renewalTone(days) {
    if (days == null) return { label: "—", variant: "outline" };
    if (days < 0) return { label: "Overdue", variant: "destructive" };
    if (days === 0) return { label: "Today", variant: "destructive" };
    if (days <= 7) return { label: `${days}d left`, variant: "destructive" };
    if (days <= 30) return { label: `${days}d left`, variant: "secondary" };
    return { label: `${days}d left`, variant: "outline" };
}

/** Split a comma/newline separated string into clean list values. */
export function parseList(value) {
    return String(value || "")
        .split(/[,\n]/)
        .map((v) => v.trim())
        .filter(Boolean);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns the first invalid email found, or null if all are valid. */
export function findInvalidEmail(emails) {
    return emails.find((e) => !EMAIL_RE.test(e)) || null;
}

/** Normalise a date to the yyyy-mm-dd an <input type="date"> expects. */
export function toDateInput(date) {
    if (!date) return "";
    const d = new Date(date);
    if (isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
