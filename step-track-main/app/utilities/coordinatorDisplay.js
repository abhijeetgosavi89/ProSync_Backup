/**
 * Coordinator display helpers — never show raw email addresses in the UI.
 *
 * When a coordinator comes from QuickBase as an email (e.g. "kpagala@thermalsystems.ca",
 * "kate.pagala@thermalsystems.ca", or "Kate Pagala <kpagala@thermalsystems.ca>"):
 *  - stripCoordinatorEmail(raw) returns only a clean display name without "@domain".
 *  - resolveQbCoordinator(raw, coordinators) matches against ProSync coordinators and
 *    returns { name, inProsync, coordinatorId } so the UI can alert the user to add
 *    any coordinator not yet in ProSync.
 */

const normName = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function stripCoordinatorEmail(raw) {
    const v = String(raw ?? "").trim();
    if (!v) return "";
    // "Display Name <email@domain>" → "Display Name"
    const angle = v.match(/^([^<]+?)\s*<[^>]*@[^>]*>$/);
    if (angle && angle[1].trim()) return angle[1].trim();
    if (!v.includes("@")) return v.replace(/\s+/g, " ");
    // "first.last@domain" / "first_last@domain" / "kpagala@domain" → "First Last" / "Kpagala"
    const local = v.split("@")[0].replace(/[._-]+/g, " ").replace(/[^a-zA-Z\s]/g, " ").trim();
    if (!local) return "";
    return local
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
}

export function matchCoordinatorInList(raw, coordinators = []) {
    const v = String(raw ?? "").trim();
    if (!v || !Array.isArray(coordinators) || !coordinators.length) return null;
    const hits = new Set();
    const emailMatch = v.match(/([^\s<>]+@[^\s<>]+)/);
    if (emailMatch) {
        const lowerEmail = emailMatch[1].toLowerCase();
        for (const c of coordinators) {
            if (c?.email && String(c.email).trim().toLowerCase() === lowerEmail) hits.add(String(c._id));
        }
        if (hits.size === 1) return coordinators.find((c) => String(c._id) === [...hits][0]) || null;
        hits.clear();

        const local = lowerEmail.split("@")[0].toLowerCase().replace(/[^a-z.]/g, "");
        const flat = local.replace(/\./g, "");
        for (const c of coordinators) {
            const parts = normName(c?.fullName).split(" ").filter(Boolean);
            if (!parts.length) continue;
            const first = parts[0];
            const last = parts[parts.length - 1];
            const forms = new Set([first[0] + last, first + last, `${first}.${last}`, parts.length === 1 ? first : ""]);
            if (forms.has(local) || forms.has(flat)) hits.add(String(c._id));
        }
        const stripped = stripCoordinatorEmail(v);
        if (hits.size === 0 && stripped && !v.startsWith(emailMatch[1])) {
            const n = normName(stripped);
            for (const c of coordinators) if (normName(c?.fullName) === n) hits.add(String(c._id));
        }
    } else {
        const n = normName(v);
        for (const c of coordinators) if (normName(c?.fullName) === n) hits.add(String(c._id));
    }
    if (hits.size !== 1) return null;
    const hitId = [...hits][0];
    return coordinators.find((c) => String(c._id) === hitId) || null;
}

export function resolveQbCoordinator(raw, coordinators = []) {
    const v = String(raw ?? "").trim();
    if (!v) return { name: "", inProsync: true, coordinatorId: null };
    const matched = matchCoordinatorInList(v, coordinators);
    if (matched) {
        return {
            name: String(matched.fullName || stripCoordinatorEmail(v)).trim(),
            inProsync: true,
            coordinatorId: String(matched._id),
        };
    }
    return {
        name: stripCoordinatorEmail(v),
        inProsync: false,
        coordinatorId: null,
    };
}
