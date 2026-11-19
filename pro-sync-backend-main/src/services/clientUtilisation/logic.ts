import moment from "moment-timezone";

/**
 * Client utilisation — who worked each client's tasks, day by day.
 *
 * Every employee belongs to a home client group (the roster sheet). For each client and day we
 * split the booked task hours (work-log drafting + QC hours, the same figures the Task Schedule
 * and Advanced Export use) into: the client's own team, members of other client teams,
 * management (PM) and people not on the roster. Pure functions — no database — so it is testable.
 */
export const IST = "Asia/Kolkata";

export type Relation = "Home team" | "Other client team" | "Management" | "Not in roster";

export interface RosterRow { name: string; group: string; initials: string; designation: string }
export interface EmployeeDoc { _id: any; name?: string; firstName?: string; lastName?: string; initials?: string }
export interface ClientDoc { name?: string; shortName?: string }
export interface LeaveDoc { employeeId: any; employeeName?: string; from: any; to: any; durationType?: string; hours?: number; type?: string }

export interface Options {
    from: string;                  // YYYY-MM-DD (IST)
    to: string;                    // YYYY-MM-DD (IST)
    managementGroups?: string[];   // roster groups that are not a client team (default PM)
    groupAliases?: Record<string, string[]>; // roster group → other spellings of the client name
}

export interface Person { key: string; name: string; initials: string; group: string; designation: string; inRoster: boolean }

export interface DetailRow {
    date: string; month: string; client: string; clientGroup: string; projectNumber: string; projectName: string;
    status: string; employee: string; initials: string; employeeGroup: string; designation: string; role: string;
    relation: Relation; drafting: number; qc: number;
}

export interface DailyRow {
    date: string; day: string; month: string; client: string; clientGroup: string;
    tasksWorked: number; newTasks: number; drafting: number; qc: number;
    homeHours: number; homeMembers: number; homeTeamSize: number; homeDetail: string;
    otherHours: number; otherMembers: number; otherDetail: string;
    mgmtHours: number; unlistedHours: number;
    lentMembers: number; lentHours: number; lentDetail: string;
    trainingMembers: number; trainingHours: number; trainingDetail: string;
}

export interface TrainingRow { date: string; month: string; employee: string; initials: string; group: string; designation: string; projectNumber: string; projectName: string; hours: number }

export interface MonthlyRow {
    month: string; client: string; clientGroup: string; homeTeamSize: number;
    tasksWorked: number; homeMembersUsed: number; otherMembersUsed: number; topHelpers: string; trainingMembers: number;
}

export interface EmployeeMonthRow {
    month: string; person: Person; training: number; management: number; it: number; leave: number; mainOtherClient: string;
}

export interface NonClientRow { month: string; group: string; training: number; management: number; it: number; leave: number }

export interface UtilisationResult {
    from: string; to: string;
    groups: string[]; clientTeams: string[]; clients: string[]; months: string[];
    detail: DetailRow[]; training: TrainingRow[]; daily: DailyRow[]; monthly: MonthlyRow[];
    trainingMembersByMonth: Record<string, number>;
    employeeMonths: EmployeeMonthRow[]; nonClient: NonClientRow[];
    checks: {
        unmatchedPeople: { name: string; initials: string; hours: number }[];
        idleRoster: RosterRow[];
        clientsWithoutTeam: { client: string; hours: number }[];
        clientMap: { client: string; group: string }[];
    };
}

export const norm = (s: any) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const r1 = (n: number) => Math.round(n * 100) / 100;
const fmtH = (n: number) => `${+n.toFixed(2)}h`;

export const DEFAULT_ALIASES: Record<string, string[]> = { "Thermal system": ["TS", "Thermal Systems", "Thermal"] };

/** Same category rules as the Task Schedule (EnhancedModernTaskView isTaskTraining / isTaskIT / isTaskManagement). */
export function taskCategory(t: any): "training" | "it" | "management" | "client" {
    const pType = String(t?.project?.projectType || "").toLowerCase().trim();
    const sType = String(t?.scheduleType || "").toLowerCase().trim();
    const num = String(t?.project?.projectNumber || "").toUpperCase().trim();
    if (pType === "training" || sType === "training" || num.startsWith("TRAIN-")) return "training";
    if (pType === "it" || sType === "it" || num.startsWith("IT-") || t?.isITTask === true || t?.project?.isITProject === true) return "it";
    if (pType === "management" || pType === "general" || sType === "management") return "management";
    return "client";
}

