"use client";
import React, { useState, useRef, useCallback, useEffect } from "react";
import { useSelector } from "react-redux";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload, X, FileText, Image as ImageIcon, Video, Loader2, Sparkles, ChevronUp, Copy } from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { TYPES, TYPE_SHORT, TYPE_HINT, IMPACTS, StatusPill, statusOf, useForumTopics } from "../feedbackConstants";

/** Client names for the "Client & Projects" topic (loaded once, only when needed). */
let clientNames = null;
function useClientNames(token, enabled) {
    const [list, setList] = useState(clientNames || []);
    useEffect(() => {
        if (!enabled || !token || clientNames) return;
        PostCall("client/get-all-clients-v2", { limit: 1000, filter: "all" }, token, { suppressErrorToast: true })
            .then((r) => {
                const rows = r?.data?.clients || r?.data?.data || [];
                const seen = new Map();
                for (const c of rows) {
                    const name = c.clientName || c.name;
                    if (name && !seen.has(name)) seen.set(name, { _id: c._id, name });
                }
                clientNames = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
                setList(clientNames);
            })
            .catch(() => undefined);
    }, [token, enabled]);
    return list;
}

export default function ForumNewPostDialog({ open, onClose, onCreate, onOpenPost }) {
    const token = useSelector((s) => s.user?.user?.token);
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [category, setCategory] = useState("Suggestion");
    const [topic, setTopic] = useState("");
    const [subTopic, setSubTopic] = useState("");
    const [client, setClient] = useState(null);
    const { topics } = useForumTopics(token);
    const topicDef = topics.find((t) => t.name === topic);
    const clients = useClientNames(token, !!topicDef?.needsClient);
    const [impact, setImpact] = useState("");
    const [anonymous, setAnonymous] = useState(false);
    const [tagsInput, setTagsInput] = useState("");
    const [files, setFiles] = useState([]);
    const [creating, setCreating] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [similar, setSimilar] = useState([]);
    const fileInputRef = useRef(null);

    const reset = () => {
        setTitle(""); setContent(""); setCategory("Suggestion"); setTopic(""); setSubTopic(""); setClient(null); setImpact(""); setAnonymous(false);
        setTagsInput(""); setFiles([]); setCreating(false); setSimilar([]);
    };

    const handleClose = () => { reset(); onClose(); };

    // Similar posts while typing the title (avoids duplicates)
    useEffect(() => {
        if (!open || !token || title.trim().length < 6) { setSimilar([]); return; }
        const t = setTimeout(async () => {
            try {
                const r = await GetCall("forum/similar", { title: title.trim() }, token, { suppressErrorToast: true });
                setSimilar(r?.data?.success ? r.data.data || [] : []);
            } catch { setSimilar([]); }
        }, 450);
        return () => clearTimeout(t);
    }, [title, open, token]);

    const handleFiles = useCallback((newFiles) => {
        const valid = Array.from(newFiles).filter((f) => f.size <= 10 * 1024 * 1024);
        setFiles((prev) => [...prev, ...valid].slice(0, 5));
    }, []);

    const handleDrop = (e) => {
        e.preventDefault(); setDragOver(false);
        handleFiles(e.dataTransfer.files);
    };

    // Paste a screenshot straight into the description
    const handlePaste = (e) => {
        const imgs = Array.from(e.clipboardData?.items || [])
            .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
            .map((it, i) => {
                const f = it.getAsFile();
                return f ? new File([f], `screenshot-${Date.now()}-${i + 1}.png`, { type: f.type || "image/png" }) : null;
            })
            .filter(Boolean);
        if (imgs.length) { e.preventDefault(); handleFiles(imgs); }
    };

    const handleSubmit = async () => {
        if (!title.trim() || !content.trim()) return;
        setCreating(true);

        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("content", content.trim());
        formData.append("category", category);
        if (topic) formData.append("topic", topic);
        if (topic && subTopic) formData.append("subTopic", subTopic);
        // keep the old "area" for ProSync posts so older screens still show the module
        if (topic === "ProSync" && subTopic) formData.append("area", subTopic);
        if (topicDef?.needsClient && client) { formData.append("clientName", client.name); if (client._id) formData.append("clientId", client._id); }
        if (impact) formData.append("impact", impact);
        if (category === "Feedback" && anonymous) formData.append("isAnonymous", "true");
        if (tagsInput.trim()) formData.append("tags", tagsInput.trim());
        files.forEach((f) => formData.append("attachments", f));

        const ok = await onCreate(formData);
        if (ok) { reset(); }
        else { setCreating(false); }
    };

    const getFileIcon = (file) => {
        if (file.type?.startsWith("image/")) return <ImageIcon className="w-4 h-4 text-green-500" />;
        if (file.type?.startsWith("video/")) return <Video className="w-4 h-4 text-blue-500" />;
        return <FileText className="w-4 h-4 text-amber-500" />;
    };

    const formatSize = (bytes) => {
        if (bytes < 1024) return `${bytes}B`;
        if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)}KB`;
        return `${(bytes / 1048576).toFixed(1)}MB`;
    };

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
            <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-primary" />
                        Share an idea, problem, request or feedback
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 mt-1">
                    {/* Type */}
                    <div className="grid grid-cols-3 sm:grid-cols-7 gap-1.5">
                        {TYPES.map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setCategory(t)}
                                title={TYPE_HINT[t]}
                                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-all ${
                                    category === t ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                                }`}
                            >
                                {TYPE_SHORT[t] || t}
                            </button>
                        ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground -mt-2">{TYPE_HINT[category]}</p>

                    {/* Title + similar posts */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Title <span className="text-red-500">*</span></Label>
                        <Input
                            placeholder={category === "Bug Report" ? "e.g. Printer on floor 2 jams every morning" : category === "Tool Request" ? "e.g. Bluebeam licence for the QC team" : "e.g. Shared checklist for client handovers"}
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            maxLength={200}
                            className="font-medium"
                        />
                        {similar.length > 0 && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/60 dark:bg-amber-950/20 p-2 space-y-1">
                                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                                    <Copy className="w-3 h-3" /> Similar posts — vote on one instead of posting again?
                                </p>
                                {similar.map((p) => (
                                    <button
                                        key={p._id}
                                        type="button"
                                        onClick={() => { onOpenPost?.(p); handleClose(); }}
                                        className="w-full flex items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-white dark:hover:bg-gray-900"
                                    >
                                        <span className="flex items-center gap-0.5 text-primary font-bold w-9 shrink-0"><ChevronUp className="w-3 h-3" />{p.voteCount || 0}</span>
                                        <span className="truncate flex-1">{p.title}</span>
                                        <StatusPill status={statusOf(p)} />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Topic: what is it about? */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">What is it about?</Label>
                        <div className="flex flex-wrap gap-1.5">
                            {topics.map((t) => (
                                <button
                                    key={t.name}
                                    type="button"
                                    onClick={() => { setTopic(topic === t.name ? "" : t.name); setSubTopic(""); setClient(null); }}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all ${topic === t.name ? "border-primary bg-primary/10 text-primary font-semibold" : "hover:bg-muted"}`}
                                >
                                    <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                                    {t.name}
                                </button>
                            ))}
                        </div>
                    </div>
                    {(topicDef?.subTopics?.length > 0 || topicDef?.needsClient) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 -mt-1">
                            {topicDef?.subTopics?.length > 0 && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold">{topic === "ProSync" ? "Which part of ProSync?" : "More specifically"}</Label>
                                    <Select value={subTopic || "none"} onValueChange={(v) => setSubTopic(v === "none" ? "" : v)}>
                                        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">Not sure</SelectItem>
                                            {topicDef.subTopics.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            {topicDef?.needsClient && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold">Client</Label>
                                    <Select value={client?.name || "none"} onValueChange={(v) => setClient(v === "none" ? null : clients.find((c) => c.name === v) || { name: v })}>
                                        <SelectTrigger className="h-9"><SelectValue placeholder={clients.length ? "Choose client" : "Loading clients…"} /></SelectTrigger>
                                        <SelectContent className="max-h-72">
                                            <SelectItem value="none">Not client-specific</SelectItem>
                                            {clients.map((c) => <SelectItem key={c.name} value={c.name}>{c.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Impact + tags */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Impact</Label>
                            <Select value={impact || "none"} onValueChange={(v) => setImpact(v === "none" ? "" : v)}>
                                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">—</SelectItem>
                                    {IMPACTS.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Tags <span className="text-muted-foreground">(comma separated)</span></Label>
                            <Input placeholder="e.g. ui, speed" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} className="h-9" />
                        </div>
                    </div>

                    {/* Content */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Details <span className="text-red-500">*</span></Label>
                        <Textarea
                            placeholder={category === "Bug Report"
                                ? "What did you do, what happened, what did you expect? Paste a screenshot here (Ctrl+V)."
                                : "Describe it in a few lines. You can paste screenshots here (Ctrl+V)."}
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            onPaste={handlePaste}
                            className="min-h-[130px] resize-y"
                            maxLength={10000}
                        />
                        <p className="text-[10px] text-muted-foreground text-right">{content.length}/10000</p>
                    </div>

                    {category === "Feedback" && (
                        <label className="flex items-center justify-between gap-3 rounded-lg border p-2.5">
                            <span className="text-xs">
                                <span className="font-semibold">Post anonymously</span>
                                <span className="block text-muted-foreground">Nobody — admins included — sees your name. You can still edit or delete it.</span>
                            </span>
                            <Switch checked={anonymous} onCheckedChange={setAnonymous} />
                        </label>
                    )}

                    {/* Files */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Screenshots & files <span className="text-muted-foreground">(max 5, 10MB each)</span></Label>
                        <div
                            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                            className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
                                dragOver ? "border-primary bg-primary/5" : "border-muted-foreground/20 hover:border-primary/40 hover:bg-primary/5"
                            }`}
                        >
                            <Upload className={`w-7 h-7 mx-auto mb-1.5 ${dragOver ? "text-primary" : "text-muted-foreground/40"}`} />
                            <p className="text-xs text-muted-foreground">
                                <span className="font-medium text-primary">Click</span>, drag & drop, or paste into Details
                            </p>
                        </div>
                        <input ref={fileInputRef} type="file" multiple
                            accept="image/*,video/*,.pdf,.txt,.doc,.docx,.xls,.xlsx,.csv"
                            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
                            className="hidden"
                        />
                        {files.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                                {files.map((f, i) => (
                                    <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-muted/50 border">
                                        {f.type?.startsWith("image/") ? (
                                            <img src={URL.createObjectURL(f)} alt="" className="w-10 h-10 rounded object-cover" />
                                        ) : (
                                            <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">{getFileIcon(f)}</div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-medium truncate">{f.name}</p>
                                            <p className="text-[10px] text-muted-foreground">{formatSize(f.size)}</p>
                                        </div>
                                        <button onClick={(e) => { e.stopPropagation(); setFiles((prev) => prev.filter((_, j) => j !== i)); }}
                                            className="text-muted-foreground hover:text-red-500 p-1">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <Button
                        onClick={handleSubmit}
                        disabled={creating || !title.trim() || !content.trim()}
                        className="w-full font-bold h-11 rounded-xl gap-2"
                    >
                        {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        {creating ? "Posting..." : "Publish"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
