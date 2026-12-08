/**
 * Quickbase connection test — READ-ONLY. Touches neither Quickbase data nor the ProSync database.
 *
 *   npx ts-node src/scripts/quickbase_test.ts            (5 most recently changed tasks)
 *   npx ts-node src/scripts/quickbase_test.ts --task 15610
 *
 * Needs QB_USERNAME and QB_PASSWORD in the backend .env (see .env.example → Quickbase).
 * Prints: sign-in result, every table with its record count, and a few tasks with their comments.
 */
import dotenv from "dotenv";
dotenv.config();

import { QuickbaseClient } from "../services/quickbase/client";
import { quickbaseConfigProblem, readQuickbaseConfig, TASK_FIELD_LABELS } from "../services/quickbase/config";
import { convertValue, isUiOnlyField, parseAppTables, parseLogField, parseRecords, parseTableSchema, QuickbaseApiError } from "../services/quickbase/parse";

const fmt = (v: any): string => {
    if (v instanceof Date) return v.toISOString().replace(".000Z", "Z");
    if (Array.isArray(v)) return v.map(fmt).join(", ");
    if (v && typeof v === "object") return v.user ?? v.name ?? JSON.stringify(v);
    return String(v);
};

async function main() {
    const cfg = readQuickbaseConfig();
    const problem = quickbaseConfigProblem(cfg);
    if (problem) throw new Error(problem);
    const qb = new QuickbaseClient(cfg);
    const t0 = Date.now();

    console.log(`\n1) Signing in to ${cfg.realm} as ${cfg.username} ...`);
    await qb.signIn();
    console.log(`   OK — signed in (${Date.now() - t0} ms)`);

    console.log(`\n2) Tables in app ${cfg.appId}:`);
    const tables = parseAppTables(await qb.call(cfg.appId, "API_GetSchema"));
    let total = 0;
    for (const t of tables) {
        const body = await qb.call(t.dbid, "API_DoQueryCount", { query: "{3.GT.0}" });
        const n = Number((body.match(/<numMatches>(\d+)/) || [])[1] || 0);
        total += n;
        console.log(`   ${t.key.padEnd(24)} ${String(n).padStart(8)} records   (${t.dbid})`);
    }
    console.log(`   ${"TOTAL".padEnd(24)} ${String(total).padStart(8)}`);

    const tasks = tables.find((t) => t.key === "tasks");
    if (!tasks) throw new Error("No 'tasks' table found in the app");
    const schema = parseTableSchema(await qb.call(tasks.dbid, "API_GetSchema"));
    const byLabel = new Map(schema.fields.map((f) => [f.label.toLowerCase(), f]));
    const stored = schema.fields.filter((f) => !isUiOnlyField(f));
    const logFields = stored.filter((f) => f.appendOnly);

    const taskArg = process.argv.indexOf("--task");
    const query = taskArg > 0 ? `{3.EX.${Number(process.argv[taskArg + 1])}}` : "{3.GT.0}";
    const page = parseRecords(
        await qb.call(tasks.dbid, "API_DoQuery", { query, clist: stored.map((f) => f.fid).join("."), slist: 2, options: "num-5.sortorder-D", fmt: "structured" })
    );

    console.log(`\n3) ${page.records.length} task(s), ${stored.length} data fields each; comment logs: ${logFields.map((f) => f.label).join(", ")}`);
    for (const rec of page.records) {
        console.log(`\n   ── Task #${rec.rid} ─────────────────────────────`);
        for (const [name, label] of Object.entries(TASK_FIELD_LABELS)) {
            const def = byLabel.get(label.toLowerCase());
            if (!def) continue;
            const v = convertValue(rec.raw[String(def.fid)] ?? "", def, page.users);
            if (v !== undefined) console.log(`   ${label.padEnd(32)} ${fmt(v)}`);
        }
        for (const lf of logFields) {
            const v = convertValue(rec.raw[String(lf.fid)] ?? "", lf, page.users);
            if (typeof v !== "string") continue;
            const entries = parseLogField(v, cfg.timezone, `tasks|${rec.rid}|${lf.fid}`);
            console.log(`   ${lf.label}: ${entries.length} entr${entries.length === 1 ? "y" : "ies"}`);
            for (const e of entries.slice(0, 2)) {
                const when = e.at ? e.at.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "(no date)";
                console.log(`     · ${when}  ${e.author || "?"}: ${e.text.replace(/\s+/g, " ").slice(0, 110)}${e.text.length > 110 ? "…" : ""}`);
            }
        }
    }
    console.log(`\nAll good — ${qb.requestCount} requests in ${((Date.now() - t0) / 1000).toFixed(1)} s. Nothing was changed in Quickbase.`);
}

main().catch((e) => {
    console.error(`\nFAILED: ${e instanceof QuickbaseApiError ? e.message : e?.message || e}`);
    if (e instanceof QuickbaseApiError && e.action === "API_Authenticate") {
        console.error("  → Check QB_USERNAME / QB_PASSWORD. If the account uses two-step sign-in or company SSO, password sign-in through the API is not possible.");
    }
    process.exit(1);
});
