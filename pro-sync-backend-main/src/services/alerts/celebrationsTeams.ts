/**
 * Morning Teams card: today's birthdays, work anniversaries, new joiners and other events,
 * plus a dedicated congratulations card (and in-app message) for every probation confirmed today.
 * Each is keyed by date, so a re-run never posts twice.
 */
import moment from "moment-timezone";
import Employee from "../../models/employeeModel/employee.model";
import { listCelebrations } from "../celebrationService";
import { announce, link } from "./hrAlerts";
import { TeamsItem } from "./teamsCard";

const TZ = "Asia/Kolkata";
const nameOf = (e: any) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim();
export const ordinal = (n: number) => {
    const sfx = ["th", "st", "nd", "rd"], v = n % 100;
    return `${n}${sfx[(v - 20) % 10] || sfx[v] || sfx[0]}`;
};

/** Pure: build the sections of the daily card. */
export function todaySections(input: { celebrations: any[]; joiners: any[]; activeIds: Set<string>; today: Date }) {
    const birthdays: TeamsItem[] = [];
    const anniversaries: TeamsItem[] = [];
    const events: TeamsItem[] = [];
    const confirmed: any[] = [];
    const year = input.today.getFullYear();
    for (const c of input.celebrations) {
        if (c.daysUntilNext !== 0 || c.visibility === "private" || c.isActive === false) continue;
        const emp = c.employeeId && typeof c.employeeId === "object" ? c.employeeId : null;
        if (c.employeeId && (!emp || !input.activeIds.has(String(emp._id)))) continue; // left the company
        const who = emp ? nameOf(emp) : "";
        const role = emp?.designation ? ` (${emp.designation})` : "";
        if (c.type === "birthday") birthdays.push({ icon: "🎂", title: who, text: `Happy birthday${role ? ` to our ${emp.designation}` : ""}!` });
        else if (c.type === "work_anniversary") {
            const years = year - new Date(c.date).getFullYear();
            if (years <= 0) continue; // the joining day itself is a "new joiner"
            anniversaries.push({ icon: "🎉", title: who, text: `${ordinal(years)} work anniversary — ${years} year${years === 1 ? "" : "s"} with us${role ? ` ${role}` : ""}` });
        } else if (c.type === "probation_confirmed") confirmed.push(c);
        else events.push({ icon: c.icon || "⭐", title: c.customLabel || who || "Event", text: who && c.customLabel ? who : undefined });
    }
    const welcome: TeamsItem[] = input.joiners.map((e) => ({
        icon: "👋", title: nameOf(e), text: `joins us today${e.designation ? ` as ${e.designation}` : ""}${e.department ? ` · ${e.department}` : ""} — please make them feel welcome!`,
    }));
    const sections = [
        { title: "🎂 Birthdays", items: birthdays },
        { title: "🎉 Work anniversaries", items: anniversaries },
        { title: "👋 Welcome to the team", items: welcome },
        { title: "⭐ Events", items: events },
    ].filter((s) => s.items.length);
    return { sections, confirmed, count: birthdays.length + anniversaries.length + welcome.length + events.length };
}

/** Cron (morning): post today's celebrations to Teams. */
export async function announceTodaysCelebrations(): Promise<{ posted: boolean; items: number; confirmations: number }> {
    const now = moment.tz(TZ);
    const dayKey = now.format("YYYY-MM-DD");
    const [celebrations, active] = await Promise.all([
        listCelebrations({}),
        Employee.find({ isDeleted: { $ne: true }, employmentStatus: { $ne: "exited" } }).select("_id firstName lastName designation department dateOfJoining").lean(),
    ]);
    const activeIds = new Set((active as any[]).map((e) => String(e._id)));
    const joiners = (active as any[]).filter((e) => e.dateOfJoining && moment.tz(e.dateOfJoining, TZ).format("YYYY-MM-DD") === dayKey);
    const { sections, confirmed, count } = todaySections({ celebrations, joiners, activeIds, today: new Date(now.year(), now.month(), now.date()) });

    let posted = false;
    if (count) {
        const doc = await announce({
            key: `celebrations-today:${dayKey}`, channel: "celebration", kind: "celebrations_today",
            card: {
                icon: "🎉", tone: "accent",
                title: `Today's celebrations — ${now.format("ddd, D MMM")}`,
                subtitle: "Take a moment to wish your colleagues!",
                sections,
                url: link("/super-admin/celebrations"), urlLabel: "Send wishes in ProSync",
                footer: "ProSync · Celebrations",
            },
        });
        posted = !!doc;
    }

    // Probation confirmations dated today get their own congratulations card + in-app message.
    const { congratulateConfirmed } = await import("../coreHr/probation");
    const full = confirmed.length
        ? ((await Employee.find({ _id: { $in: confirmed.map((c) => c.employeeId?._id) } }).select("firstName lastName designation department dateOfJoining").lean()) as any[])
        : [];
    for (const e of full) await congratulateConfirmed(e, now.clone().startOf("day").toDate());
    return { posted, items: count, confirmations: full.length };
}
