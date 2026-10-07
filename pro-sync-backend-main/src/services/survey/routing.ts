import mongoose from "mongoose";
import { SurveyRouting, SurveyTemplate } from "../../models/surveyModel/survey.models";
import Designation from "../../models/designationModel/designation.model";
import Employee from "../../models/employeeModel/employee.model";

/**
 * Which 360° form a rater fills about a subject, from their designations.
 *
 *  1. Each designation belongs to a group (Leaders / JR-Senior / Intern-Trainee, editable).
 *  2. A rule maps (rater group → subject group) to a form series.
 *  3. No exact rule (peers, managers, unknown designations) → the CLOSEST rule:
 *     same subject group first, then the nearest rater group; ties go to the more
 *     senior rater (a review rather than upward feedback). Marked "closest".
 *  A designation in no group is placed in the group whose members' levels are nearest.
 */

export type Source = "auto" | "closest";
export interface Group { key: string; label: string; rank: number; designations: string[] }
export interface Rule { raterGroup: string; subjectGroup: string; seriesId: string }
export interface RoutingConfig { groups: Group[]; rules: Rule[] }
export interface Resolved { seriesId: string | null; source: Source; raterGroup: string | null; subjectGroup: string | null; exact: boolean }

const norm = (s: any) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*[-–]\s*/g, " - ");

export const DEFAULT_GROUPS: Group[] = [
    {
        key: "leader", label: "Leaders", rank: 1,
        designations: ["Team Leader", "Asst. Team Leader", "Asst. Project Manager", "Manager", "Asst. Manager", "Asst. Manager - Operations", "Asst. Manager - QC", "Engineering Manager", "Trainer"],
    },
    { key: "senior", label: "JR / Senior", rank: 2, designations: ["Senior Design Engineer", "Design Engineer", "Junior Design Engineer"] },
    { key: "intern", label: "Intern / Trainee", rank: 3, designations: ["Trainee Design Engineer", "Intern Trainee Design Engineer", "Intern"] },
];
/** Default rules by seeded form (systemKey). */
export const DEFAULT_RULES: { raterGroup: string; subjectGroup: string; systemKey: string }[] = [
    { raterGroup: "senior", subjectGroup: "intern", systemKey: "intern_by_junior" },
    { raterGroup: "leader", subjectGroup: "intern", systemKey: "intern_by_junior" },
    { raterGroup: "intern", subjectGroup: "senior", systemKey: "senior_by_intern" },
    { raterGroup: "leader", subjectGroup: "senior", systemKey: "senior_by_teamleader" },
    { raterGroup: "senior", subjectGroup: "leader", systemKey: "teamleader_by_senior" },
    { raterGroup: "intern", subjectGroup: "leader", systemKey: "teamleader_by_senior" },
];

/**
 * Group for a designation. `levels` maps normalised designation → org level
 * (1 = highest) and is used only for designations that aren't in any group.
 */
export function groupOf(designation: any, cfg: RoutingConfig, levels: Map<string, number> = new Map()): { group: Group | null; inferred: boolean } {
    const d = norm(designation);
    if (d) {
        const g = cfg.groups.find((x) => x.designations.some((n) => norm(n) === d));
        if (g) return { group: g, inferred: false };
    }
    // Not grouped: nearest group by average level of its members.
    const lvl = levels.get(d);
    if (lvl === undefined || !cfg.groups.length) return { group: null, inferred: true };
    let best: Group | null = null, bestDiff = Infinity;
    for (const g of cfg.groups) {
        const ls = g.designations.map((n) => levels.get(norm(n))).filter((x): x is number => typeof x === "number");
        if (!ls.length) continue;
        const diff = Math.abs(ls.reduce((a, b) => a + b, 0) / ls.length - lvl);
        if (diff < bestDiff || (diff === bestDiff && best && g.rank < best.rank)) { best = g; bestDiff = diff; }
    }
    return { group: best, inferred: true };
}

