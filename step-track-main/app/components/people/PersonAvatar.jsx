"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { personName, usePhotoOf } from "@/app/hooks/usePeoplePhotos";

/**
 * One avatar for every screen: the person's photo on their own colour (photos have a
 * transparent background), or their initials when there is no photo.
 *
 *   <PersonAvatar person={emp} size={24} ring />
 *   <PersonChip person={emp} />          // avatar + name on the person's colour
 */
const PALETTE = ["#2563EB", "#059669", "#D97706", "#DC2626", "#7C3AED", "#0891B2", "#DB2777", "#65A30D", "#EA580C", "#4F46E5"];

export function personColor(p) {
    const c = String(p?.color || "").trim();
    if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return c.startsWith("#") ? c : `#${c}`;
    let h = 0;
    for (const ch of String(p?._id || personName(p))) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
}

export function textOnColor(hex) {
    let h = String(hex || "").replace("#", "");
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    if (h.length !== 6) return "#111827";
    const [r, g, b] = [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#111827" : "#FFFFFF";
}

export function initialsOf(p) {
    const own = p?.initial || p?.initials;
    if (own) return String(own).trim().slice(0, 4).toUpperCase();
    return personName(p).split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]).join("").toUpperCase() || "?";
}

/** `photo={false}` forces initials (e.g. the Task Schedule's default "initials" mode). */
export default function PersonAvatar({ person, size = 24, ring = false, className, title, style, photo = true }) {
    const photoOf = usePhotoOf();
    const url = photo ? photoOf(person) : null;
    const [failed, setFailed] = useState(null);
    const bg = personColor(person);
    const showPhoto = url && failed !== url;
    return (
        <span
            className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden select-none font-bold leading-none", ring && "ring-2 ring-white dark:ring-gray-900", className)}
            style={{ width: size, height: size, background: bg, color: textOnColor(bg), fontSize: Math.max(7, Math.round(size * (initialsOf(person).length > 2 ? 0.31 : 0.38))), letterSpacing: initialsOf(person).length > 2 ? "-0.02em" : undefined, ...style }}
            title={title === undefined ? personName(person) || undefined : title || undefined}
            aria-label={personName(person) || undefined}
        >
            {showPhoto ? (
                <img
                    src={url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    onError={() => setFailed(url)}
                    className="absolute inset-0 w-full h-full object-cover"
                />
            ) : initialsOf(person)}
        </span>
    );
}

/** Avatar + full name on the person's colour (used on per-person rows). */
export function PersonChip({ person, size = 20, className, maxWidth = 160, photo = true }) {
    const bg = personColor(person);
    return (
        <span
            className={cn("inline-flex items-center gap-1.5 rounded-full pr-2 text-[11.5px] font-semibold min-w-0 align-middle", className)}
            style={{ background: bg, color: textOnColor(bg), height: size + 2, maxWidth, paddingLeft: 1 }}
            title={personName(person)}
        >
            <PersonAvatar person={person} size={size} title="" photo={photo} className="ring-1 ring-white/60" />
            <span className="truncate">{personName(person) || "Employee"}</span>
        </span>
    );
}
