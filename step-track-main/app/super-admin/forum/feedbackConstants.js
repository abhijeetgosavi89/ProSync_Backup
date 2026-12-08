/** Feedback & Ideas hub — shared labels and colours (backend rules: services/forum/feedback.ts). */
import { useEffect, useState } from "react";
import { GetCall } from "@/app/assets/apicall";

export const STATUSES = ["New", "Under review", "Planned", "In progress", "Done", "Declined"];

export const STATUS_STYLE = {
    New: { pill: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200", dot: "bg-slate-400", col: "border-t-slate-400" },
    "Under review": { pill: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300", dot: "bg-sky-500", col: "border-t-sky-500" },
    Planned: { pill: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/30 dark:text-violet-300", dot: "bg-violet-500", col: "border-t-violet-500" },
    "In progress": { pill: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300", dot: "bg-amber-500", col: "border-t-amber-500" },
    Done: { pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300", dot: "bg-emerald-500", col: "border-t-emerald-500" },
    Declined: { pill: "bg-red-50 text-red-600 border-red-200 dark:bg-red-900/30 dark:text-red-300", dot: "bg-red-400", col: "border-t-red-400" },
};

/** Post types (stored as `category`). */
export const TYPES = ["Suggestion", "Bug Report", "Feedback", "Question", "Tool Request", "Kudos", "General"];

/** What each stored type is called on screen (stored values never change). */
export const TYPE_LABEL = {
    Suggestion: "Idea",
    "Bug Report": "Bug / Problem",
    Feedback: "Feedback",
    Question: "Question",
    "Tool Request": "Tool / Purchase request",
    Kudos: "Kudos",
    General: "Other",
};
export const TYPE_SHORT = { ...TYPE_LABEL, "Bug Report": "Bug", "Tool Request": "Tool request" };
export const typeLabel = (c) => TYPE_LABEL[c] || c || "Other";
export const TYPE_HINT = {
    Suggestion: "An idea to make work, the office or ProSync better",
    "Bug Report": "Something doesn't work as it should — anywhere",
    Feedback: "Tell us how something feels — can be anonymous",
    Question: "Ask how something works",
    "Tool Request": "Software, hardware or equipment you need — say why",
    Kudos: "Thank a colleague or a team",
    General: "Anything else",
};

export const TYPE_STYLE = {
    Feedback: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200",
    Suggestion: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200",
    "Bug Report": "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300 border-red-200",
    Question: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200",
    Kudos: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300 border-pink-200",
    "Tool Request": "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300 border-teal-200",
    General: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-gray-200",
};

export const AREAS = [
    "Task Schedule", "Reports", "Attendance", "Leave", "Employees", "Projects", "Quality Hub",
    "Dashboard", "Notifications", "QuickBase", "Material Library", "Mobile", "Other",
];

export const IMPACTS = ["Low", "Medium", "High"];
export const IMPACT_STYLE = { Low: "text-slate-500", Medium: "text-amber-600", High: "text-red-600 font-semibold" };

/** Status of a post (old posts: from isResolved). Same rule as the backend. */
export const statusOf = (p) => p?.effectiveStatus || (STATUSES.includes(p?.status) ? p.status : p?.isResolved ? "Done" : "New");

export const isManager = (role) => ["Super", "Super Developer", "Admin", "admin"].includes(role);
export const isSuperRole = (role) => ["Super", "Super Developer"].includes(role);

export function timeAgo(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export function StatusPill({ status, className = "" }) {
    const s = STATUS_STYLE[status] || STATUS_STYLE.New;
    return (
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${s.pill} ${className}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
            {status}
        </span>
    );
}

/* ── Topics (Settings → Feedback Topics) ─────────────────────────────────────────────────────── */
export const DEFAULT_TOPICS = [
    { name: "ProSync", color: "#2563EB", subTopics: AREAS, needsClient: false },
    { name: "Office & Facilities", color: "#0EA5E9", subTopics: ["Seating", "Pantry", "Cleaning", "Electricity / AC", "Security", "Other"], needsClient: false },
    { name: "IT & Tools", color: "#8B5CF6", subTopics: ["Software request", "Hardware", "Access", "Licences", "Network", "Other"], needsClient: false },
    { name: "Client & Projects", color: "#F59E0B", subTopics: ["Quality", "Turnaround", "Communication", "Standards", "Other"], needsClient: true },
    { name: "Process & Workflow", color: "#10B981", subTopics: [], needsClient: false },
    { name: "HR & People", color: "#EC4899", subTopics: [], needsClient: false },
    { name: "Training & Knowledge", color: "#14B8A6", subTopics: [], needsClient: false },
    { name: "Other", color: "#64748B", subTopics: [], needsClient: false },
];

let topicCache = null;
/** Active topics (cached for the session; `refresh()` after editing them in Settings). */
export function useForumTopics(token, { all = false } = {}) {
    const [topics, setTopics] = useState(!all && topicCache ? topicCache : DEFAULT_TOPICS);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        if (!token) return;
        if (!all && topicCache && version === 0) { setTopics(topicCache); return; }
        let alive = true;
        GetCall("forum/topics", all ? { all: 1 } : null, token, { suppressErrorToast: true })
            .then((r) => {
                const list = r?.data?.data?.topics;
                if (!alive || !Array.isArray(list) || !list.length) return;
                if (!all) topicCache = list;
                setTopics(list);
            })
            .catch(() => undefined);
        return () => { alive = false; };
    }, [token, all, version]);
    return { topics, refresh: () => { topicCache = null; setVersion((v) => v + 1); } };
}
export const topicColor = (topics, name) => (topics || []).find((t) => t.name === name)?.color || "#64748B";

/** The post's topic — old posts: their ProSync area. Same rule as the backend's topicOf(). */
export const topicOf = (p) => p?.topic || (p?.area ? "ProSync" : "Other");
export const subTopicOf = (p) => p?.subTopic || (p?.topic ? "" : p?.area || "");

/** "Needs response": nobody but the author replied (and no official response) after 2 working days (Mon–Sat). */
export function needsResponse(p, now = Date.now()) {
    if (!p || p.firstResponseAt || p.officialResponse?.text || p.category === "Kudos") return false;
    if (["Done", "Declined"].includes(statusOf(p))) return false;
    const d = new Date(now);
    let left = 2;
    while (left > 0) {
        d.setTime(d.getTime() - 86400000);
        if (d.getUTCDay() !== 0) left--;
    }
    return new Date(p.createdAt).getTime() <= d.getTime();
}
