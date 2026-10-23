"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, LayoutGrid, List, SlidersHorizontal, Settings2, X, ChevronLeft, ChevronRight, SearchX, Library } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MaterialCard, { CardSkeleton } from "@/app/components/materials/MaterialCard";
import CategoryTree from "@/app/components/materials/CategoryTree";
import FilterPanel, { AppliedChips } from "@/app/components/materials/FilterPanel";
import MaterialQuickView from "@/app/components/materials/MaterialQuickView";
import { fromQuery, toQuery } from "@/app/components/materials/materialUtils";

export default function MaterialsPageWrapper() {
    return <Suspense fallback={null}><MaterialsCatalog /></Suspense>;
}

const SORTS = [
    { v: "relevance", label: "Best match" },
    { v: "name", label: "Name A–Z" },
    { v: "updated", label: "Recently updated" },
    { v: "used", label: "Most used in tasks" },
];

/** Material Library catalog — browse by category, search, filter; for everyone signed in. */
function MaterialsCatalog() {
    const user = useSelector((s) => s.user?.user);
    const isManager = ["Super", "Super Developer"].includes(user?.userRole);
    const router = useRouter();
    const pathname = usePathname();
    const sp = useSearchParams();
    const { currentColors } = useTheme();
    const p = currentColors?.primary || "217 91% 60%";
    const accent = `hsl(${p})`;

    const state = useMemo(() => fromQuery(sp), [sp]);
    const setState = useCallback((next) => {
        const qs = toQuery(next);
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, [router, pathname]);

    const [cats, setCats] = useState(null);
    const [res, setRes] = useState(null);
    const [loading, setLoading] = useState(true);
    const [mobileFilters, setMobileFilters] = useState(false);
    const [quick, setQuick] = useState(null);
    const [qInput, setQInput] = useState(state.q);
    const searchRef = useRef(null);

    // Keep the search box in sync when the URL changes (back/forward, chips).
    useEffect(() => { setQInput(state.q); }, [state.q]);
    useEffect(() => {
        if (qInput === state.q) return;
        const t = setTimeout(() => setState({ ...state, q: qInput.trim(), page: 1 }), 250);
        return () => clearTimeout(t);
    }, [qInput]); // eslint-disable-line react-hooks/exhaustive-deps

    // "/" focuses search (like most catalogs).
    useEffect(() => {
        const onKey = (e) => { if (e.key === "/" && !e.target?.closest?.("input,textarea,[contenteditable]")) { e.preventDefault(); searchRef.current?.focus(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("materials/categories", null, user.token, { suppressErrorToast: true }).then((r) => setCats(r.data)).catch(() => setCats({ tree: [], flat: [] }));
    }, [user?.token]);

    const query = useMemo(() => toQuery({ ...state, view: "grid" }), [state]);
    useEffect(() => {
        if (!user?.token) return;
        let live = true;
        setLoading(true);
        GetCall(`materials${query ? `?${query}` : ""}`, { limit: 24 }, user.token)
            .then((r) => { if (live) setRes(r.data); })
            .catch(() => { if (live) setRes({ items: [], total: 0, facets: null, suggestions: [] }); })
            .finally(() => { if (live) setLoading(false); });
        return () => { live = false; };
    }, [query, user?.token]);

    // Category lookups: names, and each category's effective "show on card" fields.
    const { catById, cardFieldsFor } = useMemo(() => {
        const flat = cats?.flat || [];
        const byId = new Map(flat.map((c) => [String(c._id), c]));
        const memo = new Map();
        const eff = (id) => {
            if (!id) return [];
            if (memo.has(id)) return memo.get(id);
            const c = byId.get(String(id));
            if (!c) return [];
            const map = new Map();
            for (const a of [...(c.path || []).map((x) => byId.get(String(x))).filter(Boolean), c]) for (const f of a.fields || []) map.set(f.key, f);
            const out = [...map.values()].filter((f) => f.showOnCard);
            memo.set(id, out);
            return out;
        };
        return { catById: byId, cardFieldsFor: eff };
    }, [cats]);

    const selectedCat = state.category ? catById.get(String(state.category)) : null;
    const total = res?.total ?? 0;
    const pages = Math.max(1, Math.ceil(total / (res?.limit || 24)));
    const anyFilter = !!(state.q || state.category || state.tags.length || state.manufacturer.length || state.status.length || state.hasPdf || state.hasImage || Object.values(state.fields).some((v) => v?.length));
    const allCount = cats ? (cats.tree || []).reduce((n, c) => n + (c.count || 0), 0) + (cats.uncategorized || 0) : undefined;

    const removeLastFilter = () => {
        const s = { ...state, page: 1 };
        const fk = Object.keys(s.fields).filter((k) => s.fields[k]?.length);
        if (fk.length) { s.fields = { ...s.fields, [fk[fk.length - 1]]: [] }; }
        else if (s.tags.length) s.tags = s.tags.slice(0, -1);
        else if (s.manufacturer.length) s.manufacturer = s.manufacturer.slice(0, -1);
        else if (s.hasPdf || s.hasImage) { s.hasPdf = false; s.hasImage = false; }
        else if (s.status.length) s.status = [];
        else if (s.category) { s.category = ""; s.fields = {}; }
        else s.q = "";
        setState(s);
    };

    const sidebar = (
        <div className="space-y-4">
            <div>
                <div className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Categories</div>
                {cats ? <CategoryTree tree={cats.tree} total={allCount} value={state.category} accent={accent} onChange={(id) => setState({ ...state, category: id, fields: {}, page: 1 })} />
                    : <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-7 animate-pulse rounded-lg bg-muted/50" />)}</div>}
            </div>
            {res?.facets && (
                <div>
                    <div className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Filter</div>
                    <FilterPanel facets={res.facets} state={state} onChange={setState} accent={accent} showStatus={isManager} />
                </div>
            )}
        </div>
    );

    return (
        <div className="mx-auto w-full max-w-[1500px] space-y-4 p-3 md:p-6">
            {/* Header */}
            <div className="relative overflow-hidden rounded-3xl p-5 text-white md:p-7" style={{ background: `linear-gradient(120deg, hsl(${p}) 0%, color-mix(in srgb, hsl(${p}) 70%, #0f172a) 100%)` }}>
                <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
                <div className="relative flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/80"><Library className="h-4 w-4" /> Knowledge base</div>
                        <h1 className="mt-1 text-2xl font-bold md:text-3xl" style={{ color: "#fff" }}>Material Library</h1>
                        <div className="mt-1 max-w-xl text-sm text-white/85">Specs, photos and data sheets for every material — the same codes you tag in task comments with <span className="rounded bg-white/15 px-1 font-mono">@material</span>.</div>
                    </div>
                    {isManager && (
                        <Link href="/super-admin/settings/materials" className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-medium text-white backdrop-blur transition hover:bg-white/25">
                            <Settings2 className="h-4 w-4" /> Manage library
                        </Link>
                    )}
                </div>
                <div className="relative mt-4">
                    <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input ref={searchRef} value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Search by name, code (e.g. AP300), tag or brand…  ( / )"
                        aria-label="Search materials" className="h-12 w-full rounded-2xl border-0 bg-white pl-12 pr-10 text-[15px] text-slate-900 shadow-lg outline-none ring-0 placeholder:text-slate-400 focus:ring-4 focus:ring-white/30" />
                    {qInput && <button onClick={() => setQInput("")} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Clear search"><X className="h-4 w-4" /></button>}
                </div>
            </div>

            <div className="flex gap-5">
                {/* Sidebar (desktop) */}
                <aside className="hidden w-64 shrink-0 lg:block">
                    <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-border bg-card p-3">{sidebar}</div>
                </aside>

                <main className="min-w-0 flex-1 space-y-3">
                    {/* Toolbar */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button onClick={() => setMobileFilters(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground lg:hidden">
                            <SlidersHorizontal className="h-4 w-4" /> Categories & filters
                        </button>
                        <div className="min-w-0 flex-1 text-sm text-muted-foreground">
                            {loading && !res ? "Loading…" : (
                                <>
                                    <span className="font-semibold text-foreground">{total.toLocaleString("en-IN")}</span> material{total === 1 ? "" : "s"}
                                    {selectedCat && <> in <span className="font-medium text-foreground">{selectedCat.name}</span></>}
                                </>
                            )}
                        </div>
                        <Select value={state.sort || (state.q ? "relevance" : "name")} onValueChange={(v) => setState({ ...state, sort: v, page: 1 })}>
                            <SelectTrigger className="h-9 w-[180px] text-sm" aria-label="Sort"><SelectValue /></SelectTrigger>
                            <SelectContent>{SORTS.filter((s) => s.v !== "relevance" || state.q).map((s) => <SelectItem key={s.v} value={s.v}>{s.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <div className="flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="View">
                            {[["grid", LayoutGrid, "Grid"], ["list", List, "List"]].map(([v, I, l]) => (
                                <button key={v} onClick={() => setState({ ...state, view: v })} title={l} aria-pressed={state.view === v}
                                    className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition ${state.view === v ? "text-white" : "text-muted-foreground hover:text-foreground"}`}
                                    style={state.view === v ? { background: accent } : undefined}><I className="h-4 w-4" /></button>
                            ))}
                        </div>
                    </div>

                    <AppliedChips state={state} onChange={setState} facets={res?.facets} categoryName={selectedCat?.name} accent={accent} />

                    {/* Results */}
                    {loading && !res ? (
                        <Grid view={state.view}>{[...Array(8)].map((_, i) => <CardSkeleton key={i} view={state.view} />)}</Grid>
                    ) : !res?.items?.length ? (
                        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
                            <SearchX className="mx-auto mb-3 h-10 w-10 text-muted-foreground/60" />
                            {anyFilter ? (
                                <>
                                    <div className="text-base font-semibold text-foreground">No materials match {state.q ? <>“{state.q}”</> : "these filters"}</div>
                                    {res?.suggestions?.length > 0 && (
                                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm">
                                            <span className="text-muted-foreground">Did you mean</span>
                                            {res.suggestions.map((s) => (
                                                <button key={s.code} onClick={() => setState({ ...state, q: s.code, page: 1 })} className="rounded-full border border-border px-2.5 py-0.5 font-mono text-xs text-foreground hover:border-primary/50">{s.code}<span className="ml-1 font-sans text-muted-foreground">{s.name}</span></button>
                                            ))}
                                        </div>
                                    )}
                                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                                        <button onClick={removeLastFilter} className="h-9 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted">Remove last filter</button>
                                        <button onClick={() => setState({ ...fromQuery(new URLSearchParams()), view: state.view })} className="h-9 rounded-lg px-3 text-sm font-semibold text-white" style={{ background: accent }}>Clear all filters</button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="text-base font-semibold text-foreground">The library is empty</div>
                                    <p className="mt-1 text-sm text-muted-foreground">{isManager ? "Add categories and materials — or import the @material tags already used in tasks." : "Materials will appear here once an admin adds them."}</p>
                                    {isManager && <Link href="/super-admin/settings/materials" className="mt-4 inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold text-white" style={{ background: accent }}>Set up the library</Link>}
                                </>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className={loading ? "pointer-events-none opacity-60 transition" : "transition"}>
                                <Grid view={state.view}>
                                    {res.items.map((it) => (
                                        <MaterialCard key={it._id} item={it} view={state.view} accent={accent} onQuickView={(x) => setQuick(x.code)}
                                            categoryName={catById.get(String(it.categoryId))?.name} cardFields={cardFieldsFor(it.categoryId ? String(it.categoryId) : "")} />
                                    ))}
                                </Grid>
                            </div>
                            {pages > 1 && (
                                <div className="flex items-center justify-center gap-2 pt-2">
                                    <button disabled={state.page <= 1} onClick={() => { setState({ ...state, page: state.page - 1 }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm text-foreground disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Previous</button>
                                    <span className="px-2 text-sm tabular-nums text-muted-foreground">Page {state.page} of {pages}</span>
                                    <button disabled={state.page >= pages} onClick={() => { setState({ ...state, page: state.page + 1 }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm text-foreground disabled:opacity-40">Next <ChevronRight className="h-4 w-4" /></button>
                                </div>
                            )}
                        </>
                    )}
                </main>
            </div>

            <Sheet open={mobileFilters} onOpenChange={setMobileFilters}>
                <SheetContent side="left" className="w-[88%] overflow-y-auto p-4 sm:max-w-sm">
                    <SheetTitle className="mb-3 text-base">Categories & filters</SheetTitle>
                    <SheetDescription className="sr-only">Narrow down the materials</SheetDescription>
                    {sidebar}
                    <button onClick={() => setMobileFilters(false)} className="mt-4 h-10 w-full rounded-lg text-sm font-semibold text-white" style={{ background: accent }}>Show {total} result{total === 1 ? "" : "s"}</button>
                </SheetContent>
            </Sheet>

            <MaterialQuickView code={quick} onClose={() => setQuick(null)} />
        </div>
    );
}

function Grid({ view, children }) {
    return view === "list"
        ? <div className="space-y-2">{children}</div>
        : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{children}</div>;
}
