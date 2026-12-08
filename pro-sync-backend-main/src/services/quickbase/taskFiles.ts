/**
 * QuickBase task files (task_documents + document_revisions) and time cards (time_cards) — shaped for the
 * ProSync task's QuickBase panel. Pure functions over the synced records (qb_records.f keyed by QuickBase field id);
 * the database reads are in taskFilesService.ts. Nothing here calls QuickBase.
 *
 * Field ids (Thermal BIM Manager app):
 *   task_documents    6 Title · 9 Attachment · 118 Attach Files - New · 29 Author · 7 Description
 *   document_revisions 6 Document ID · 7 Revision Nbr · 8 DateTime · 9 Document Name · 10 Creator · 12 Document URL
 *                      16 Full Document URL · 18 Document Size
 *   time_cards        44 Task Duration - Hours · 123 Start Date · 126 End Date · 129 Related BIM User · 165 Bim Resource
 *                      169 Bim User Full Name · 104 Comments · 162 Flag As Mistake · 163 Approved By Team Lead · 164 Approved By HR
 */

export interface QbRec { rid: number; f?: Record<string, any>; dateCreated?: Date | string | null; dateModified?: Date | string | null; parents?: Record<string, number> }

const asDate = (v: any): Date | null => {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
};
const text = (v: any): string => (v == null ? "" : typeof v === "object" ? String(v.user ?? v.name ?? "") : String(v)).trim();
const num = (v: any): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A link that is safe to show: https only, absolute (relative QuickBase paths get the realm). */
export function safeUrl(u: any, realm = "smarthub.quickbase.com"): string | null {
    const raw = text(u);
    if (!raw) return null;
    const abs = raw.startsWith("/") ? `https://${realm}${raw}` : raw;
    try {
        const url = new URL(abs);
        return url.protocol === "https:" ? url.toString() : null;
    } catch {
        return null;
    }
}

export interface FileRow { id: string; name: string; url: string | null; uploadedAt: Date | null; size: number | null; revision: number | null; by: string; docId: number; docTitle: string }
export interface DocRow { id: number; title: string; description: string; createdAt: Date | null; author: string; files: FileRow[] }

/**
 * One row per QuickBase task document with its file versions (newest first). A document with no revision records
 * but an attachment shows that attachment, so older documents still have a link.
 */
export function shapeDocuments(docs: QbRec[], revisions: QbRec[], realm?: string): DocRow[] {
    const byDoc = new Map<number, QbRec[]>();
    for (const r of revisions) {
        const d = Number(r.parents?.task_documents ?? r.f?.["19"]);
        if (!d) continue;
        if (!byDoc.has(d)) byDoc.set(d, []);
        byDoc.get(d)!.push(r);
    }
    const rows = docs.map((d): DocRow => {
        const f = d.f || {};
        const title = text(f["6"]) || text(f["9"]?.name) || `Document ${d.rid}`;
        const revs = (byDoc.get(d.rid) || [])
            .map((r): FileRow => ({
                id: `r${r.rid}`,
                name: text(r.f?.["9"]) || title,
                url: safeUrl(r.f?.["16"], realm) || safeUrl(r.f?.["12"], realm),
                uploadedAt: asDate(r.f?.["8"]) || asDate(r.dateCreated),
                size: num(r.f?.["18"]),
                revision: num(r.f?.["7"]),
                by: text(r.f?.["10"]),
                docId: d.rid,
                docTitle: title,
            }))
            .sort((a, b) => (b.uploadedAt?.getTime() || 0) - (a.uploadedAt?.getTime() || 0) || (b.revision || 0) - (a.revision || 0));
        let files = revs;
        if (!files.length) {
            const att = f["9"];
            const url = safeUrl(att?.url, realm) || safeUrl(f["118"], realm);
            if (url) files = [{ id: `d${d.rid}`, name: text(att?.name) || title, url, uploadedAt: asDate(d.dateCreated), size: null, revision: null, by: text(f["29"]), docId: d.rid, docTitle: title }];
        }
        return { id: d.rid, title, description: text(f["7"]).slice(0, 500), createdAt: asDate(d.dateCreated), author: text(f["29"]), files };
    });
    // newest activity first
    const last = (r: DocRow) => Math.max(r.files[0]?.uploadedAt?.getTime() || 0, r.createdAt?.getTime() || 0);
    return rows.sort((a, b) => last(b) - last(a));
}

export interface TimeCardRow { id: number; person: string; hours: number; start: Date | null; end: Date | null; comments: string; approvedByLead: boolean; approvedByHr: boolean; flagged: boolean; addedAt: Date | null }

export function shapeTimeCards(cards: QbRec[]) {
    const rows = cards.map((c): TimeCardRow => {
        const f = c.f || {};
        return {
            id: c.rid,
            person: text(f["169"]) || text(f["165"]) || text(f["129"]) || "Unknown",
            hours: Math.round((num(f["44"]) ?? 0) * 100) / 100,
            start: asDate(f["123"]),
            end: asDate(f["126"]),
            comments: text(f["104"]).slice(0, 500),
            approvedByLead: f["163"] === true,
            approvedByHr: f["164"] === true,
            flagged: f["162"] === true,
            addedAt: asDate(c.dateCreated),
        };
    });
    rows.sort((a, b) => (b.start?.getTime() || b.addedAt?.getTime() || 0) - (a.start?.getTime() || a.addedAt?.getTime() || 0));
    const per = new Map<string, { person: string; hours: number; cards: number }>();
    for (const r of rows) {
        const p = per.get(r.person) || { person: r.person, hours: 0, cards: 0 };
        p.hours += r.hours;
        p.cards++;
        per.set(r.person, p);
    }
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
        rows,
        total: round(rows.reduce((s, r) => s + r.hours, 0)),
        approvedHours: round(rows.filter((r) => r.approvedByLead || r.approvedByHr).reduce((s, r) => s + r.hours, 0)),
        byPerson: [...per.values()].map((p) => ({ ...p, hours: round(p.hours) })).sort((a, b) => b.hours - a.hours),
    };
}
