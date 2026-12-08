"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { GetCall, PutCall } from "@/app/assets/apicall";

/**
 * Per-user UI preferences saved on the user's account (GET/PUT /me/ui-prefs/:key),
 * with a localStorage cache so the screen opens instantly in the saved layout.
 *
 *   const [prefs, setPrefs, { reset, loaded }] = useUiPrefs("taskGantt", defaults);
 *
 * `prefs` is always `{ ...defaults, ...saved }`. setPrefs accepts an object patch or an updater
 * function; changes are saved to the server 800 ms after the last change.
 */
export default function useUiPrefs(key, defaults) {
    const user = useSelector((state) => state.user?.user);
    const userId = user?._id;
    const token = user?.token;
    const storageKey = userId ? `prosync_ui_${userId}_${key}` : null;
    const defaultsRef = useRef(defaults);
    defaultsRef.current = defaults;

    const readLocal = () => {
        if (!storageKey || typeof window === "undefined") return null;
        try {
            const raw = localStorage.getItem(storageKey);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    };

    // Start from the defaults (same as the server render, so no hydration mismatch),
    // then apply the local cache right after mount and the account copy when it arrives.
    const [saved, setSaved] = useState(null);
    const [loaded, setLoaded] = useState(false);
    const timer = useRef(null);
    const pending = useRef(undefined);
    const dirty = useRef(false);

    // Load: local cache first (instant), then the account copy.
    useEffect(() => {
        if (!storageKey) return;
        const local = readLocal();
        if (local) setSaved(local);
        if (!token) return;
        let cancelled = false;
        GetCall(`me/ui-prefs/${key}`, "", token, { suppressErrorToast: true })
            .then((res) => {
                if (cancelled || dirty.current) return;
                const value = res?.data?.value;
                if (value && typeof value === "object") {
                    setSaved(value);
                    try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* quota */ }
                }
            })
            .catch(() => undefined)
            .finally(() => { if (!cancelled) setLoaded(true); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storageKey, token, key]);

    const flush = useCallback(() => {
        if (!token || pending.current === undefined) return;
        const value = pending.current;
        pending.current = undefined;
        PutCall(`me/ui-prefs/${key}`, { value }, token, { suppressErrorToast: true }).catch(() => undefined);
    }, [key, token]);

    const persist = useCallback((value) => {
        dirty.current = true;
        if (storageKey) {
            try {
                if (value === null) localStorage.removeItem(storageKey);
                else localStorage.setItem(storageKey, JSON.stringify(value));
            } catch { /* quota */ }
        }
        pending.current = value;
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 800);
    }, [storageKey, flush]);

    // Save any pending change when leaving the page.
    useEffect(() => () => { clearTimeout(timer.current); if (pending.current !== undefined) flush(); }, [flush]);

    const setPrefs = useCallback((patch) => {
        setSaved((prev) => {
            const base = { ...(defaultsRef.current || {}), ...(prev || {}) };
            const next = typeof patch === "function" ? patch(base) : { ...base, ...patch };
            persist(next);
            return next;
        });
    }, [persist]);

    const reset = useCallback((keep = {}) => {
        const next = Object.keys(keep).length ? keep : null;
        setSaved(next);
        persist(next);
    }, [persist]);

    const prefs = useMemo(() => ({ ...(defaultsRef.current || {}), ...(saved || {}) }), [saved]);
    const setAll = useCallback((v) => { setSaved(v); persist(v); }, [persist]);
    return [prefs, setPrefs, { reset, loaded, setAll }];
}
