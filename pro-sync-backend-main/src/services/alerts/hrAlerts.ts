/**
 * HR alerts & celebrations → Microsoft Teams (via a Power Automate workflow webhook).
 *
 * - Every alert has a unique key, stored in `hr_alerts` before anything is sent, so an event is
 *   announced once even if a cron job re-runs or several server processes run it.
 * - Alerts raised during one cron run share a batch and go to Teams as ONE grouped card.
 * - Decisions and celebrations go out straight away as their own card.
 * - Failed posts are retried (3 quick attempts, then again on the next runs for 3 days).
 *
 * Config: TEAMS_WEBHOOK_URL (secret — .env only) and Settings → HR → Teams switches.
 */
import { HrAlert } from "../../models/alertModel/hrAlert.model";
import { getHrSettings } from "../../models/hrModel/hrSettings.model";
import { buildTeamsMessage, isTeamsWebhookUrl, appUrl, TeamsCardInput, TeamsItem, TeamsTone } from "./teamsCard";

export type AlertChannel = "hr" | "celebration";

const KIND_SECTIONS: Record<string, string> = {
    probation_started: "🧑‍💼 New joiners — probation started",
    probation_review_opened: "📝 Probation ending — review opened",
    probation_due_7d: "⏰ Probation review due this week",
    probation_overdue: "⚠️ Probation ended — decision pending",
    probation_needs_status: "❓ Probation status missing",
    probation_submitted: "✅ Manager reviews submitted",
    document_expiring: "📄 Documents expiring / expired",
    exit_upcoming: "🚪 Exits",
    onboarding_due: "🗂️ Onboarding overdue",
    policy_pending: "📜 Policy acknowledgements pending",
};

const webhookUrl = () => (process.env.TEAMS_WEBHOOK_URL || "").trim();
export const link = (path?: string) => appUrl(process.env.FRONTEND_URL, path);

/** Settings → HR → Teams (defaults: everything on). */
async function teamsSettings() {
    const s: any = await getHrSettings().catch(() => ({}));
    const t = s?.teams || {};
    return { enabled: t.enabled !== false, hrAlerts: t.hrAlerts !== false, celebrations: t.celebrations !== false };
}

/** Why a channel can't post right now (null = it can). */
export async function blockedReason(channel: AlertChannel | "test"): Promise<string | null> {
    const url = webhookUrl();
    if (!url) return "TEAMS_WEBHOOK_URL is not set on this server";
    if (!isTeamsWebhookUrl(url)) return "TEAMS_WEBHOOK_URL is not a Power Automate / Teams webhook URL";
    if (process.env.TEAMS_ALERTS_ENABLED === "false") return "TEAMS_ALERTS_ENABLED=false on this server";
    if (channel === "test") return null;
    const s = await teamsSettings();
    if (!s.enabled) return "Teams messages are switched off in HR settings";
    if (channel === "hr" && !s.hrAlerts) return "HR alerts to Teams are switched off in HR settings";
    if (channel === "celebration" && !s.celebrations) return "Celebrations to Teams are switched off in HR settings";
    return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** POST a message to the workflow. Retries network errors, 429 and 5xx (3 attempts). Never throws. */
export async function postToTeams(message: unknown): Promise<{ ok: boolean; status?: number; error?: string; attempts: number }> {
    const url = webhookUrl();
    if (!isTeamsWebhookUrl(url)) return { ok: false, error: "Webhook URL missing or invalid", attempts: 0 };
    let last: { status?: number; error?: string } = {};
    for (let attempt = 1; attempt <= 3; attempt++) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        try {
            const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(message), signal: ctrl.signal });
            if (res.ok) return { ok: true, status: res.status, attempts: attempt };
            const text = (await res.text().catch(() => "")).slice(0, 300);
            last = { status: res.status, error: `HTTP ${res.status}${text ? `: ${text}` : ""}` };
            if (res.status < 500 && res.status !== 429) break; // 4xx: retrying won't help
        } catch (e: any) {
            last = { error: e?.name === "AbortError" ? "Timed out after 15s" : String(e?.message || e) };
        } finally {
            clearTimeout(timer);
        }
        if (attempt < 3) await sleep(attempt * 1500);
    }
    return { ok: false, status: last.status, error: last.error, attempts: 3 };
}

