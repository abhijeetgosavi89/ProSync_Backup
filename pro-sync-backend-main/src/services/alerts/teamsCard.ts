/**
 * Microsoft Teams messages (pure — no I/O, unit-tested).
 *
 * The Teams channel is fed by a Power Automate "When a Teams webhook request is received" workflow.
 * That trigger expects a message with one Adaptive Card attachment.
 */

export type TeamsTone = "good" | "attention" | "warning" | "accent" | "default";

export interface TeamsItem {
    /** e.g. "🎂" */
    icon?: string;
    title: string;
    text?: string;
    tone?: TeamsTone;
}

export interface TeamsCardInput {
    title: string;
    subtitle?: string;
    icon?: string;
    tone?: TeamsTone;
    text?: string;
    facts?: { title: string; value: string }[];
    /** Grouped lists, e.g. "Probation" → items */
    sections?: { title: string; items: TeamsItem[] }[];
    /** Absolute URL for the "Open in ProSync" button */
    url?: string;
    urlLabel?: string;
    footer?: string;
}

const MAX_ITEMS_PER_SECTION = 25;
const clip = (s: unknown, n: number) => {
    const v = String(s ?? "").replace(/\s+/g, " ").trim();
    return v.length > n ? `${v.slice(0, n - 1)}…` : v;
};

/** Power Automate / Logic Apps webhook URLs (https only). Rejects anything else so a typo can't leak data elsewhere. */
export function isTeamsWebhookUrl(url: string | undefined | null): boolean {
    if (!url) return false;
    try {
        const u = new URL(url);
        if (u.protocol !== "https:") return false;
        return /(\.|^)(powerplatform\.com|logic\.azure\.com|office\.com|webhook\.office\.com)$/i.test(u.hostname);
    } catch {
        return false;
    }
}

/** Absolute link into ProSync, or undefined when the base URL isn't configured / is local. */
export function appUrl(base: string | undefined, path: string | undefined): string | undefined {
    if (!base || !path) return undefined;
    try {
        const b = new URL(base);
        if (/^(localhost|127\.0\.0\.1)$/i.test(b.hostname)) return undefined; // nobody in Teams can open it
        return new URL(path.startsWith("/") ? path : `/${path}`, b).toString();
    } catch {
        return undefined;
    }
}

/** The JSON body to POST to the workflow URL. */
export function buildTeamsMessage(input: TeamsCardInput) {
    const body: any[] = [
        {
            type: "TextBlock",
            text: clip(`${input.icon ? `${input.icon} ` : ""}${input.title}`, 200),
            weight: "Bolder",
            size: "Large",
            wrap: true,
            color: input.tone && input.tone !== "default" ? input.tone === "good" ? "Good" : input.tone === "attention" ? "Attention" : input.tone === "warning" ? "Warning" : "Accent" : "Default",
        },
    ];
    if (input.subtitle) body.push({ type: "TextBlock", text: clip(input.subtitle, 300), isSubtle: true, spacing: "None", wrap: true });
    if (input.text) body.push({ type: "TextBlock", text: clip(input.text, 2000), wrap: true, spacing: "Medium" });
    if (input.facts?.length) {
        body.push({
            type: "FactSet",
            spacing: "Medium",
            facts: input.facts.filter((f) => f && f.value !== undefined && f.value !== "").slice(0, 12).map((f) => ({ title: clip(f.title, 60), value: clip(f.value, 300) })),
        });
    }
    for (const s of input.sections || []) {
        if (!s.items?.length) continue;
        body.push({ type: "TextBlock", text: clip(`${s.title} (${s.items.length})`, 120), weight: "Bolder", spacing: "Large", separator: true, wrap: true });
        const shown = s.items.slice(0, MAX_ITEMS_PER_SECTION);
        for (const it of shown) {
            body.push({
                type: "TextBlock",
                spacing: "Small",
                wrap: true,
                text: clip(`${it.icon ? `${it.icon} ` : "• "}**${it.title}**${it.text ? ` — ${it.text}` : ""}`, 400),
                color: it.tone === "attention" ? "Attention" : it.tone === "warning" ? "Warning" : it.tone === "good" ? "Good" : "Default",
            });
        }
        if (s.items.length > shown.length) body.push({ type: "TextBlock", text: `…and ${s.items.length - shown.length} more`, isSubtle: true, spacing: "Small" });
    }
    if (input.footer) body.push({ type: "TextBlock", text: clip(input.footer, 300), isSubtle: true, size: "Small", spacing: "Medium", wrap: true });

    const card: any = {
        $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
        type: "AdaptiveCard",
        version: "1.4",
        msteams: { width: "Full" },
        body,
    };
    if (input.url) card.actions = [{ type: "Action.OpenUrl", title: input.urlLabel || "Open in ProSync", url: input.url }];

    return {
        type: "message",
        attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", contentUrl: null, content: card }],
    };
}