/** Pure: pick the form series for one pair. `validSeries` = series that currently have an active form. */
export function resolvePair(raterDesignation: any, subjectDesignation: any, cfg: RoutingConfig, validSeries: Set<string>, levels: Map<string, number> = new Map()): Resolved {
    const r = groupOf(raterDesignation, cfg, levels);
    const s = groupOf(subjectDesignation, cfg, levels);
    const rules = cfg.rules.filter((x) => validSeries.has(String(x.seriesId)));
    const raterKey = r.group?.key || null, subjectKey = s.group?.key || null;
    if (!rules.length) return { seriesId: null, source: "closest", raterGroup: raterKey, subjectGroup: subjectKey, exact: false };

    const exact = rules.find((x) => x.raterGroup === raterKey && x.subjectGroup === subjectKey);
    if (exact) {
        const isExact = !r.inferred && !s.inferred;
        return { seriesId: String(exact.seriesId), source: isExact ? "auto" : "closest", raterGroup: raterKey, subjectGroup: subjectKey, exact: isExact };
    }
    // Closest: unknown groups count as the middle rank.
    const ranks = cfg.groups.map((g) => g.rank);
    const mid = ranks.length ? (Math.min(...ranks) + Math.max(...ranks)) / 2 : 2;
    const rankOf = (key: string | null) => cfg.groups.find((g) => g.key === key)?.rank ?? mid;
    const rr = r.group?.rank ?? mid, sr = s.group?.rank ?? mid;
    const scored = rules.map((x) => ({ x, subj: Math.abs(rankOf(x.subjectGroup) - sr), rater: Math.abs(rankOf(x.raterGroup) - rr), raterRank: rankOf(x.raterGroup) }));
    scored.sort((a, b) => a.subj - b.subj || a.rater - b.rater || a.raterRank - b.raterRank);
    return { seriesId: String(scored[0].x.seriesId), source: "closest", raterGroup: raterKey, subjectGroup: subjectKey, exact: false };
}

// ── Config (DB) ───────────────────────────────────────────────────────

/** Latest active form per series. */
export async function latestForms() {
    const list: any[] = await SurveyTemplate.find({ isLatest: true, status: "active" }).select("seriesId name systemKey raterLabel subjectLabel version").lean();
    return new Map(list.map((t) => [String(t.seriesId), t]));
}

export async function getRoutingDoc(): Promise<RoutingConfig & { updatedAt?: Date; isDefault?: boolean }> {
    const doc: any = await SurveyRouting.findOne({ singleton: "routing" }).lean();
    if (doc?.groups?.length) return { groups: doc.groups, rules: (doc.rules || []).map((r: any) => ({ ...r, seriesId: String(r.seriesId) })), updatedAt: doc.updatedAt };
    // Not configured yet → defaults built from the seeded forms.
    const sys: any[] = await SurveyTemplate.find({ systemKey: { $in: DEFAULT_RULES.map((r) => r.systemKey) }, isLatest: true }).select("seriesId systemKey").lean();
    const bySys = new Map(sys.map((t) => [t.systemKey, String(t.seriesId)]));
    return {
        groups: DEFAULT_GROUPS,
        rules: DEFAULT_RULES.filter((r) => bySys.has(r.systemKey)).map((r) => ({ raterGroup: r.raterGroup, subjectGroup: r.subjectGroup, seriesId: bySys.get(r.systemKey)! })),
        isDefault: true,
    };
}

export async function designationLevels() {
    const list: any[] = await Designation.find({}).select("name level code isActive").lean();
    return { list, levels: new Map(list.map((d) => [norm(d.name), Number(d.level) || 99])) };
}

export class RoutingError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}

