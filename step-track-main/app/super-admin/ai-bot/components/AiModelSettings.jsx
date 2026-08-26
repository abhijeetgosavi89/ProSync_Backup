"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GetCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import { AlertTriangle, RefreshCw, Info, Gauge, Cpu, ImageIcon } from "lucide-react";

/**
 * Models, limits and image settings for the AI assistant.
 *
 * The model dropdowns are populated live from OpenRouter rather than a
 * hardcoded list: free model slugs are withdrawn and renamed constantly, and a
 * dropdown offering a model that no longer exists is worse than no dropdown.
 *
 * Each `role` is filtered by the capabilities that role actually needs — a
 * model without tool calling cannot be the primary, so it is never offered.
 */

const MODEL_ROLES = [
    {
        key: "primaryModel",
        role: "primary",
        label: "Primary model",
        help: "Answers questions and calls data tools. Must support tool calling and structured output.",
    },
    {
        key: "fallbackModel",
        role: "fallback",
        label: "Fallback model",
        help: "Used when the primary is unavailable. Pick a different provider so one outage doesn't take out both.",
    },
    {
        key: "paidFallbackModel",
        role: "paidFallback",
        label: "Paid fallback",
        help: "Last resort when both free models fail. Only used if the toggle below is on.",
    },
    {
        key: "narrativeModel",
        role: "narrative",
        label: "Narrative model",
        help: "Writes prose summaries only — never touches data tools, so capability requirements are lower.",
    },
    {
        key: "imageModel",
        role: "image",
        label: "Image model",
        help: "Illustrative images only. Charts are drawn from real data, never generated.",
    },
];

const NUMERIC_LIMITS = [
    { key: "requestTimeoutMs", label: "Request timeout (ms)", help: "Abort and report rather than hanging. 45000 is a reasonable ceiling.", min: 1000 },
    { key: "imageTimeoutMs", label: "Image timeout (ms)", help: "Image generation is slower than text.", min: 5000 },
    { key: "perUserPerHour", label: "Per user, per hour", help: "Guards against one person burning the shared budget.", min: 1 },
    { key: "perUserPerDay", label: "Per user, per day", min: 1 },
    { key: "orgPerDay", label: "Organisation, per day", help: "Keep headroom under your provider's own daily cap.", min: 1 },
    { key: "cooldownSeconds", label: "Cooldown between requests (s)", help: "Minimum gap between one user's requests.", min: 0 },
    { key: "duplicateWindowSeconds", label: "Duplicate window (s)", help: "An identical question inside this window returns the cached answer instead of spending budget.", min: 0 },
    { key: "warnAtPercent", label: "Warn at (% of daily budget)", help: "Shows a banner before anyone hits a wall.", min: 1, max: 100 },
    { key: "digestReserve", label: "Digest reserve", help: "Requests ring-fenced for scheduled digests. Overrides cannot consume this.", min: 0 },
];

