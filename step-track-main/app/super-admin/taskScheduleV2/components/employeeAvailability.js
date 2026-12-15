/**
 * Pure rules for the Employee view: who is free, who is booked, and how people are grouped by team.
 * "Free" means zero booked hours in the selected period (leave is shown separately).
 */

export const AVAIL = {
    free: { label: "Free", rank: 0 },
    partly: { label: "Partly booked", rank: 1 },
    booked: { label: "Fully booked", rank: 2 },
    over: { label: "Over-booked", rank: 3 },
    leave: { label: "On leave", rank: 4 },
};
export const AVAIL_ORDER = ["free", "partly", "booked", "over", "leave"];

export const idOf = (x) => String((x && typeof x === "object" ? x._id : x) || "");

/** Hours a person can work in the period after approved leave. */
export const workingCapacity = (emp, capacity) =>
    emp.isFullLeave ? 0 : emp.isHalfDay ? Math.max(capacity - (emp.leaveHoursInPeriod || 4.5), 0) : capacity;

/** { key, booked, cap, free } for one person. */
export function availabilityOf(emp, capacity) {
    const cap = workingCapacity(emp, capacity);
    const booked = Math.round((Number(emp.totalHoursInPeriod) || 0) * 10) / 10;
    const free = Math.max(Math.round((cap - booked) * 10) / 10, 0);
    let key;
    if (emp.isFullLeave) key = "leave";
    else if (booked <= 0) key = "free";
    else if (booked > cap + 0.05) key = "over";
    else if (free < 1) key = "booked";
    else key = "partly";
    return { key, booked, cap, free };
}

export const SORTS = [
    { id: "free", label: "Most free first" },
    { id: "booked", label: "Most booked first" },
    { id: "name", label: "Name A–Z" },
    { id: "tasks", label: "Most tasks" },
];

/** Comparator for the chosen sort; `avail` is a Map name → availabilityOf(...). */
export function comparator(sort, avail) {
    const a = (e) => avail.get(e.name) || { key: "free", booked: 0, free: 0 };
    const byName = (x, y) => x.name.localeCompare(y.name);
    switch (sort) {
        case "booked":
            return (x, y) => (AVAIL[a(y).key].rank === 4 ? -1 : 0) - (AVAIL[a(x).key].rank === 4 ? -1 : 0) || a(y).booked - a(x).booked || byName(x, y);
        case "name":
            return byName;
        case "tasks":
            return (x, y) => y.tasks.length - x.tasks.length || byName(x, y);
        case "free":
        default:
            return (x, y) => AVAIL[a(x).key].rank - AVAIL[a(y).key].rank || a(y).free - a(x).free || byName(x, y);
    }
}

export const countByAvailability = (list, avail) => {
    const out = { free: 0, partly: 0, booked: 0, over: 0, leave: 0 };
    list.forEach((e) => { const k = (avail.get(e.name) || { key: "free" }).key; out[k] += 1; });
    return out;
};

/**
 * Team sections.
 *  - a person is listed under every team they belong to;
 *  - a person who works on a task of a team they do not belong to ("lent") is also listed under that team;
 *  - people in no team and on no team's task go under "No team".
 * Each entry: { emp, notes: [string], lentTo: [teamId] }.
 */
export function buildTeamSections(employees, teams, { teamFilter = null } = {}) {
    const activeTeams = (teams || []).filter((t) => t && t._id);
    const teamName = new Map(activeTeams.map((t) => [idOf(t), t.name || "Team"]));
    const memberOf = new Map(); // employee id → [team ids]
    activeTeams.forEach((t) => (t.members || []).forEach((m) => {
        const id = idOf(m);
        if (!memberOf.has(id)) memberOf.set(id, []);
        memberOf.get(id).push(idOf(t));
    }));
    const sections = new Map(activeTeams.map((t) => [idOf(t), { team: t, entries: [] }]));
    const noTeam = [];

    employees.forEach((emp) => {
        const homeIds = memberOf.get(String(emp.id)) || [];
        const homeNames = homeIds.map((id) => teamName.get(id)).filter(Boolean);
        // teams this person's tasks belong to, with counts
        const taskTeams = new Map();
        emp.tasks.forEach((t) => (t.teamIds || []).forEach((id) => taskTeams.set(id, (taskTeams.get(id) || 0) + 1)));

        const placed = new Set();
        homeIds.forEach((tid) => {
            const sec = sections.get(tid);
            if (!sec) return;
            const notes = [];
            const others = homeIds.filter((x) => x !== tid).map((x) => teamName.get(x)).filter(Boolean);
            if (others.length) notes.push(`Also in ${others.join(", ")}`);
            const away = [...taskTeams.keys()].filter((x) => !homeIds.includes(x) && teamName.has(x));
            if (away.length) notes.push(`Also working for ${away.map((x) => `${teamName.get(x)} (${taskTeams.get(x)} task${taskTeams.get(x) > 1 ? "s" : ""})`).join(", ")}`);
            sec.entries.push({ emp, notes, lentTo: [] });
            placed.add(tid);
        });
        // lent: tasks of a team the person does not belong to
        taskTeams.forEach((n, tid) => {
            if (placed.has(tid) || homeIds.includes(tid)) return;
            const sec = sections.get(tid);
            if (!sec) return;
            const from = homeNames.length ? `From ${homeNames.join(", ")}` : "Not in a team";
            sec.entries.push({ emp, notes: [`${from} · lent to ${teamName.get(tid)} for ${n} task${n > 1 ? "s" : ""}`], lentTo: [tid] });
            placed.add(tid);
        });
        if (!placed.size) noTeam.push({ emp, notes: [], lentTo: [] });
    });

    let list = [...sections.values()].filter((s) => s.entries.length > 0 || !teamFilter);
    if (Array.isArray(teamFilter)) list = list.filter((s) => teamFilter.includes(idOf(s.team)));
    list.sort((a, b) => String(a.team.name).localeCompare(String(b.team.name)));
    const showNoTeam = noTeam.length && (!Array.isArray(teamFilter) || teamFilter.includes("__none__"));
    if (showNoTeam) list.push({ team: { _id: "__none__", name: "No team", leaders: [] }, entries: noTeam });
    return list.filter((s) => s.entries.length > 0);
}

/** Note for a task pill: team(s) of the task and whether the person is lent from another team. */
export function taskTeamNote(task, homeIds, teamName) {
    const ids = task.teamIds || [];
    if (!ids.length) return null;
    const names = ids.map((id) => teamName.get(id)).filter(Boolean);
    const lent = !ids.some((id) => homeIds.includes(id));
    return { names, lent, homeNames: homeIds.map((id) => teamName.get(id)).filter(Boolean) };
}
