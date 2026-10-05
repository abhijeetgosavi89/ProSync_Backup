import {
    Laptop, Monitor, MonitorSmartphone, Usb, Keyboard, Mouse, Headphones, Cable,
    Smartphone, Tablet, Router, Server, Printer, Fingerprint, BatteryCharging, Package,
    HardDrive, Camera, Tv, Speaker, Cpu, Wifi,
    Armchair, Table, Archive, AirVent, Microwave, IdCard, Key, Pencil, Coffee, SprayCan, HeartPulse, Box,
} from "lucide-react";

/** One colour per status, used identically on every screen. */
export const STATUS_META = {
    ordered: { label: "Ordered", tone: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", dot: "#f59e0b", chart: "#f59e0b" },
    in_stock: { label: "In Stock", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", dot: "#10b981", chart: "#10b981" },
    assigned: { label: "In Use", tone: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300", dot: "#3b82f6", chart: "#3b82f6" },
    in_repair: { label: "In Repair", tone: "bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300", dot: "#a855f7", chart: "#a855f7" },
    pending_return: { label: "Pending Return", tone: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300", dot: "#f97316", chart: "#f97316" },
    lost: { label: "Lost", tone: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300", dot: "#ef4444", chart: "#ef4444" },
    retired: { label: "Retired", tone: "bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300", dot: "#64748b", chart: "#64748b" },
    disposed: { label: "Disposed", tone: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300", dot: "#71717a", chart: "#a1a1aa" },
};

export const STATUS_ORDER = ["in_stock", "assigned", "pending_return", "ordered", "in_repair", "lost", "retired", "disposed"];

export const CONDITIONS = [
    { value: "new", label: "New" },
    { value: "good", label: "Good" },
    { value: "fair", label: "Fair" },
    { value: "poor", label: "Poor" },
    { value: "damaged", label: "Damaged" },
];

export const LICENSE_TYPES = [
    { value: "per_user", label: "Per user" },
    { value: "per_device", label: "Per device" },
    { value: "site", label: "Site / org-wide" },
    { value: "concurrent", label: "Concurrent" },
];

export const CATEGORY_KINDS = [
    { value: "computer", label: "Computers" },
    { value: "peripheral", label: "Peripherals" },
    { value: "mobile", label: "Mobile devices" },
    { value: "network", label: "Network & infrastructure" },
    { value: "other", label: "Other" },
];

export const CATEGORY_ICONS = {
    laptop: Laptop,
    monitor: Monitor,
    "monitor-smartphone": MonitorSmartphone,
    usb: Usb,
    keyboard: Keyboard,
    mouse: Mouse,
    headphones: Headphones,
    cable: Cable,
    smartphone: Smartphone,
    tablet: Tablet,
    router: Router,
    server: Server,
    printer: Printer,
    fingerprint: Fingerprint,
    "battery-charging": BatteryCharging,
    "hard-drive": HardDrive,
    camera: Camera,
    tv: Tv,
    speaker: Speaker,
    cpu: Cpu,
    wifi: Wifi,
    armchair: Armchair,
    table: Table,
    archive: Archive,
    "air-vent": AirVent,
    microwave: Microwave,
    "id-card": IdCard,
    key: Key,
    pencil: Pencil,
    coffee: Coffee,
    "spray-can": SprayCan,
    "heart-pulse": HeartPulse,
    box: Box,
    package: Package,
};

export const CategoryIcon = ({ name, className = "w-4 h-4", style }) => {
    const Icon = CATEGORY_ICONS[name] || Package;
    return <Icon className={className} style={style} />;
};

export const StatusBadge = ({ status, className = "" }) => {
    const meta = STATUS_META[status] || { label: status, tone: "bg-muted text-muted-foreground" };
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.tone} ${className}`}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.dot }} />
            {meta.label}
        </span>
    );
};

export function formatMoney(amount, currency = "INR", compact = false) {
    if (amount == null || isNaN(amount)) return "—";
    try {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currency || "INR",
            maximumFractionDigits: 0,
            ...(compact ? { notation: "compact" } : {}),
        }).format(amount);
    } catch {
        return `${currency} ${Math.round(amount)}`;
    }
}

export function formatDate(d) {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function toInputDate(d) {
    if (!d) return "";
    const x = new Date(d);
    if (isNaN(x.getTime())) return "";
    return x.toISOString().slice(0, 10);
}

export function relativeDays(days) {
    if (days == null) return "";
    if (days === 0) return "today";
    if (days === 1) return "tomorrow";
    if (days === -1) return "yesterday";
    return days > 0 ? `in ${days} days` : `${Math.abs(days)} days ago`;
}

export function daysUntil(d) {
    if (!d) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    return Math.round((x - today) / 86400000);
}

export function employeeName(e) {
    if (!e) return "—";
    return `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email || "—";
}

export function initials(e) {
    const n = employeeName(e);
    return n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
}

export const EmployeeChip = ({ employee, sub }) => {
    if (!employee) return <span className="text-muted-foreground text-sm">—</span>;
    return (
        <div className="flex items-center gap-2 min-w-0">
            <span className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center text-[11px] font-semibold ${employee.isDeleted ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-primary/10 text-primary"}`}>
                {initials(employee)}
            </span>
            <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">
                    {employeeName(employee)}
                    {employee.isDeleted && <span className="ml-1 text-[10px] font-medium text-red-600">(left)</span>}
                </p>
                {(sub || employee.department) && <p className="text-xs text-muted-foreground truncate">{sub || employee.department}</p>}
            </div>
        </div>
    );
};

/** Uploaded files are served by the backend behind the /api rewrite. */
export function fileUrl(url) {
    if (!url) return "#";
    if (/^https?:/.test(url)) return url;
    const base = process.env.NEXT_PUBLIC_API_BASE_URL || "/api";
    return `${base.replace(/\/$/, "")}${url}`;
}

export const TRACKING_MODES = [
    { value: "individual", label: "Individually (serial numbers)", short: "Individual" },
    { value: "quantity", label: "By quantity — issued & returned", short: "By quantity" },
    { value: "consumable", label: "Consumable — issued, used up", short: "Consumable" },
];

export const DOMAINS = [
    { value: "it", label: "IT" },
    { value: "admin", label: "Admin" },
];

export function isSuperDeveloper(user) {
    return String(user?.userRole || "").toLowerCase() === "super developer";
}