export default function AiModelSettings({ settings, setSettings, token }) {
    const [catalogue, setCatalogue] = useState({});
    const [loadingModels, setLoadingModels] = useState(false);
    const [catalogueError, setCatalogueError] = useState(null);
    const [usage, setUsage] = useState(null);

    const models = settings?.models || {};
    const limits = settings?.limits || {};
    const images = settings?.images || {};

    const fetchCatalogue = useCallback(async () => {
        setLoadingModels(true);
        setCatalogueError(null);
        try {
            const results = await Promise.all(
                MODEL_ROLES.map((r) =>
                    GetCall(`ai-bot/models/available?role=${r.role}`, null, token)
                        .then((res) => [r.role, res?.data?.data || []])
                        .catch(() => [r.role, null])
                )
            );

            const next = {};
            let anyFailed = false;
            results.forEach(([role, list]) => {
                if (list === null) anyFailed = true;
                next[role] = list || [];
            });

            setCatalogue(next);
            if (anyFailed) {
                // Say so plainly rather than showing a silently short list — an
                // empty dropdown reads as "no models exist", which isn't the problem.
                setCatalogueError(
                    "Some model lists could not be loaded from OpenRouter. You can still type a slug manually below."
                );
            }
        } catch (error) {
            setCatalogueError(error?.message || "Could not reach OpenRouter.");
        } finally {
            setLoadingModels(false);
        }
    }, [token]);

    const fetchUsage = useCallback(async () => {
        try {
            const res = await GetCall("ai-bot/usage", null, token);
            // Controller wraps the summary as `{ success, data }`; axios adds
            // another `data` layer on top.
            setUsage(res?.data?.data?.org || null);
        } catch {
            // Usage is informational; its absence must not block configuration.
            setUsage(null);
        }
    }, [token]);

    useEffect(() => {
        if (token) {
            fetchCatalogue();
            fetchUsage();
        }
    }, [token, fetchCatalogue, fetchUsage]);

    const setModel = (key, value) =>
        setSettings((prev) => ({ ...prev, models: { ...(prev?.models || {}), [key]: value } }));

    const setLimit = (key, value) =>
        setSettings((prev) => ({ ...prev, limits: { ...(prev?.limits || {}), [key]: value } }));

    const setImage = (key, value) =>
        setSettings((prev) => ({ ...prev, images: { ...(prev?.images || {}), [key]: value } }));

    const percentUsed = usage?.percentUsed ?? 0;
    const overBudgetWarning = Boolean(usage?.warn);

    return (
        <div className="space-y-6">
            {/* ── Budget at a glance ─────────────────────────────────────── */}
            {usage && (
                <Card className={overBudgetWarning ? "border-amber-400" : ""}>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Gauge size={16} /> Today&apos;s usage
                        </CardTitle>
                        <CardDescription>
                            {usage.used ?? 0} of {usage.limit ?? "?"} requests used ({percentUsed}%) — resets 00:00 IST.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                                className={`h-full transition-all ${overBudgetWarning ? "bg-amber-500" : "bg-primary"}`}
                                style={{ width: `${Math.min(percentUsed, 100)}%` }}
                            />
                        </div>
                        {overBudgetWarning && (
                            <p className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
                                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                                Past the warning threshold. Scheduled digests keep their reserved
                                {" "}{usage.digestReserve ?? limits.digestReserve ?? 100} requests regardless.
                            </p>
                        )}
                        <Button variant="outline" size="sm" onClick={fetchUsage}>
                            <RefreshCw size={14} className="mr-2" /> Refresh
                        </Button>
                    </CardContent>
                </Card>
            )}

            {/* ── Models ─────────────────────────────────────────────────── */}
            <Card>
                <CardHeader>
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Cpu size={16} /> Models
                            </CardTitle>
                            <CardDescription>
                                Fetched live from OpenRouter and filtered to models that have the capabilities
                                each role needs. Saving is refused if a model lacks them.
                            </CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={fetchCatalogue} disabled={loadingModels}>
                            <RefreshCw size={14} className={`mr-2 ${loadingModels ? "animate-spin" : ""}`} />
                            Reload
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="space-y-5">
                    {catalogueError && (
                        <p className="flex items-start gap-2 rounded-md bg-amber-50 dark:bg-amber-950/30 p-3 text-sm text-amber-800 dark:text-amber-300">
                            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                            {catalogueError}
                        </p>
                    )}

                    {MODEL_ROLES.map((role) => {
                        const options = catalogue[role.role] || [];
                        const current = models[role.key] || "";
                        const known = options.some((m) => m.id === current);

                        return (
                            <div key={role.key} className="space-y-2">
                                <Label>{role.label}</Label>
                                {options.length > 0 ? (
                                    <Select value={current} onValueChange={(v) => setModel(role.key, v)}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select a model" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {/* Keep the saved value selectable even if it has been
                                                withdrawn upstream, so opening this page can't silently
                                                blank a working configuration. */}
                                            {!known && current && (
                                                <SelectItem value={current}>{current} (not in catalogue)</SelectItem>
                                            )}
                                            {options.map((m) => (
                                                <SelectItem key={m.id} value={m.id}>
                                                    {m.id}
                                                    {m.isFree
                                                        ? "  · free"
                                                        : `  · $${(m.promptPricePerMillion || 0).toFixed(2)}/$${(
                                                              m.completionPricePerMillion || 0
                                                          ).toFixed(2)} per 1M`}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                ) : (
                                    <Input
                                        value={current}
                                        onChange={(e) => setModel(role.key, e.target.value)}
                                        placeholder="e.g. nvidia/nemotron-3-super-120b-a12b:free"
                                    />
                                )}
                                <p className="text-xs text-muted-foreground">{role.help}</p>
                                {!known && current && options.length > 0 && (
                                    <p className="text-xs text-amber-600">
                                        This slug isn&apos;t in the current OpenRouter catalogue. It may have been
                                        withdrawn — the fallback chain will cover it, but consider switching.
                                    </p>
                                )}
                            </div>
                        );
                    })}

                    <Separator />

                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label>Allow paid fallback</Label>
                            <p className="text-xs text-muted-foreground">
                                Off by default. Turning this on means requests can cost money when both free
                                models fail.
                            </p>
                        </div>
                        <Switch
                            checked={Boolean(models.enablePaidFallback)}
                            onCheckedChange={(v) => setModel("enablePaidFallback", v)}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Max output tokens</Label>
                            <Input
                                type="number"
                                min={128}
                                value={models.maxOutputTokens ?? 2048}
                                onChange={(e) => setModel("maxOutputTokens", Number(e.target.value))}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Temperature</Label>
                            <Input
                                type="number"
                                step="0.1"
                                min={0}
                                max={2}
                                value={models.temperature ?? 0.3}
                                onChange={(e) => setModel("temperature", Number(e.target.value))}
                            />
                            <p className="text-xs text-muted-foreground">
                                Keep this low. This is a data assistant, not a writing tool.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ── Limits ─────────────────────────────────────────────────── */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Gauge size={16} /> Rate limits & timeouts
                    </CardTitle>
                    <CardDescription>
                        Enforced on the server. These controls are a convenience — changing them here
                        cannot be bypassed from the browser.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {NUMERIC_LIMITS.map((limit) => (
                            <div key={limit.key} className="space-y-2">
                                <Label>{limit.label}</Label>
                                <Input
                                    type="number"
                                    min={limit.min}
                                    max={limit.max}
                                    value={limits[limit.key] ?? ""}
                                    onChange={(e) => setLimit(limit.key, Number(e.target.value))}
                                />
                                {limit.help && <p className="text-xs text-muted-foreground">{limit.help}</p>}
                            </div>
                        ))}
                    </div>

                    <Separator />

                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label>Allow Super-admin override</Label>
                            <p className="text-xs text-muted-foreground">
                                Lets a Super bypass cooldown and caps for a single request via an explicit
                                confirmation. Every override is written to the audit log — it is never silent,
                                and it can never consume the digest reserve.
                            </p>
                        </div>
                        <Switch
                            checked={limits.allowSuperOverride !== false}
                            onCheckedChange={(v) => setLimit("allowSuperOverride", v)}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* ── Images ─────────────────────────────────────────────────── */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <ImageIcon size={16} /> Image generation
                    </CardTitle>
                    <CardDescription>Illustrations only — see the note below.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label>Enable image generation</Label>
                            <p className="text-xs text-muted-foreground">
                                Adds an image toggle to the chat composer.
                            </p>
                        </div>
                        <Switch
                            checked={Boolean(images.enabled)}
                            onCheckedChange={(v) => setImage("enabled", v)}
                        />
                    </div>

                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label>Watermark generated images</Label>
                            <p className="text-xs text-muted-foreground">
                                Labels every image &quot;AI-generated&quot;.
                            </p>
                        </div>
                        <Switch
                            checked={images.watermark !== false}
                            onCheckedChange={(v) => setImage("watermark", v)}
                        />
                    </div>

                    <p className="flex items-start gap-2 rounded-md bg-muted/60 p-3 text-sm">
                        <Info size={15} className="mt-0.5 shrink-0" />
                        <span>
                            Anything containing numbers is drawn as a chart from real query results, never by
                            the image model. A generated &quot;chart&quot; would carry plausible axes and
                            invented figures, and a wrong chart in a management deck is worse than no chart —
                            so this routing is not configurable.
                        </span>
                    </p>
                </CardContent>
            </Card>
        </div>
    );
}
