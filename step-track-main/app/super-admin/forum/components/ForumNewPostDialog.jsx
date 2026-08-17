"use client";
import React, { useState, useRef, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    Upload, X, FileText, Image as ImageIcon, Video, Loader2, Sparkles
} from "lucide-react";

const CATEGORIES = ["General", "Feedback", "Suggestion", "Bug Report", "Question"];

export default function ForumNewPostDialog({ open, onClose, onCreate }) {
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [category, setCategory] = useState("General");
    const [tagsInput, setTagsInput] = useState("");
    const [files, setFiles] = useState([]);
    const [creating, setCreating] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const fileInputRef = useRef(null);

    const reset = () => {
        setTitle(""); setContent(""); setCategory("General");
        setTagsInput(""); setFiles([]); setCreating(false);
    };

    const handleClose = () => { reset(); onClose(); };

    const handleFiles = useCallback((newFiles) => {
        const valid = Array.from(newFiles).filter(f => f.size <= 10 * 1024 * 1024);
        setFiles(prev => [...prev, ...valid].slice(0, 5));
    }, []);

    const handleDrop = (e) => {
        e.preventDefault(); setDragOver(false);
        handleFiles(e.dataTransfer.files);
    };

    const handleSubmit = async () => {
        if (!title.trim() || !content.trim()) return;
        setCreating(true);

        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("content", content.trim());
        formData.append("category", category);
        if (tagsInput.trim()) formData.append("tags", tagsInput.trim());
        files.forEach(f => formData.append("attachments", f));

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
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-violet-500" />
                        Create New Post
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 mt-2">
                    {/* Title */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Title <span className="text-red-500">*</span></Label>
                        <Input
                            placeholder="What's on your mind?"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            maxLength={200}
                            className="font-medium"
                        />
                    </div>

                    {/* Category + Tags */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Category</Label>
                            <Select value={category} onValueChange={setCategory}>
                                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Tags <span className="text-muted-foreground">(comma separated)</span></Label>
                            <Input
                                placeholder="e.g. ui, performance"
                                value={tagsInput}
                                onChange={(e) => setTagsInput(e.target.value)}
                                className="h-9"
                            />
                        </div>
                    </div>

                    {/* Content */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Content <span className="text-red-500">*</span></Label>
                        <Textarea
                            placeholder="Describe your feedback, suggestion, or question in detail..."
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            className="min-h-[140px] resize-y"
                            maxLength={10000}
                        />
                        <p className="text-[10px] text-muted-foreground text-right">{content.length}/10000</p>
                    </div>

                    {/* File Upload */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Attachments <span className="text-muted-foreground">(max 5 files, 10MB each)</span></Label>
                        <div
                            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                            className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all ${
                                dragOver
                                    ? "border-violet-500 bg-violet-50 dark:bg-violet-950/20"
                                    : "border-muted-foreground/20 hover:border-violet-300 hover:bg-violet-50/30"
                            }`}
                        >
                            <Upload className={`w-8 h-8 mx-auto mb-2 ${dragOver ? "text-violet-500" : "text-muted-foreground/40"}`} />
                            <p className="text-xs text-muted-foreground">
                                <span className="font-medium text-violet-600">Click to browse</span> or drag & drop
                            </p>
                            <p className="text-[10px] text-muted-foreground mt-1">Images, Videos, PDF, Documents</p>
                        </div>
                        <input ref={fileInputRef} type="file" multiple
                            accept="image/*,video/*,.pdf,.txt,.doc,.docx,.xls,.xlsx,.csv"
                            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
                            className="hidden"
                        />

                        {/* File previews */}
                        {files.length > 0 && (
                            <div className="space-y-1.5 mt-2">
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
                                        <button onClick={(e) => { e.stopPropagation(); setFiles(prev => prev.filter((_, j) => j !== i)); }}
                                            className="text-muted-foreground hover:text-red-500 p-1">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Submit */}
                    <Button
                        onClick={handleSubmit}
                        disabled={creating || !title.trim() || !content.trim()}
                        className="w-full bg-violet-600 hover:bg-violet-700 font-bold h-11 rounded-xl gap-2"
                    >
                        {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        {creating ? "Posting..." : "Publish Post"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
