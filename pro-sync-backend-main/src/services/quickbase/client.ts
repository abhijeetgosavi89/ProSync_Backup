/**
 * Quickbase XML API client (read-only use).
 *
 *  - Signs in with API_Authenticate (username + password) and keeps the ticket in memory.
 *  - Signs in again once automatically when Quickbase rejects the ticket.
 *  - Retries network errors, HTTP 429 and 5xx with exponential backoff.
 *  - Spaces requests out (~6 per second) to stay well inside Quickbase's limits.
 *
 * Every call is a POST with an XML body, so the ticket and password never appear in a URL or access log.
 */
import { QuickbaseConfig } from "./config";
import { checkError, QuickbaseApiError, tagValue } from "./parse";

const MIN_GAP_MS = 160;
const MAX_ATTEMPTS = 5;
const TIMEOUT_MS = 120_000;
/** Error codes / texts meaning "your ticket is no good" → sign in again and retry once. */
const AUTH_ERROR_CODES = new Set([4, 9, 22, 83]);
const AUTH_ERROR_TEXT = /ticket|sign ?in|not authenticated|authenticat/i;
/** Codes meaning the credentials themselves are wrong — retrying won't help. */
const BAD_LOGIN_CODES = new Set([20, 21]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function escapeXml(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export class QuickbaseClient {
    private ticket: string | null = null;
    private signingIn: Promise<void> | null = null;
    private lastCallAt = 0;
    public requestCount = 0;

    constructor(private cfg: QuickbaseConfig) {}

    get realm() {
        return this.cfg.realm;
    }

    /** Sign in and keep the ticket. Safe to call concurrently. */
    async signIn(): Promise<void> {
        if (!this.signingIn) {
            this.signingIn = (async () => {
                const body = await this.post("main", "API_Authenticate", {
                    username: this.cfg.username,
                    password: this.cfg.password,
                    hours: this.cfg.ticketHours,
                });
                const ticket = tagValue(body, "ticket");
                if (!ticket) throw new QuickbaseApiError(-1, "Sign-in returned no ticket", "", "API_Authenticate");
                this.ticket = ticket;
            })().finally(() => {
                this.signingIn = null;
            });
        }
        return this.signingIn;
    }

    /** Call an XML API action. `params` become child elements of <qdbapi>. Returns the raw XML. */
    async call(dbid: string, action: string, params: Record<string, string | number | undefined> = {}): Promise<string> {
        if (!this.ticket) await this.signIn();
        try {
            return await this.post(dbid, action, { ...params, ticket: this.ticket! });
        } catch (e) {
            if (e instanceof QuickbaseApiError && (AUTH_ERROR_CODES.has(e.code) || AUTH_ERROR_TEXT.test(e.text))) {
                this.ticket = null;
                await this.signIn();
                return this.post(dbid, action, { ...params, ticket: this.ticket! });
            }
            throw e;
        }
    }

    private async post(dbid: string, action: string, params: Record<string, string | number | undefined>): Promise<string> {
        const all = { ...params, ...(this.cfg.appToken ? { apptoken: this.cfg.appToken } : {}) };
        const inner = Object.entries(all)
            .filter(([, v]) => v !== undefined && v !== "")
            .map(([k, v]) => `<${k}>${escapeXml(String(v))}</${k}>`)
            .join("");
        const payload = `<?xml version="1.0" encoding="UTF-8"?><qdbapi>${inner}</qdbapi>`;
        const url = `https://${this.cfg.realm}/db/${dbid}`;

        let lastError: unknown;
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            const wait = this.lastCallAt + MIN_GAP_MS - Date.now();
            if (wait > 0) await sleep(wait);
            this.lastCallAt = Date.now();
            this.requestCount++;

            let res: Response;
            try {
                res = await fetch(url, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/xml; charset=utf-8",
                        "QUICKBASE-ACTION": action,
                        "User-Agent": "ProSync-QuickbaseSync/1.0",
                    },
                    body: payload,
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                });
            } catch (e) {
                lastError = e; // network error / timeout
                await sleep(1000 * 2 ** (attempt - 1));
                continue;
            }

            if (res.status === 429 || res.status >= 500) {
                lastError = new Error(`HTTP ${res.status} from Quickbase`);
                const retryAfter = Number(res.headers.get("retry-after"));
                await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** (attempt - 1));
                continue;
            }

            const body = await res.text();
            try {
                checkError(body, action);
            } catch (e) {
                if (e instanceof QuickbaseApiError && action === "API_Authenticate" && BAD_LOGIN_CODES.has(e.code)) {
                    throw new QuickbaseApiError(e.code, "Quickbase rejected the username or password", e.detail, action);
                }
                throw e;
            }
            return body;
        }
        throw lastError instanceof Error ? lastError : new Error(`Quickbase ${action} failed after ${MAX_ATTEMPTS} attempts`);
    }
}
