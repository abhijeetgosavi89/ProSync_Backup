/**
 * Matching a QuickBase task to a ProSync project — the rules proven by the 02-Dec read-only check
 * (160 of 162 open Thermal jobs matched automatically; the other 2 are covered by project.qbKeys).
 *
 * The pure helpers (normNo, normName, numKeys, nameKeys, pickProject) have no DB access and are unit
 * tested; findProjectForQbTask() is the thin DB wrapper used by the automation and the backfill script.
 */
import Project from "../../models/projectModel/project.model";

/** "C27 - 00698" → "C2700698". Upper case, letters and digits only. */
export const normNo = (s: unknown): string => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** "CF Market Mall & Co." → "cf market mall and co". */
export const normName = (s: unknown): string =>
    String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Number keys in a QuickBase reference:
 *  - the whole value ("C27 - 00698" → "C2700698"),
 *  - "Project Opportunity #51883" → "51883",
 *  - a leading number "2516027 CF Market Mall" → "2516027" (or a leading "C27-00698").
 * Keys shorter than 4 characters are dropped (too ambiguous).
 */
export function numKeys(s: unknown): string[] {
    const v = String(s ?? "");
    const out = [normNo(v)];
    const op = /opportunity\s*#?\s*(\d{4,})/i.exec(v);
    if (op) out.push(op[1]);
    const lead = /^\s*([A-Z]?\d{2}\s*-\s*\d{4,5}|\d{5,8})/i.exec(v);
    if (lead) out.push(normNo(lead[1]));
    return [...new Set(out.filter((n) => n.length >= 4))];
}

export interface QbTaskRef {
    billingNumber?: string;
    projectNumber?: string;
    relatedJob?: string;
    jobName?: string;
}

/** Every number key a QB task offers, in priority order (billing number first). */
export const qbNumberKeys = (t: QbTaskRef): string[] =>
    [...new Set([t.billingNumber, t.projectNumber, t.relatedJob].flatMap(numKeys))];

/** Name keys a QB task offers (job name, then project number in case it holds a name). */
export const qbNameKeys = (t: QbTaskRef): string[] =>
    [...new Set([t.jobName, t.projectNumber].map(normName).filter(Boolean))];

export interface ProjectLite {
    _id: any;
    projectNumber?: string;
    projectName?: string;
    clientName?: string;
    qbKeys?: string[];
    createdAt?: Date | string;
}

export type MatchHow = "qbKey" | "number" | "name" | "name (partial)";

/**
 * Picks the ProSync project for a QB task from a candidate list (pure; candidates are usually the
 * client's projects). Order: explicit qbKeys → project number → exact name → partial name (≥ 8 chars).
 * Among several equal hits the newest project wins.
 */
export function pickProject(t: QbTaskRef, projects: ProjectLite[]): { project: ProjectLite; how: MatchHow } | null {
    const newest = (list: ProjectLite[]) =>
        [...list].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())[0];
    const nos = qbNumberKeys(t);
    const names = qbNameKeys(t);

    const rawKeys = new Set([...[t.billingNumber, t.projectNumber, t.jobName].map(normNo).filter(Boolean), ...nos]);
    const byKey = projects.filter((p) => (p.qbKeys || []).some((k) => rawKeys.has(normNo(k))));
    if (byKey.length) return { project: newest(byKey), how: "qbKey" };

    for (const n of nos) {
        const hits = projects.filter((p) => normNo(p.projectNumber) === n);
        if (hits.length) return { project: newest(hits), how: "number" };
    }
    for (const n of names) {
        const hits = projects.filter((p) => normName(p.projectName) === n);
        if (hits.length) return { project: newest(hits), how: "name" };
    }
    const jn = normName(t.jobName);
    if (jn.length >= 8) {
        const hits = projects.filter((p) => {
            const n = normName(p.projectName);
            return n.length >= 8 && (jn.includes(n) || n.includes(jn));
        });
        if (hits.length) return { project: newest(hits), how: "name (partial)" };
    }
    return null;
}

/** Client-name filter for the Thermal Systems projects ("Thermal System" in ProSync). */
export const THERMAL_CLIENT_RX = /therm/i;

/**
 * DB wrapper: finds the ProSync project for a QB task among the given client's projects.
 * Read-only. Pass `cache` (from loadClientProjects) when matching many tasks in one run.
 */
export async function loadClientProjects(clientRx: RegExp = THERMAL_CLIENT_RX): Promise<ProjectLite[]> {
    return (await Project.find(
        { clientName: clientRx, isDeleted: { $ne: true } },
        { projectNumber: 1, projectName: 1, clientName: 1, qbKeys: 1, createdAt: 1 }
    ).lean()) as any;
}

export async function findProjectForQbTask(t: QbTaskRef, cache?: ProjectLite[]) {
    const projects = cache || (await loadClientProjects());
    return pickProject(t, projects);
}