async function markResult(ids: any[], r: { ok: boolean; error?: string; attempts: number }) {
    await HrAlert.updateMany(
        { _id: { $in: ids } },
        r.ok
            ? { $set: { "teams.status": "sent", "teams.sentAt": new Date(), "teams.lastError": null }, $inc: { "teams.attempts": r.attempts } }
            : { $set: { "teams.status": "failed", "teams.lastError": r.error || "failed" }, $inc: { "teams.attempts": r.attempts || 1 } }
    );
}

const isDup = (e: any) => e?.code === 11000;

/**
 * Record an HR alert. With `batchId` it waits for flushBatch() (one grouped card per cron run);
 * without, it is posted straight away. Returns null when this key was already announced.
 */
export async function raiseHrAlert(a: {
    key: string; kind: string; title: string; text?: string; icon?: string; tone?: TeamsTone; link?: string; employeeId?: any; batchId?: string; createdBy?: any;
}) {
    let doc: any;
    try {
        doc = await HrAlert.create({ ...a, channel: "hr" });
    } catch (e) {
        if (isDup(e)) return null;
        console.error("[hrAlerts] could not record alert", a.key, e);
        return null;
    }
    if (a.batchId) return doc;
    const blocked = await blockedReason("hr");
    if (blocked) { await HrAlert.updateOne({ _id: doc._id }, { $set: { "teams.status": "skipped", "teams.reason": blocked } }); return doc; }
    const r = await postToTeams(buildTeamsMessage({
        title: a.title, icon: a.icon, tone: a.tone, text: a.text, url: link(a.link), footer: "ProSync · HR alert",
    }));
    await markResult([doc._id], r);
    return doc;
}

/** One-off card (celebrations, decisions). Returns null when this key was already announced. */
export async function announce(a: { key: string; channel: AlertChannel; kind: string; card: TeamsCardInput; employeeId?: any; createdBy?: any }) {
    let doc: any;
    try {
        doc = await HrAlert.create({
            key: a.key, channel: a.channel, kind: a.kind, title: a.card.title, text: a.card.text, icon: a.card.icon, employeeId: a.employeeId, card: a.card, createdBy: a.createdBy,
        });
    } catch (e) {
        if (isDup(e)) return null;
        console.error("[hrAlerts] could not record message", a.key, e);
        return null;
    }
    const blocked = await blockedReason(a.channel);
    if (blocked) { await HrAlert.updateOne({ _id: doc._id }, { $set: { "teams.status": "skipped", "teams.reason": blocked } }); return doc; }
    await markResult([doc._id], await postToTeams(buildTeamsMessage(a.card)));
    return doc;
}

/** Build the grouped card for a set of HR alerts (pure). */
export function digestCard(alerts: any[], heading = "HR alerts"): TeamsCardInput {
    const groups = new Map<string, TeamsItem[]>();
    for (const a of alerts) {
        const section = KIND_SECTIONS[a.kind] || "Other";
        if (!groups.has(section)) groups.set(section, []);
        groups.get(section)!.push({ icon: a.icon, title: a.title, text: a.text, tone: a.tone });
    }
    const order = Object.values(KIND_SECTIONS);
    const sections = [...groups.entries()]
        .sort((x, y) => (order.indexOf(x[0]) + 1 || 99) - (order.indexOf(y[0]) + 1 || 99))
        .map(([title, items]) => ({ title, items }));
    const date = new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    return {
        icon: "🧑‍💼",
        title: `${heading} — ${date}`,
        subtitle: `${alerts.length} item${alerts.length === 1 ? "" : "s"} need${alerts.length === 1 ? "s" : ""} HR attention`,
        sections,
        url: link("/hr"),
        urlLabel: "Open HR in ProSync",
        footer: "ProSync · daily HR alerts",
    };
}

/** Post all pending alerts of a cron run as one card. */
export async function flushBatch(batchId: string): Promise<{ count: number; ok: boolean; skipped?: string }> {
    const alerts: any[] = await HrAlert.find({ batchId, "teams.status": "pending" }).sort({ createdAt: 1 }).lean();
    if (!alerts.length) return { count: 0, ok: true };
    const ids = alerts.map((a) => a._id);
    const blocked = await blockedReason("hr");
    if (blocked) {
        await HrAlert.updateMany({ _id: { $in: ids } }, { $set: { "teams.status": "skipped", "teams.reason": blocked } });
        return { count: alerts.length, ok: false, skipped: blocked };
    }
    const r = await postToTeams(buildTeamsMessage(digestCard(alerts)));
    await markResult(ids, r);
    return { count: alerts.length, ok: r.ok };
}

