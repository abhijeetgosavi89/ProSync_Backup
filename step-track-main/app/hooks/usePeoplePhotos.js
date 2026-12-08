"use client";

import { useCallback } from "react";
import { useEmployees } from "@/app/hooks/useEmployees";
import { resolveApiUrl } from "@/app/assets/apicall";

/**
 * Profile photos for anyone, looked up from the (cached) employee directory — task data keeps
 * only a copy of each person's name/colour, so photos are matched by id, then by name.
 *
 *   const photoOf = usePhotoOf();
 *   photoOf(task.employee[0])  // → absolute URL or null
 */
const mapsCache = new WeakMap();
const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

function buildMaps(list) {
    const byId = new Map();
    const byName = new Map();
    (Array.isArray(list) ? list : []).forEach((u) => {
        if (!u?.profileImage) return;
        const url = /^https?:\/\//.test(u.profileImage) ? u.profileImage : resolveApiUrl(u.profileImage);
        if (u._id) byId.set(String(u._id), url);
        const full = norm(u.name || `${u.firstName || ""} ${u.lastName || ""}`);
        if (full && !byName.has(full)) byName.set(full, url);
    });
    return { byId, byName };
}

function mapsFor(list) {
    if (!list || typeof list !== "object") return buildMaps([]);
    let m = mapsCache.get(list);
    if (!m) { m = buildMaps(list); mapsCache.set(list, m); }
    return m;
}

export const personName = (p) => (p?.name || `${p?.firstName || ""} ${p?.lastName || ""}`).trim();

export function usePhotoOf() {
    const { data } = useEmployees({ includeArchived: true });
    return useCallback((person) => {
        if (!person) return null;
        if (person.profileImage) return /^https?:\/\//.test(person.profileImage) ? person.profileImage : resolveApiUrl(person.profileImage);
        const { byId, byName } = mapsFor(data);
        const id = person._id || person.employeeId || person.id;
        return (id && byId.get(String(id))) || byName.get(norm(personName(person))) || null;
    }, [data]);
}

export default usePhotoOf;
