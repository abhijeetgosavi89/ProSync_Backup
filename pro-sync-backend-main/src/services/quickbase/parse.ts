/**
 * Parsing for Quickbase XML API responses.
 *
 * Record data (API_DoQuery fmt=structured) is read with regular expressions rather
 * than an XML parser on purpose: Quickbase writes the line breaks of multi-line
 * text fields as raw `<BR/>` tags inside `<f>`, which an XML parser turns into
 * child elements and drops. Every other character in a value is entity-escaped,
 * so the `<record>` / `<f>` boundaries are unambiguous.
 */
import { XMLParser } from "fast-xml-parser";
import moment from "moment-timezone";
import crypto from "crypto";

export class QuickbaseApiError extends Error {
    constructor(public code: number, public text: string, public detail: string, public action: string) {
        super(`Quickbase ${action} failed (errcode ${code}): ${text}${detail ? ` — ${detail}` : ""}`);
    }
}

const xml = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    isArray: (name) => ["field", "chdbid", "luser", "query"].includes(name),
});

/** Throws QuickbaseApiError when the response carries a non-zero errcode. */
export function checkError(body: string, action: string): void {
    const code = Number((body.match(/<errcode>(-?\d+)<\/errcode>/) || [])[1]);
    if (Number.isNaN(code)) throw new QuickbaseApiError(-1, "Response was not Quickbase XML", body.slice(0, 200).replace(/\s+/g, " "), action);
    if (code !== 0) {
        const tag = (t: string) => decodeEntities((body.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || "");
        throw new QuickbaseApiError(code, tag("errtext"), tag("errdetail"), action);
    }
}

export function tagValue(body: string, tag: string): string | undefined {
    const m = body.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
    return m ? decodeEntities(m[1]) : undefined;
}

export function decodeEntities(s: string): string {
    return s
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&");
}

/** Raw `<f>` content → plain text: `<BR/>` becomes a line break, entities are decoded. */
export function rawToText(raw: string): string {
    return decodeEntities(raw.replace(/\r?\n?<br\s*\/?>\r?\n?/gi, "\n").replace(/\r\n/g, "\n"));
}

// ─── Schema ────────────────────────────────────────────────────────────────

export interface QbFieldDef {
    fid: number;
    label: string;
    type: string; // field_type: text, float, date, timestamp, userid, ...
    mode: string; // "" | virtual (formula) | lookup | summary
    appendOnly: boolean; // log fields such as History/Checks
    parentTable?: string; // set on reference fields, e.g. "tasks" for "Related Task"
}

export interface QbTableSchema {
    name: string;
    keyFid: number;
    fields: QbFieldDef[];
}

/** Child tables listed by API_GetSchema on the app id, keyed as "tasks", "time_cards", ... */
export function parseAppTables(body: string): { key: string; dbid: string }[] {
    const doc = xml.parse(body);
    const list: any[] = doc?.qdbapi?.table?.chdbids?.chdbid || [];
    return list
        .map((c) => ({ key: String(c["@_name"] || "").replace(/^_dbid_/i, "").toLowerCase(), dbid: String(c["#text"] || "") }))
        .filter((t) => t.key && t.dbid);
}

export function parseTableSchema(body: string): QbTableSchema {
    const doc = xml.parse(body);
    const table = doc?.qdbapi?.table || {};
    const fields: QbFieldDef[] = (table.fields?.field || []).map((f: any) => {
        const mastag = f.mastag ? String(f.mastag) : "";
        return {
            fid: Number(f["@_id"]),
            label: decodeEntities(String(f.label ?? "")),
            type: String(f["@_field_type"] || "text"),
            mode: String(f["@_mode"] || ""),
            appendOnly: String(f.append_only ?? "0") === "1",
            parentTable: mastag ? mastag.replace(/^_dbid_/i, "").toLowerCase() : undefined,
        };
    });
    return { name: decodeEntities(String(table.name ?? "")), keyFid: Number(table.original?.key_fid) || 3, fields };
}

/** Fields that are only buttons or links to other screens — they hold no data worth keeping. */
export function isUiOnlyField(f: QbFieldDef): boolean {
    if (f.type === "dblink" || f.type === "ICalendarButton" || f.type === "vCardButton") return true;
    return f.type === "url" && f.mode === "virtual";
}

// ─── Records ───────────────────────────────────────────────────────────────

export interface RawRecord {
    rid: number;
    raw: Record<string, string>; // fid → raw inner XML
}

export interface ParsedPage {
    users: Record<string, string>; // Quickbase user id → email / username
    records: RawRecord[];
}

export function parseRecords(body: string): ParsedPage {
    const users: Record<string, string> = {};
    for (const m of body.matchAll(/<luser id="([^"]+)">([\s\S]*?)<\/luser>/g)) users[m[1]] = decodeEntities(m[2]);

    const records: RawRecord[] = [];
    const recordsBlock = body.slice(body.indexOf("<records>"));
    for (const rm of recordsBlock.matchAll(/<record>([\s\S]*?)<\/record>/g)) {
        const raw: Record<string, string> = {};
        for (const fm of rm[1].matchAll(/<f id="(\d+)"\s*(?:\/>|>([\s\S]*?)<\/f>)/g)) raw[fm[1]] = fm[2] ?? "";
        const rid = Number(rawToText(raw["3"] ?? ""));
        if (Number.isFinite(rid) && rid > 0) records.push({ rid, raw });
    }
    return { users, records };
}

export type QbValue = string | number | boolean | Date | { id: string; user: string } | { id: string; user: string }[] | { name: string; url?: string };

const MS_PER_HOUR = 3_600_000;

/**
 * Convert one raw field value to a typed value. Returns undefined for empty values.
 *   date / timestamp → Date (date-only fields are midnight UTC of that calendar day)
 *   duration         → hours (Quickbase sends milliseconds)
 *   numbers          → number, checkbox → boolean
 *   user fields      → { id, user } with the user's email / username
 */
export function convertValue(raw: string, field: QbFieldDef | undefined, users: Record<string, string>): QbValue | undefined {
    if (raw === undefined || raw === "") return undefined;
    const type = field?.type || "text";

    if (type === "file") {
        const url = raw.match(/<url>([\s\S]*?)<\/url>/);
        const name = rawToText(raw.replace(/<url>[\s\S]*?<\/url>/, "")).trim();
        if (!name && !url) return undefined;
        return { name, url: url ? decodeEntities(url[1]) : undefined };
    }

    const text = rawToText(raw);
    if (text === "") return undefined;

    switch (type) {
        case "date":
        case "timestamp": {
            const ms = Number(text);
            return Number.isFinite(ms) ? new Date(ms) : text;
        }
        case "duration": {
            const ms = Number(text);
            return Number.isFinite(ms) ? Math.round((ms / MS_PER_HOUR) * 10000) / 10000 : text;
        }
        case "recordid":
        case "float":
        case "currency":
        case "percent":
        case "rating":
        case "timeofday": {
            const n = Number(text);
            return Number.isFinite(n) ? n : text;
        }
        case "checkbox":
            return text === "1" || text.toLowerCase() === "true";
        case "userid": {
            const id = text.trim();
            return { id, user: users[id] || id };
        }
        case "multiuserid":
            return text
                .split(";")
                .map((s) => s.trim())
                .filter(Boolean)
                .map((id) => ({ id, user: users[id] || id }));
        default:
            return text;
    }
}

// ─── Comment logs ──────────────────────────────────────────────────────────

export interface LogEntry {
    at: Date | null; // null when the stamp can't be read
    stamp: string; // as written, e.g. "NOV-21-26  6:44 AM"
    author: string;
    text: string;
    hash: string; // stable id: same entry → same hash on every sync
}

const LOG_HEADER = /^-- \[([A-Z]{3}-\d{2}-\d{2})\s+(\d{1,2}:\d{2}\s*[AP]M)\s+(.*?)\]\s*-*\s*$/gm;

/**
 * Split an append-only log field into entries. Quickbase writes each entry as
 *   -- [NOV-21-26  6:44 AM  TS Resource] --------------
 *   message text...
 * newest first. Stamps are in the Quickbase display time zone (QB_TIMEZONE).
 */
export function parseLogField(text: string, timezone: string, hashPrefix: string): LogEntry[] {
    const entries: LogEntry[] = [];
    const headers = [...text.matchAll(LOG_HEADER)];
    const push = (stamp: string, author: string, body: string, at: Date | null) => {
        const clean = body.replace(/^\s*\n/, "").replace(/\s+$/, "");
        if (!clean && !author) return;
        const hash = crypto.createHash("sha1").update(`${hashPrefix}|${stamp}|${author}|${clean}`).digest("hex");
        entries.push({ at, stamp, author, text: clean, hash });
    };

    if (!headers.length) {
        if (text.trim()) push("", "", text, null);
        return entries;
    }
    const preamble = text.slice(0, headers[0].index);
    if (preamble.trim()) push("", "", preamble, null);

    headers.forEach((h, i) => {
        const start = (h.index ?? 0) + h[0].length;
        const end = i + 1 < headers.length ? headers[i + 1].index ?? text.length : text.length;
        const stamp = `${h[1]} ${h[2].replace(/\s+/g, " ")}`;
        const m = moment.tz(stamp, "MMM-DD-YY h:mm A", true, timezone);
        push(`${h[1]}  ${h[2]}`, h[3].trim(), text.slice(start, end), m.isValid() ? m.toDate() : null);
    });
    return entries;
}
