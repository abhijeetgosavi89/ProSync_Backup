"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PostCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import { Send, ImageIcon, MessageSquare, AlertTriangle, Loader2, BarChart3 } from "lucide-react";

/**
 * Client timeouts, per mode.
 *
 * The 30s default is for ordinary CRUD. A model call can legitimately run a
 * multi-step tool loop, and image generation is slower still — with the default
 * the browser gave up while the server was still working, which reads as a
 * failure even though the answer was on its way. These sit just above the
 * server's own ceilings so the server's error message wins the race.
 */
const MODE_TIMEOUT_MS = {
    text: 90000,
    chart: 120000,
    image: 150000,
};

/**
 * The Ask card — free-text questions over the app's data.
 *
 * Three output modes behind one composer:
 *   • text (default) — the assistant queries allowlisted tools and answers,
 *     citing which tools produced each figure.
 *   • chart — same data path, then the server draws a chart from the rows the
 *     database returned. The model only picks which columns to plot.
 *   • image — generates an illustration. Deliberately NOT used for anything
 *     numeric; a generated "chart" would carry invented figures.
 */

const SUGGESTIONS = [
    "How many tasks are overdue right now, and who has the most?",
    "Which clients had the highest task volume last month?",
    "Summarise logged hours by employee for the last 7 days",
    "Who is on leave this week?",
];

/** Chart mode works best on questions that imply a breakdown. */
const CHART_SUGGESTIONS = [
    "Worklog hours per day for Kshitija Ingale this month",
    "Task count by status",
    "Logged hours by employee over the last 30 days",
    "Task volume by client this month",
];

const MODES = [
    { id: "text", label: "Text", icon: MessageSquare, hint: "Answers with cited figures." },
    { id: "chart", label: "Chart", icon: BarChart3, hint: "Answer plus a chart drawn from the returned rows." },
    { id: "image", label: "Image", icon: ImageIcon, hint: "Illustrations only — never data." },
];