/** Run a job that raises HR alerts, then send them as one Teams card. */
export async function withHrBatch<T>(run: (batchId: string) => Promise<T>): Promise<{ result: T; teams: Awaited<ReturnType<typeof flushBatch>> }> {
    const batchId = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const result = await run(batchId);
    const teams = await flushBatch(batchId).catch((e) => ({ count: 0, ok: false, skipped: String(e?.message || e) }));
    return { result, teams };
}

/** Re-send failed messages (max 5 attempts, last 3 days). Batched HR alerts are re-sent together. */
export async function retryFailedTeams(): Promise<{ retried: number; sent: number }> {
    const since = new Date(Date.now() - 3 * 86400000);
    const failed: any[] = await HrAlert.find({ "teams.status": "failed", "teams.attempts": { $lt: 5 }, createdAt: { $gte: since } }).sort({ createdAt: 1 }).limit(200).lean();
    if (!failed.length) return { retried: 0, sent: 0 };
    let sent = 0;
    const grouped = failed.filter((a) => !a.card && a.channel === "hr");
    const single = failed.filter((a) => a.card);
    if (grouped.length && !(await blockedReason("hr"))) {
        const r = await postToTeams(buildTeamsMessage(digestCard(grouped, "HR alerts (re-sent)")));
        await markResult(grouped.map((a) => a._id), r);
        if (r.ok) sent += grouped.length;
    }
    for (const a of single) {
        if (await blockedReason(a.channel)) continue;
        const r = await postToTeams(buildTeamsMessage(a.card));
        await markResult([a._id], r);
        if (r.ok) sent++;
    }
    return { retried: failed.length, sent };
}

/** Settings page: is Teams set up, and what happened lately. */
export async function teamsStatus() {
    const url = webhookUrl();
    const [settings, lastSent, lastFailed, counts] = await Promise.all([
        teamsSettings(),
        HrAlert.findOne({ "teams.status": "sent" }).sort({ "teams.sentAt": -1 }).select("title kind channel teams createdAt").lean(),
        HrAlert.findOne({ "teams.status": "failed" }).sort({ updatedAt: -1 }).select("title kind channel teams createdAt updatedAt").lean(),
        HrAlert.aggregate([{ $match: { createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } } }, { $group: { _id: "$teams.status", n: { $sum: 1 } } }]),
    ]);
    return {
        configured: !!url,
        validUrl: isTeamsWebhookUrl(url),
        serverSwitch: process.env.TEAMS_ALERTS_ENABLED !== "false",
        settings,
        last30Days: Object.fromEntries((counts as any[]).map((c) => [c._id, c.n])),
        lastSent,
        lastFailed,
    };
}

/** Recent alerts for the HR alert log. */
export async function recentAlerts(limit = 50) {
    return HrAlert.find({ channel: { $ne: "test" } }).sort({ createdAt: -1 }).limit(Math.min(200, limit)).select("-card").populate("employeeId", "firstName lastName initials color").lean();
}

/** "Send test message" — always a clearly labelled test, never real employee data. */
export async function sendTestMessage(actor?: any) {
    const blocked = await blockedReason("test");
    if (blocked) return { ok: false, error: blocked };
    const who = `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "HR";
    const card = buildTeamsMessage({
        icon: "✅",
        title: "ProSync is connected to this Teams channel",
        subtitle: "Test message — no action needed",
        tone: "good",
        text: "From now on this channel receives ProSync celebrations (birthdays, work anniversaries, probation confirmations, new joiners) and HR alerts (probation, documents, exits, onboarding, policies).",
        facts: [{ title: "Sent by", value: who }, { title: "Sent at", value: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) }],
        url: link("/hr/settings"),
        urlLabel: "HR settings",
        footer: "ProSync · Teams connection test",
    });
    const r = await postToTeams(card);
    await HrAlert.create({
        key: `test:${Date.now()}`, channel: "test", kind: "test", title: "Teams connection test", createdBy: actor?._id,
        teams: r.ok ? { status: "sent", attempts: r.attempts, sentAt: new Date() } : { status: "failed", attempts: r.attempts, lastError: r.error },
    }).catch(() => undefined);
    return r;
}
