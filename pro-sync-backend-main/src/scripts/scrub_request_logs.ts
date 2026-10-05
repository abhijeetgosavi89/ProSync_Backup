/**
 * Scrub personal data from request logs written before body redaction existed.
 *
 *   npx ts-node src/scripts/scrub_request_logs.ts            # dry run: counts what would change
 *   npx ts-node src/scripts/scrub_request_logs.ts --apply    # rewrites logs/requests-*.log(.gz) in place
 *
 * Uses the same rules as middleware/requestLogger.ts (safeBody): bodies of
 * /hr/, /login, OTP and password routes are replaced entirely; elsewhere
 * sensitive keys (password, aadhaar, pan, phone, …) are redacted.
 * A .bak copy of each changed file is NOT kept — that would defeat the purpose.
 */
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { safeBody } from "../middleware/requestLogger";

const APPLY = process.argv.includes("--apply");
const LOG_DIR = path.join(__dirname, "../../logs");

function scrubText(text: string): { text: string; changed: number } {
    const lines = text.split("\n");
    let url = "";
    let changed = 0;
    for (let i = 0; i < lines.length; i++) {
        const urlMatch = /^\s*"url":\s*"([^"]*)"/.exec(lines[i]);
        if (urlMatch) url = urlMatch[1];
        const bodyMatch = /^(\s*"body":\s*)(".*")(,?)\s*$/.exec(lines[i]);
        if (!bodyMatch) continue;
        let raw: string;
        try {
            raw = JSON.parse(bodyMatch[2]); // the body is a JSON string containing JSON
        } catch {
            continue;
        }
        let parsed: any;
        try {
            parsed = JSON.parse(raw);
        } catch {
            parsed = null; // truncated at 1000 chars — can't parse, so fall back to route rule / blanket redaction
        }
        let next: string | undefined;
        if (parsed) next = safeBody(url, parsed);
        else next = /\/hr\/|\/login|password|otp/i.test(url) || /aadhaar|"pan"|bankAccount|password|phone/i.test(raw) ? "[omitted: sensitive, unparseable]" : raw;
        if (next !== raw) {
            lines[i] = `${bodyMatch[1]}${JSON.stringify(next ?? "")}${bodyMatch[3]}`;
            changed++;
        }
    }
    return { text: lines.join("\n"), changed };
}

(async () => {
    const files = fs.readdirSync(LOG_DIR).filter((f) => /^requests-.*\.log(\.gz)?$/.test(f));
    let total = 0;
    for (const f of files) {
        const full = path.join(LOG_DIR, f);
        const gz = f.endsWith(".gz");
        const text = gz ? zlib.gunzipSync(fs.readFileSync(full)).toString("utf8") : fs.readFileSync(full, "utf8");
        const { text: out, changed } = scrubText(text);
        if (!changed) continue;
        total += changed;
        console.log(`${APPLY ? "scrubbed" : "would scrub"} ${changed} body line(s) in ${f}`);
        if (APPLY) {
            const tmp = `${full}.tmp`;
            fs.writeFileSync(tmp, gz ? zlib.gzipSync(Buffer.from(out, "utf8")) : out);
            fs.renameSync(tmp, full);
        }
    }
    console.log(total ? `${total} line(s) ${APPLY ? "scrubbed" : "found"}${APPLY ? "" : " — re-run with --apply"}.` : "Nothing to scrub.");
})().catch((err) => {
    console.error("❌ Scrub failed:", err);
    process.exit(1);
});
