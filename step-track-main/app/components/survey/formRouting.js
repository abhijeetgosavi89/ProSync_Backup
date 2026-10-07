"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PostCall } from "@/app/assets/apicall";

/**
 * Asks the server which form each rater → person pair gets (POST survey/routing/resolve).
 * Batched + cached: call request(pairs) as often as you like; results land in `cache`
 * keyed "raterId|subjectId" → { templateId, formName, source: "auto" | "closest", … }.
 */
export function useFormResolver(token, enabled = true) {
    const [cache, setCache] = useState({});
    const cacheRef = useRef({});
    const pending = useRef(new Set());
    const timer = useRef(null);

    const flush = useCallback(async () => {
        const keys = [...pending.current];
        pending.current = new Set();
        if (!keys.length || !token) return;
        // Chunk to keep requests small.
        for (let i = 0; i < keys.length; i += 1000) {
            const chunk = keys.slice(i, i + 1000);
            try {
                const r = await PostCall("survey/routing/resolve", { pairs: chunk.map((k) => { const [raterId, subjectId] = k.split("|"); return { raterId, subjectId }; }) }, token, { suppressErrorToast: true, silent: true });
                const res = r?.data?.results || {};
                cacheRef.current = { ...cacheRef.current, ...res };
                setCache(cacheRef.current);
            } catch { /* leave unresolved; UI shows "…" */ }
        }
    }, [token]);

    const request = useCallback((pairs) => {
        if (!enabled) return;
        let added = false;
        for (const p of pairs || []) {
            const k = `${p.raterId}|${p.subjectId}`;
            if (p.raterId === p.subjectId || k in cacheRef.current || pending.current.has(k)) continue;
            pending.current.add(k);
            added = true;
        }
        if (added) { clearTimeout(timer.current); timer.current = setTimeout(flush, 200); }
    }, [enabled, flush]);

    useEffect(() => () => clearTimeout(timer.current), []);
    return { cache, request };
}

/** What form a pair will use: manual pick, else the server's automatic pick. */
export function formForPair(p, cache, templates) {
    if (p?.manual && p.templateId) {
        const t = (templates || []).find((x) => String(x._id) === String(p.templateId));
        return { templateId: String(p.templateId), name: t?.name || "Selected form", source: "manual" };
    }
    const r = cache?.[`${p.raterId}|${p.subjectId}`];
    if (!r) return null;
    return { templateId: r.templateId, name: r.formName || "No form available", source: r.templateId ? r.source : "none" };
}

export const SOURCE_STYLE = {
    auto: { label: "Auto", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", hint: "Matched by designation" },
    closest: { label: "Closest", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", hint: "No exact rule — nearest form picked. Check it." },
    manual: { label: "Picked", cls: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300", hint: "Chosen by you" },
    none: { label: "No form", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300", hint: "Add a rule in Form routing or pick a form" },
};
