/**
 * Team payload rules (pure). A team has employees (members), team leaders (several allowed, always a subset of the
 * members) and clients. The same employee or client can belong to any number of teams.
 */

const OID = /^[a-f0-9]{24}$/i;

/** Unique, valid ObjectId strings in first-seen order; anything else is dropped. Accepts ids or populated {_id} objects. */
export function cleanIds(v: unknown): string[] {
    if (!Array.isArray(v)) return [];
    const out: string[] = [];
    for (const x of v) {
        const id = String(x && typeof x === "object" && "_id" in (x as any) ? (x as any)._id : x ?? "");
        if (OID.test(id) && !out.includes(id)) out.push(id);
    }
    return out;
}

export interface TeamInput { name?: string; description?: string; members?: unknown; leaders?: unknown; clients?: unknown }

/**
 * Whitelisted, normalised fields for create / update. Only keys present in the body are returned (so an update that
 * does not mention clients leaves them alone). Leaders are forced to be members: marking a leader adds them as a member.
 */
export function teamFields(body: TeamInput | null | undefined, current?: { members?: unknown; leaders?: unknown }) {
    const b = body || {};
    const out: { name?: string; description?: string; members?: string[]; leaders?: string[]; clients?: string[] } = {};
    if (typeof b.name === "string") out.name = b.name.trim();
    if (typeof b.description === "string") out.description = b.description.trim();
    if ("clients" in b) out.clients = cleanIds(b.clients);
    if ("members" in b || "leaders" in b) {
        const members = "members" in b ? cleanIds(b.members) : cleanIds(current?.members);
        let leaders = "leaders" in b ? cleanIds(b.leaders) : cleanIds(current?.leaders);
        if ("leaders" in b) {
            // marking someone as leader makes them a member
            for (const l of leaders) if (!members.includes(l)) members.push(l);
        } else {
            // only the member list changed: leaders who are no longer members stop being leaders
            leaders = leaders.filter((l) => members.includes(l));
        }
        out.members = members;
        out.leaders = leaders;
    }
    return out;
}

/** Teams a picker may offer for NEW work: active teams only. Teams already on a task stay valid and visible there. */
export const isSelectable = (t: { isActive?: boolean | null }) => t.isActive !== false;