export default function AskCard({ token }) {
    const [question, setQuestion] = useState("");
    const [mode, setMode] = useState("text");
    const [busy, setBusy] = useState(false);
    const [turns, setTurns] = useState([]);
    const [quotaBlock, setQuotaBlock] = useState(null);
    const scrollRef = useRef(null);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [turns, busy]);

    const ask = async (text, override = false) => {
        const query = (text ?? question).trim();
        if (!query || busy) return;

        setBusy(true);
        setQuotaBlock(null);
        setTurns((prev) => [...prev, { role: "user", content: query }]);
        setQuestion("");

        try {
            if (mode === "chart") {
                const res = await PostCall("api/ai/chart-query", { query, override }, token, {
                    timeout: MODE_TIMEOUT_MS.chart,
                });
                const data = res?.data;

                setTurns((prev) => [
                    ...prev,
                    {
                        role: "assistant",
                        content: data?.answer || data?.message || "No answer returned.",
                        // SVG is server-built from real rows; rendering it as an
                        // <img> data URI keeps it inert rather than injecting
                        // markup into the app's DOM.
                        chartSvg: data?.chart?.svg
                            ? `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(data.chart.svg)))}`
                            : null,
                        chartNote: data?.chart
                            ? `${data.chart.rowCount} rows · ${data.chart.source}`
                            : data?.message,
                        modelUsed: data?.modelUsed,
                        toolsUsed: data?.toolsUsed || [],
                    },
                ]);
            } else if (mode === "image") {
                const res = await PostCall("api/ai/image", { prompt: query, override }, token, {
                    timeout: MODE_TIMEOUT_MS.image,
                });
                const data = res?.data;

                // The provider returns either a hosted `url` or raw `base64`
                // (no data-URI prefix), depending on the model.
                const src = data?.url || (data?.base64 ? `data:image/png;base64,${data.base64}` : null);

                setTurns((prev) => [
                    ...prev,
                    {
                        role: "assistant",
                        image: src,
                        content: src
                            ? "Generated illustration."
                            : "The image model returned no image. Try a different prompt or model.",
                        modelUsed: data?.model,
                    },
                ]);
            } else {
                const res = await PostCall("api/ai/chat", { query, override }, token, {
                    timeout: MODE_TIMEOUT_MS.text,
                });
                const data = res?.data;

                if (data?.quotaBlocked) {
                    // A quota block arrives as a 200 with the explanation in
                    // `answer`, not as an error — it is an expected state.
                    setQuotaBlock({ message: data.answer, overridable: data.overridable, query });
                    setTurns((prev) => prev.slice(0, -1));
                    return;
                }

                setTurns((prev) => [
                    ...prev,
                    {
                        role: "assistant",
                        // The service returns `answer` (see AIResponse in aiService).
                        // Fallback notices are already appended to it there, so there
                        // is no separate field to read.
                        content: data?.answer || data?.message || "No answer returned.",
                        modelUsed: data?.modelUsed,
                        toolsUsed: data?.toolsUsed || [],
                        usageBudget: data?.usageBudget,
                    },
                ]);
            }
        } catch (error) {
            // 429 carries a structured quota verdict; anything else is a plain failure.
            const payload = error?.response?.data;
            if (error?.response?.status === 429) {
                setQuotaBlock({
                    message: payload?.message || "Rate limit reached.",
                    overridable: payload?.overridable,
                    query,
                });
                setTurns((prev) => prev.slice(0, -1));
            } else {
                // "timeout of 120000ms exceeded" tells the reader nothing about
                // what to do next. Say what happened and how to make it succeed.
                const timedOut = error?.code === "ECONNABORTED" || /timeout/i.test(error?.message || "");
                const message = timedOut
                    ? `That took longer than ${Math.round(MODE_TIMEOUT_MS[mode] / 1000)}s and was cancelled. ` +
                      "Narrow the question — name one person, one client or a shorter date range — " +
                      "or lower the step limit in AI Bot settings."
                    : payload?.message || error?.message || "The request failed.";

                setTurns((prev) => [...prev, { role: "assistant", error: message }]);
                toast.error(timedOut ? "AI request timed out" : message);
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex h-full flex-col">
            <div ref={scrollRef} className="min-h-[220px] flex-1 space-y-3 overflow-y-auto pr-1">
                {turns.length === 0 && !busy && (
                    <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">
                            Ask about tasks, employees, worklogs, projects, leave or clients. Every figure is
                            read from the database and cites the query that produced it.
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                            {(mode === "chart" ? CHART_SUGGESTIONS : SUGGESTIONS).map((s) => (
                                <button
                                    key={s}
                                    onClick={() => ask(s)}
                                    className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition hover:bg-muted"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {turns.map((turn, i) =>
                    turn.role === "user" ? (
                        <div key={i} className="flex justify-end">
                            <div className="max-w-[85%] rounded-lg rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
                                {turn.content}
                            </div>
                        </div>
                    ) : (
                        <div key={i} className="flex justify-start">
                            <div className="max-w-[90%] space-y-2 rounded-lg rounded-bl-sm bg-muted px-3 py-2 text-sm">
                                {turn.error ? (
                                    <p className="flex items-start gap-2 text-destructive">
                                        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                                        {turn.error}
                                    </p>
                                ) : (
                                    <>
                                        {turn.image && (
                                            <figure className="space-y-1">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={turn.image}
                                                    alt="AI-generated illustration"
                                                    className="max-w-full rounded-md"
                                                />
                                                {/* Always labelled. An AI image must never be mistaken
                                                    for a screenshot or a real chart. */}
                                                <figcaption className="text-[11px] text-muted-foreground">
                                                    AI-generated illustration — not a data visualisation.
                                                </figcaption>
                                            </figure>
                                        )}
                                        <p className="whitespace-pre-wrap">{turn.content}</p>
                                        {turn.chartSvg && (
                                            <figure className="space-y-1 pt-1">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={turn.chartSvg}
                                                    alt="Chart of the query result"
                                                    className="w-full rounded-md border bg-white"
                                                />
                                                <figcaption className="text-[11px] text-muted-foreground">
                                                    {turn.chartNote}
                                                </figcaption>
                                            </figure>
                                        )}
                                        {!turn.chartSvg && turn.chartNote && (
                                            <p className="text-[11px] text-amber-600">{turn.chartNote}</p>
                                        )}
                                        {(turn.toolsUsed?.length > 0 || turn.modelUsed) && (
                                            <div className="flex flex-wrap items-center gap-1 pt-1">
                                                {turn.toolsUsed?.map((t, idx) => (
                                                    <Badge key={`${t}-${idx}`} variant="secondary" className="text-[10px]">
                                                        {t}
                                                    </Badge>
                                                ))}
                                                {turn.modelUsed && (
                                                    <span className="text-[10px] text-muted-foreground">
                                                        via {turn.modelUsed}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    )
                )}

                {busy && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 size={14} className="animate-spin" />
                        {mode === "image" ? "Generating image…" : mode === "chart" ? "Gathering data and building the chart…" : "Querying the database…"}
                    </div>
                )}
            </div>

            {quotaBlock && (
                <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 dark:bg-amber-950/30">
                    <p className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-300">
                        <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                        {quotaBlock.message}
                    </p>
                    {quotaBlock.overridable && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="mt-2"
                            onClick={() => ask(quotaBlock.query, true)}
                        >
                            Run anyway (bypasses the limit, and is logged)
                        </Button>
                    )}
                </div>
            )}

            <div className="mt-3 space-y-2 border-t pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-md border p-0.5">
                        {MODES.map((m) => {
                            const Icon = m.icon;
                            const active = mode === m.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setMode(m.id)}
                                    className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs transition ${
                                        active
                                            ? "bg-primary text-primary-foreground"
                                            : "text-muted-foreground hover:bg-muted"
                                    }`}
                                >
                                    <Icon size={13} /> {m.label}
                                </button>
                            );
                        })}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                        {MODES.find((m) => m.id === mode)?.hint}
                    </span>
                </div>

                <div className="flex gap-2">
                    <Textarea
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                ask();
                            }
                        }}
                        placeholder={mode === "image" ? "Describe the illustration…" : mode === "chart" ? "Ask for a breakdown to chart…" : "Ask a question…"}
                        rows={2}
                        className="resize-none"
                    />
                    <Button onClick={() => ask()} disabled={busy || !question.trim()} size="icon" className="h-auto">
                        <Send size={16} />
                    </Button>
                </div>
            </div>
        </div>
    );
}