/** Validate + save groups and rules. */
export async function saveRouting(body: any, actor: any) {
    const groups: Group[] = (Array.isArray(body?.groups) ? body.groups : []).map((g: any, i: number) => ({
        key: String(g.key || "").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 40) || `group_${i + 1}`,
        label: String(g.label || "").trim().slice(0, 60),
        rank: Math.max(1, Math.min(20, Number(g.rank) || i + 1)),
        designations: [...new Set((Array.isArray(g.designations) ? g.designations : []).map((d: any) => String(d).trim()).filter(Boolean))] as string[],
    }));
    if (!groups.length) throw new RoutingError("Add at least one group.");
    if (groups.some((g) => !g.label)) throw new RoutingError("Every group needs a name.");
    if (new Set(groups.map((g) => g.key)).size !== groups.length) throw new RoutingError("Group names must be different.");
    const seen = new Map<string, string>();
    for (const g of groups) for (const d of g.designations) {
        const k = norm(d);
        if (seen.has(k)) throw new RoutingError(`“${d}” is in both ${seen.get(k)} and ${g.label}. A designation can be in one group only.`);
        seen.set(k, g.label);
    }
    const forms = await latestForms();
    const keys = new Set(groups.map((g) => g.key));
    const rules: Rule[] = [];
    const pairSeen = new Set<string>();
    for (const r of Array.isArray(body?.rules) ? body.rules : []) {
        if (!r?.seriesId) continue; // "closest form" — no rule
        if (!keys.has(r.raterGroup) || !keys.has(r.subjectGroup)) continue;
        if (!mongoose.isValidObjectId(r.seriesId) || !forms.has(String(r.seriesId))) throw new RoutingError("A rule points at a form that's archived or missing.");
        const k = `${r.raterGroup}|${r.subjectGroup}`;
        if (pairSeen.has(k)) continue;
        pairSeen.add(k);
        rules.push({ raterGroup: r.raterGroup, subjectGroup: r.subjectGroup, seriesId: String(r.seriesId) });
    }
    if (!rules.length) throw new RoutingError("Choose a form for at least one rater → person combination.");
    await SurveyRouting.updateOne(
        { singleton: "routing" },
        { $set: { groups, rules: rules.map((r) => ({ ...r, seriesId: new mongoose.Types.ObjectId(r.seriesId) })), updatedBy: actor?._id } },
        { upsert: true }
    );
    return getRoutingDoc();
}

/**
 * Resolve forms for pairs of employee ids → { key "r|s" → { templateId, formName, source, … } }.
 * Uses each form's latest active version.
 */
export async function resolvePairs(pairs: { raterId: string; subjectId: string }[]) {
    const [cfg, forms, { levels }] = await Promise.all([getRoutingDoc(), latestForms(), designationLevels()]);
    const ids = [...new Set(pairs.flatMap((p) => [String(p.raterId), String(p.subjectId)]))].filter((x) => mongoose.isValidObjectId(x));
    const emps: any[] = await Employee.find({ _id: { $in: ids } }).select("designation").lean();
    const desig = new Map(emps.map((e) => [String(e._id), e.designation]));
    const valid = new Set([...forms.keys()]);
    const out = new Map<string, { templateId: string | null; seriesId: string | null; formName: string; source: Source; raterGroup: string | null; subjectGroup: string | null }>();
    for (const p of pairs) {
        const r = resolvePair(desig.get(String(p.raterId)), desig.get(String(p.subjectId)), cfg, valid, levels);
        const t: any = r.seriesId ? forms.get(r.seriesId) : null;
        out.set(`${p.raterId}|${p.subjectId}`, { templateId: t ? String(t._id) : null, seriesId: r.seriesId, formName: t?.name || "", source: r.source, raterGroup: r.raterGroup, subjectGroup: r.subjectGroup });
    }
    return out;
}

/** Everything the settings screen needs. */
export async function routingForEditor() {
    const [cfg, forms, { list }] = await Promise.all([getRoutingDoc(), latestForms(), designationLevels()]);
    const counts: any[] = await Employee.aggregate([{ $match: { isDeleted: { $ne: true } } }, { $group: { _id: "$designation", n: { $sum: 1 } } }]);
    const people = new Map(counts.map((c) => [norm(c._id), c.n]));
    const names = new Map<string, any>();
    for (const d of list) names.set(norm(d.name), { name: d.name, level: d.level, code: d.code, active: d.isActive !== false, people: people.get(norm(d.name)) || 0 });
    // Designations used by employees but missing from the Designation list.
    for (const c of counts) if (c._id && !names.has(norm(c._id))) names.set(norm(c._id), { name: c._id, level: null, code: "", active: true, people: c.n });
    return {
        ...cfg,
        designations: [...names.values()].sort((a, b) => (a.level ?? 99) - (b.level ?? 99) || a.name.localeCompare(b.name)),
        forms: [...forms.values()].map((t) => ({ seriesId: String(t.seriesId), templateId: String(t._id), name: t.name, raterLabel: t.raterLabel, subjectLabel: t.subjectLabel, version: t.version })),
    };
}
