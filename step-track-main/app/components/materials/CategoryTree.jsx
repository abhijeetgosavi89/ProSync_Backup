"use client";

import React, { useEffect, useState } from "react";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { CategoryIcon } from "./materialUtils";

/** Ids of the category and its ancestors (so the chosen branch stays open). */
export function pathTo(tree, id) {
    const walk = (nodes, trail) => {
        for (const n of nodes || []) {
            const t = [...trail, String(n._id)];
            if (String(n._id) === String(id)) return t;
            const r = walk(n.children, t);
            if (r) return r;
        }
        return null;
    };
    return id ? walk(tree, []) || [] : [];
}

/** Category navigator with item counts. `value` = selected id ("" = all). */
export default function CategoryTree({ tree = [], total, value, onChange, accent }) {
    const [open, setOpen] = useState(() => new Set(pathTo(tree, value)));
    useEffect(() => { setOpen((o) => new Set([...o, ...pathTo(tree, value)])); }, [tree, value]);
    const toggle = (id) => setOpen((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });

    const Row = ({ node, depth }) => {
        const id = String(node._id);
        const kids = node.children || [];
        const isOpen = open.has(id);
        const active = String(value) === id;
        return (
            <li>
                <div className={`group flex items-center rounded-lg pr-1 transition ${active ? "font-semibold" : "hover:bg-muted/70"}`}
                    style={active ? { background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent } : undefined}>
                    <button type="button" onClick={() => kids.length && toggle(id)} aria-label={isOpen ? "Collapse" : "Expand"}
                        className={`flex h-7 w-6 shrink-0 items-center justify-center ${kids.length ? "text-muted-foreground" : "invisible"}`} style={{ marginLeft: depth * 12 }}>
                        <ChevronRight className={`h-3.5 w-3.5 transition ${isOpen ? "rotate-90" : ""}`} />
                    </button>
                    <button type="button" onClick={() => { onChange(active ? "" : id); if (kids.length && !isOpen) toggle(id); }} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-sm">
                        <CategoryIcon name={node.icon} className="h-4 w-4 shrink-0" style={{ color: node.color }} />
                        <span className={`truncate ${active ? "" : "text-foreground"}`}>{node.name}</span>
                    </button>
                    <span className="ml-1 shrink-0 rounded-full px-1.5 text-[10px] tabular-nums text-muted-foreground">{node.count || 0}</span>
                </div>
                {kids.length > 0 && isOpen && <ul>{kids.map((k) => <Row key={k._id} node={k} depth={depth + 1} />)}</ul>}
            </li>
        );
    };

    return (
        <nav aria-label="Categories">
            <button type="button" onClick={() => onChange("")}
                className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition ${!value ? "font-semibold" : "text-foreground hover:bg-muted/70"}`}
                style={!value ? { background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent } : undefined}>
                <LayoutGrid className="h-4 w-4" /> <span className="flex-1 text-left">All materials</span>
                {total !== undefined && <span className="text-[10px] tabular-nums text-muted-foreground">{total}</span>}
            </button>
            <ul>{tree.map((n) => <Row key={n._id} node={n} depth={0} />)}</ul>
        </nav>
    );
}
