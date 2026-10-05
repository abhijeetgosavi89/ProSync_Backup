"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import axios from "axios";
import { GetCall, PostCall, PutCall, PatchCall, DeleteCall, toastApiError } from "@/app/assets/apicall";

const DOMAIN_KEY = "prosync-inventory-domain";
const DOMAIN_EVENT = "inventory-domain-change";

/** Active inventory domain: ?domain= in the URL, else the last one chosen. */
export function readInventoryDomain() {
    if (typeof window === "undefined") return undefined;
    const fromUrl = new URLSearchParams(window.location.search).get("domain");
    if (fromUrl === "it" || fromUrl === "admin") return fromUrl;
    const saved = localStorage.getItem(DOMAIN_KEY);
    return saved === "it" || saved === "admin" ? saved : undefined;
}

export function setInventoryDomain(domain) {
    localStorage.setItem(DOMAIN_KEY, domain);
    window.dispatchEvent(new CustomEvent(DOMAIN_EVENT, { detail: domain }));
}

export function useInventoryDomain() {
    const [domain, setDomain] = useState(() => readInventoryDomain());
    useEffect(() => {
        const onChange = (e) => setDomain(e.detail);
        window.addEventListener(DOMAIN_EVENT, onChange);
        return () => window.removeEventListener(DOMAIN_EVENT, onChange);
    }, []);
    return domain;
}

/**
 * Thin wrapper over apicall.js for the inventory endpoints.
 * Every mutation toasts its own success / failure so views stay small.
 * The active domain (IT / Admin) is sent with every call; switching it
 * produces a new `api` object, so pages that depend on it reload.
 */
export function useInventoryApi() {
    const token = useSelector((s) => s.user?.user?.token);
    const domain = useInventoryDomain();
    const withDomain = useCallback((params) => (domain ? { domain, ...(params || {}) } : params), [domain]);

    const get = useCallback(
        async (path, params) => {
            const res = await GetCall(`inventory/${path}`, withDomain(params), token, { suppressErrorToast: true });
            return res?.data;
        },
        [token, withDomain]
    );

    const mutate = useCallback(
        async (method, path, body, { success, error } = {}) => {
            const fn = { post: PostCall, put: PutCall, patch: PatchCall, delete: DeleteCall }[method];
            try {
                const qs = domain ? `${path.includes("?") ? "&" : "?"}domain=${domain}` : "";
                const res = await fn(`inventory/${path}${qs}`, body || {}, token, { suppressErrorToast: true });
                if (success !== false) {
                    addToast({ title: success || res?.data?.message || "Saved", color: "success" });
                }
                return res?.data || { success: true };
            } catch (err) {
                toastApiError(err, error || "Something went wrong");
                return null;
            }
        },
        [token, domain]
    );

    /** Download an .xlsx from a GET endpoint. */
    const download = useCallback(
        async (path, params, fallbackName) => {
            try {
                const base = (process.env.NEXT_PUBLIC_API_BASE_URL || "/api").replace(/\/$/, "");
                const res = await axios.get(`${base}/inventory/${path}`, {
                    params: withDomain(params),
                    responseType: "blob",
                    timeout: 120000,
                    headers: { Authorization: `Bearer ${token}` },
                });
                const disposition = res.headers?.["content-disposition"] || "";
                const name = /filename="?([^"]+)"?/.exec(disposition)?.[1] || fallbackName;
                const url = URL.createObjectURL(res.data);
                const a = document.createElement("a");
                a.href = url;
                a.download = name;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 2000);
                return true;
            } catch (err) {
                addToast({ title: "Download failed", description: "Please try again.", color: "danger" });
                return false;
            }
        },
        [token, withDomain]
    );

    /** Multipart upload (attachments, Excel import). */
    const upload = useCallback(
        async (path, formData, { success, error, params } = {}) => {
            try {
                const all = withDomain(params);
                const qs = all ? `?${new URLSearchParams(all).toString()}` : "";
                const res = await PostCall(`inventory/${path}${qs}`, formData, token, { suppressErrorToast: true, timeout: 120000 });
                if (success) addToast({ title: success, color: "success" });
                return res?.data;
            } catch (err) {
                toastApiError(err, error || "Upload failed");
                return null;
            }
        },
        [token, withDomain]
    );

    return useMemo(() => ({ token, domain, get, mutate, download, upload }), [token, domain, get, mutate, download, upload]);
}

export default useInventoryApi;
