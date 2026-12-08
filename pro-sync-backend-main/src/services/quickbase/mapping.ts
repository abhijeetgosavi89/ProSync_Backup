/**
 * QB Task Type + Scope → ProSync department / order type / team (pure, unit tested),
 * plus reading and saving the automation settings.
 */
import { DEFAULT_SYNC_WINDOW, resolveWindow, validateWindowPatch } from "./window";
import { DEFAULT_MAPPING, QbAutomationSettings, QbAutomationSettingsDoc, QbMappingRule } from "../../models/quickbaseModel/qbAutomation.model";

/** Compiles a rule pattern safely: invalid or over-long patterns are matched as plain text. */
export function safeRx(src: string): RegExp | null {
    const s = String(src || "").trim();
    if (!s) return null;
    if (s.length > 200) return new RegExp(s.slice(0, 200).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    try {
        return new RegExp(s, "i");
    } catch {
        return new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }
}

/** First rule whose taskType matches QB "Task Type" and whose scope (if set) matches Scope or Job Name. */
export function mapQbTask(t: { taskType?: string; scope?: string; jobName?: string }, rules: QbMappingRule[]): QbMappingRule | null {
    const type = String(t.taskType || "");
    const text = `${t.scope || ""} ${t.jobName || ""}`;
    for (const r of rules || []) {
        const tr = safeRx(r.taskType);
        if (tr && !tr.test(type)) continue;
        if (!tr && !type) continue;
        const sr = safeRx(r.scope);
        if (sr && !sr.test(text)) continue;
        if (!r.orderType) continue;
        return r;
    }
    return null;
}

/** Every order type a QB task type can mean (all rules whose taskType matches, scope ignored). */
export function orderFamily(taskType: string | undefined, rules: QbMappingRule[]): string[] {
    const type = String(taskType || "");
    if (!type) return [];
    const out = new Set<string>();
    for (const r of rules || []) {
        const tr = safeRx(r.taskType);
        if (tr && tr.test(type) && r.orderType) out.add(r.orderType);
    }
    return [...out];
}

const DEFAULTS: QbAutomationSettingsDoc = {
    autoAdd: false,
    revisions: false,
    dueDates: false,
    comments: false,
    dryRun: true,
    goLiveDate: null,
    clientName: "Thermal System",
    clientId: "68dc8fb83cb0ade4f0a10e00",
    mapping: DEFAULT_MAPPING,
    reminderHours: 2,
    syncWindow: DEFAULT_SYNC_WINDOW,
};

/** Current settings. Reading never creates the document; missing values fall back to the safe defaults (all off, dry run on). */
export async function getAutomationSettings(): Promise<QbAutomationSettingsDoc> {
    const doc: any = await QbAutomationSettings.findOne({ key: "default" }).lean();
    if (!doc) return { ...DEFAULTS, mapping: [...DEFAULT_MAPPING] };
    return {
        ...DEFAULTS,
        ...doc,
        mapping: Array.isArray(doc.mapping) && doc.mapping.length ? doc.mapping : [...DEFAULT_MAPPING],
        syncWindow: resolveWindow(doc.syncWindow),
    };
}

const BOOL_KEYS = ["autoAdd", "revisions", "dueDates", "comments", "dryRun"] as const;
const str = (v: any, max = 120) => String(v ?? "").trim().slice(0, max);

/** Validates and saves a partial update from Settings. Returns the saved settings. */
export async function saveAutomationSettings(patch: any, byUser: string): Promise<QbAutomationSettingsDoc> {
    const set: Record<string, any> = { updatedBy: str(byUser), updatedAt: new Date() };
    for (const k of BOOL_KEYS) if (typeof patch?.[k] === "boolean") set[k] = patch[k];
    if (patch && "goLiveDate" in patch) {
        if (patch.goLiveDate === null || patch.goLiveDate === "") set.goLiveDate = null;
        else {
            const d = new Date(patch.goLiveDate);
            if (Number.isNaN(d.getTime())) throw Object.assign(new Error("goLiveDate must be a date"), { status: 400 });
            set.goLiveDate = d;
        }
    }
    if (patch?.reminderHours !== undefined) {
        const h = Number(patch.reminderHours);
        if (!Number.isFinite(h) || h < 0 || h > 72) throw Object.assign(new Error("reminderHours must be 0–72"), { status: 400 });
        set.reminderHours = h;
    }
    if (patch?.syncWindow !== undefined) {
        const cur = resolveWindow(((await QbAutomationSettings.findOne({ key: "default" }).select("syncWindow").lean()) as any)?.syncWindow);
        set.syncWindow = validateWindowPatch(patch.syncWindow, cur);
    }
    if (patch?.clientName !== undefined) set.clientName = str(patch.clientName);
    if (patch?.clientId !== undefined) {
        const id = str(patch.clientId, 24);
        if (id && !/^[a-f0-9]{24}$/i.test(id)) throw Object.assign(new Error("clientId is not a valid id"), { status: 400 });
        set.clientId = id;
    }
    if (Array.isArray(patch?.mapping)) {
        if (patch.mapping.length > 100) throw Object.assign(new Error("At most 100 mapping rules"), { status: 400 });
        set.mapping = patch.mapping.map((r: any) => ({
            taskType: str(r?.taskType, 200),
            scope: str(r?.scope, 200),
            department: str(r?.department),
            orderType: str(r?.orderType),
            projectType: str(r?.projectType),
            teamId: /^[a-f0-9]{24}$/i.test(str(r?.teamId, 24)) ? str(r?.teamId, 24) : "",
        }));
    }
    await QbAutomationSettings.updateOne({ key: "default" }, { $set: set, $setOnInsert: { key: "default" } }, { upsert: true });
    return getAutomationSettings();
}