export function buildUtilisation(input: {
    tasks: any[]; employees: EmployeeDoc[]; clients: ClientDoc[]; roster: RosterRow[]; leaves: LeaveDoc[]; options: Options;
}): UtilisationResult {
    const { tasks, employees, clients, roster, leaves, options } = input;
    const mgmtGroups = new Set((options.managementGroups || ["PM"]).map(norm));
    const aliases = options.groupAliases || DEFAULT_ALIASES;
    const start = moment.tz(options.from, IST).startOf("day");
    const end = moment.tz(options.to, IST).endOf("day");
    const inRange = (d: moment.Moment) => d.isSameOrAfter(start) && d.isSameOrBefore(end);

    // ── Roster & people ──────────────────────────────────────────────────
    const groups = [...new Set(roster.map((r) => r.group.trim()))];
    const clientTeams = groups.filter((g) => !mgmtGroups.has(norm(g)));
    const teamSize: Record<string, number> = {};
    roster.forEach((r) => (teamSize[r.group.trim()] = (teamSize[r.group.trim()] || 0) + 1));
    const byInitials = new Map<string, RosterRow>(), byName = new Map<string, RosterRow>();
    roster.forEach((r) => { if (r.initials) byInitials.set(r.initials.trim().toUpperCase(), r); byName.set(norm(r.name), r); });

    const empDoc = new Map<string, EmployeeDoc>();
    employees.forEach((e) => empDoc.set(String(e._id), e));
    const people = new Map<string, Person>();
    const personFor = (te: any): Person => {
        const id = String(te?._id ?? "");
        const cached = people.get(id);
        if (cached) return cached;
        const doc = empDoc.get(id);
        const name = (doc?.name || [doc?.firstName, doc?.lastName].filter(Boolean).join(" ") || te?.name || [te?.firstName, te?.lastName].filter(Boolean).join(" ") || "Unknown").replace(/\s+/g, " ").trim();
        const initials = String(doc?.initials || te?.initial || "").trim().toUpperCase();
        const r = (initials && byInitials.get(initials)) || byName.get(norm(name)) || byName.get(norm(te?.name));
        const p: Person = r
            ? { key: norm(r.name), name: r.name.replace(/\s+/g, " ").trim(), initials: r.initials.trim().toUpperCase(), group: r.group.trim(), designation: r.designation.trim(), inRoster: true }
            : { key: "x:" + (id || norm(name)), name, initials, group: "Not in roster", designation: "", inRoster: false };
        people.set(id, p);
        return p;
    };

    // ── Client → home group ──────────────────────────────────────────────
    const shortByName = new Map<string, string>();
    clients.forEach((c) => { if (c.name) shortByName.set(norm(c.name), c.shortName || ""); });
    const groupKeys = new Map<string, string>();
    clientTeams.forEach((g) => { groupKeys.set(norm(g), g); (aliases[g] || []).forEach((a) => groupKeys.set(norm(a), g)); });
    const clientInfo = new Map<string, { label: string; group: string; raw: string }>();
    const resolveClient = (name: string) => {
        const k = norm(name);
        if (clientInfo.has(k)) return clientInfo.get(k)!;
        const short = shortByName.get(k) || "";
        const group = groupKeys.get(k) || groupKeys.get(norm(short)) || "";
        const info = { label: group || name || "Unknown", group, raw: name || "Unknown" };
        clientInfo.set(k, info);
        return info;
    };

    // ── Walk the work logs ───────────────────────────────────────────────
    const detail: DetailRow[] = [];
    const training: TrainingRow[] = [];
    const nonClientHours = new Map<string, { training: number; management: number; it: number }>(); // month|personKey
    const newTasks = new Map<string, number>(); // date|client
    const taskIds = new Map<string, Set<string>>(); // date|client and month|client
    const personByKey = new Map<string, Person>();

    for (const t of tasks) {
        const cat = taskCategory(t);
        const { label: client, group: clientGroup } = resolveClient(t?.project?.clientName || "Unknown");
        if (cat === "client" && t.assignedDate) {
            const ad = moment.tz(t.assignedDate, IST);
            if (inRange(ad)) { const k = ad.format("YYYY-MM-DD") + "|" + client; newTasks.set(k, (newTasks.get(k) || 0) + 1); }
        }
        for (const te of t.employee || []) {
            for (const wl of te.workLogs || []) {
                if (!wl?.date) continue;
                const d = moment.tz(wl.date, IST);
                if (!inRange(d)) continue;
                const h = parseFloat(wl.hours) || 0, q = parseFloat(wl.qcHours) || 0;
                if (h + q <= 0) continue;
                const p = personFor(te);
                personByKey.set(p.key, p);
                const date = d.format("YYYY-MM-DD"), month = d.format("YYYY-MM");
                if (cat !== "client") {
                    const k = month + "|" + p.key;
                    const cur = nonClientHours.get(k) || { training: 0, management: 0, it: 0 };
                    cur[cat] += h + q;
                    nonClientHours.set(k, cur);
                    if (cat === "training") training.push({
                        date, month, employee: p.name, initials: p.initials, group: p.group, designation: p.designation,
                        projectNumber: t.project?.projectNumber || "", projectName: t.project?.projectName || "", hours: h + q,
                    });
                    continue;
                }
                const relation: Relation = !p.inRoster ? "Not in roster"
                    : mgmtGroups.has(norm(p.group)) ? "Management"
                    : clientGroup && p.group === clientGroup ? "Home team" : "Other client team";
                detail.push({
                    date, month, client, clientGroup, projectNumber: t.project?.projectNumber || "", projectName: t.project?.projectName || "",
                    status: t.draftingStatus || "", employee: p.name, initials: p.initials, employeeGroup: p.group, designation: p.designation,
                    role: te.workType || "", relation, drafting: h, qc: q,
                });
                for (const k of [date + "|" + client, month + "|" + client]) {
                    if (!taskIds.has(k)) taskIds.set(k, new Set());
                    taskIds.get(k)!.add(String(t._id));
                }
            }
        }
    }
    detail.sort((a, b) => a.date.localeCompare(b.date) || a.client.localeCompare(b.client) || a.employee.localeCompare(b.employee));

    // ── Daily rows ───────────────────────────────────────────────────────
    const byDayClient = new Map<string, DetailRow[]>();
    const byDayPerson = new Map<string, DetailRow[]>(); // date|employee
    detail.forEach((r) => {
        const k = r.date + "|" + r.client;
        if (!byDayClient.has(k)) byDayClient.set(k, []);
        byDayClient.get(k)!.push(r);
        const pk = r.date + "|" + r.employee;
        if (!byDayPerson.has(pk)) byDayPerson.set(pk, []);
        byDayPerson.get(pk)!.push(r);
    });
    const dayKeys = new Set([...byDayClient.keys(), ...newTasks.keys()]);
    // A team's own client gets a row on days its members only worked elsewhere, so lent-out hours aren't lost.
    detail.forEach((r) => { if (r.relation === "Other client team") dayKeys.add(r.date + "|" + r.employeeGroup); });
    training.sort((a, b) => a.date.localeCompare(b.date) || a.group.localeCompare(b.group) || a.employee.localeCompare(b.employee));
    const trainByDayGroup = new Map<string, TrainingRow[]>();
    training.forEach((t) => {
        if (!clientTeams.includes(t.group)) return;
        const k = t.date + "|" + t.group;
        if (!trainByDayGroup.has(k)) trainByDayGroup.set(k, []);
        trainByDayGroup.get(k)!.push(t);
        dayKeys.add(k);
    });
    const sumBy = (rows: DetailRow[], keyFn: (r: DetailRow) => string) => {
        const m = new Map<string, number>();
        rows.forEach((r) => m.set(keyFn(r), (m.get(keyFn(r)) || 0) + r.drafting + r.qc));
        return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const daily: DailyRow[] = [...dayKeys].sort().map((k) => {
        const [date, client] = k.split("|");
        const rows = byDayClient.get(k) || [];
        const clientGroup = rows[0]?.clientGroup ?? resolveClient(client).group;
        const of = (rel: Relation) => rows.filter((r) => r.relation === rel);
        const hrs = (rs: DetailRow[]) => r1(rs.reduce((s, r) => s + r.drafting + r.qc, 0));
        const home = of("Home team"), other = of("Other client team");
        // Home-team members who spent hours on a different client that day ("lent out").
        const lent: { name: string; client: string; hours: number }[] = [];
        if (clientGroup) {
            const homeNames = new Set(roster.filter((r) => r.group.trim() === clientGroup).map((r) => r.name.replace(/\s+/g, " ").trim()));
            homeNames.forEach((n) => (byDayPerson.get(date + "|" + n) || []).filter((r) => r.client !== client)
                .forEach((r) => lent.push({ name: n, client: r.client, hours: r.drafting + r.qc })));
        }
        const lentAgg = new Map<string, number>();
        lent.forEach((l) => lentAgg.set(`${l.name} → ${l.client}`, (lentAgg.get(`${l.name} → ${l.client}`) || 0) + l.hours));
        return {
            date, day: moment.tz(date, IST).format("ddd"), month: date.slice(0, 7), client, clientGroup,
            tasksWorked: taskIds.get(k)?.size || 0, newTasks: newTasks.get(k) || 0,
            drafting: r1(rows.reduce((s, r) => s + r.drafting, 0)), qc: r1(rows.reduce((s, r) => s + r.qc, 0)),
            homeHours: hrs(home), homeMembers: new Set(home.map((r) => r.employee)).size, homeTeamSize: clientGroup ? teamSize[clientGroup] || 0 : 0,
            homeDetail: sumBy(home, (r) => r.employee).map(([n, h]) => `${n} ${fmtH(h)}`).join("; "),
            otherHours: hrs(other), otherMembers: new Set(other.map((r) => r.employee)).size,
            otherDetail: sumBy(other, (r) => `${r.employee} (${r.employeeGroup})`).map(([n, h]) => `${n} ${fmtH(h)}`).join("; "),
            mgmtHours: hrs(of("Management")), unlistedHours: hrs(of("Not in roster")),
            lentMembers: new Set(lent.map((l) => l.name)).size, lentHours: r1(lent.reduce((s, l) => s + l.hours, 0)),
            lentDetail: [...lentAgg.entries()].sort((a, b) => b[1] - a[1]).map(([n, h]) => `${n} ${fmtH(h)}`).join("; "),
            ...(() => {
                const tr = clientGroup && client === clientGroup ? trainByDayGroup.get(k) || [] : [];
                const per = new Map<string, number>();
                tr.forEach((t) => per.set(t.employee, (per.get(t.employee) || 0) + t.hours));
                return {
                    trainingMembers: per.size, trainingHours: r1(tr.reduce((a, t) => a + t.hours, 0)),
                    trainingDetail: [...per.entries()].sort((a, b) => b[1] - a[1]).map(([n, h]) => `${n} ${fmtH(h)}`).join("; "),
                };
            })(),
        };
    });

    // ── Monthly (distinct counts — hours are formulas in the workbook) ───
    const months: string[] = [];
    for (const m = start.clone().startOf("month"); m.isSameOrBefore(end); m.add(1, "month")) months.push(m.format("YYYY-MM"));
    const monthClient = new Map<string, DetailRow[]>();
    detail.forEach((r) => { const k = r.month + "|" + r.client; if (!monthClient.has(k)) monthClient.set(k, []); monthClient.get(k)!.push(r); });
    const monthKeys = new Set([...monthClient.keys(), ...daily.map((d) => d.month + "|" + d.client)]);
    const monthly: MonthlyRow[] = [...monthKeys].sort().map((k) => {
        const [month, client] = k.split("|");
        const rows = monthClient.get(k) || [];
        const clientGroup = resolveClient(client).group;
        const helpers = sumBy(rows.filter((r) => r.relation !== "Home team"), (r) => r.employeeGroup).slice(0, 4);
        return {
            month, client, clientGroup, homeTeamSize: clientGroup ? teamSize[clientGroup] || 0 : 0,
            tasksWorked: taskIds.get(k)?.size || 0,
            homeMembersUsed: new Set(rows.filter((r) => r.relation === "Home team").map((r) => r.employee)).size,
            otherMembersUsed: new Set(rows.filter((r) => r.relation !== "Home team").map((r) => r.employee)).size,
            topHelpers: helpers.map(([g, h]) => `${g} ${fmtH(h)}`).join("; "),
            trainingMembers: clientGroup && client === clientGroup ? new Set(training.filter((t) => t.month === month && t.group === clientGroup).map((t) => t.employee)).size : 0,
        };
    });
    const clientList = [...new Set(daily.map((d) => d.client))].sort((a, b) => {
        const ia = clientTeams.indexOf(a), ib = clientTeams.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b);
    });

    // ── Leave (approved; same day rule as the Advanced Export: 9h, half day 4.5h, short leave its hours) ─
    const leaveHours = new Map<string, number>(); // month|personKey
    for (const l of leaves) {
        const p = personFor({ _id: l.employeeId?._id ?? l.employeeId, name: l.employeeName });
        personByKey.set(p.key, p);
        const per = l.durationType === "Half Day" ? 4.5 : l.durationType === "Short Leave" ? l.hours || 2 : 9;
        for (const c = moment.tz(l.from, IST).startOf("day"); c.isSameOrBefore(moment.tz(l.to, IST).startOf("day")); c.add(1, "day")) {
            if (!inRange(c)) continue;
            const k = c.format("YYYY-MM") + "|" + p.key;
            leaveHours.set(k, (leaveHours.get(k) || 0) + per);
        }
    }

    // ── Employee × month (every roster member, every month) ──────────────
    const everyone = new Map<string, Person>();
    roster.forEach((r) => { const p = personFor({ _id: "roster:" + r.initials, name: r.name, initial: r.initials }); everyone.set(p.key, p); });
    personByKey.forEach((p, k) => everyone.set(k, p));
    const otherClientOf = new Map<string, Map<string, number>>();
    detail.filter((r) => r.relation !== "Home team").forEach((r) => {
        const k = r.month + "|" + norm(r.employee);
        if (!otherClientOf.has(k)) otherClientOf.set(k, new Map());
        const m = otherClientOf.get(k)!;
        m.set(r.client, (m.get(r.client) || 0) + r.drafting + r.qc);
    });
    const peopleSorted = [...everyone.values()].sort((a, b) =>
        Number(!a.inRoster) - Number(!b.inRoster) || groups.indexOf(a.group) - groups.indexOf(b.group) || a.name.localeCompare(b.name));
    const employeeMonths: EmployeeMonthRow[] = [];
    for (const month of months) for (const p of peopleSorted) {
        const nc = nonClientHours.get(month + "|" + p.key) || { training: 0, management: 0, it: 0 };
        const oc = [...(otherClientOf.get(month + "|" + norm(p.name))?.entries() || [])].sort((a, b) => b[1] - a[1])[0];
        employeeMonths.push({
            month, person: p, training: r1(nc.training), management: r1(nc.management), it: r1(nc.it),
            leave: r1(leaveHours.get(month + "|" + p.key) || 0), mainOtherClient: oc ? `${oc[0]} ${fmtH(oc[1])}` : "",
        });
    }

    // ── Non-client time by group & month ─────────────────────────────────
    const nonClient: NonClientRow[] = [];
    const allGroups = [...groups, "Not in roster"];
    for (const month of months) for (const g of allGroups) {
        const rows = employeeMonths.filter((e) => e.month === month && e.person.group === g);
        const s = (f: keyof EmployeeMonthRow) => r1(rows.reduce((t, e) => t + (e[f] as number), 0));
        const row = { month, group: g, training: s("training"), management: s("management"), it: s("it"), leave: s("leave") };
        if (g !== "Not in roster" || row.training + row.management + row.it + row.leave > 0) nonClient.push(row);
    }

    // ── Checks ───────────────────────────────────────────────────────────
    const unmatched = new Map<string, { name: string; initials: string; hours: number }>();
    detail.filter((r) => r.relation === "Not in roster").forEach((r) => {
        const u = unmatched.get(r.employee) || { name: r.employee, initials: r.initials, hours: 0 };
        u.hours = r1(u.hours + r.drafting + r.qc);
        unmatched.set(r.employee, u);
    });
    const worked = new Set(detail.map((r) => norm(r.employee)));
    const noTeam = new Map<string, number>();
    detail.filter((r) => !r.clientGroup).forEach((r) => noTeam.set(r.client, r1((noTeam.get(r.client) || 0) + r.drafting + r.qc)));

    return {
        from: options.from, to: options.to, groups, clientTeams, clients: clientList, months,
        detail, training, daily, monthly, employeeMonths, nonClient,
        trainingMembersByMonth: Object.fromEntries(months.map((m) => [m, new Set(training.filter((t) => t.month === m).map((t) => t.employee)).size])),
        checks: {
            unmatchedPeople: [...unmatched.values()].sort((a, b) => b.hours - a.hours),
            idleRoster: roster.filter((r) => !worked.has(norm(r.name))),
            clientsWithoutTeam: [...noTeam.entries()].map(([client, hours]) => ({ client, hours })).sort((a, b) => b.hours - a.hours),
            clientMap: [...clientInfo.values()]
                .map((v) => ({ client: v.raw, group: v.group || "— no home team" })).sort((a, b) => a.client.localeCompare(b.client)),
        },
    };
}
