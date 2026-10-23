"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { ScrollShadow } from "@heroui/scroll-shadow";
import { toast } from "sonner";
import { MessageCircle, Send, Clock, AtSign, ChevronDown, ChevronUp, Tag, Trash2, Check, X, Sparkles } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { GetCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import { fileSrc } from "@/app/components/materials/materialUtils";
import MaterialQuickView from "@/app/components/materials/MaterialQuickView";

/**
 * TaskComments - Enhanced comment section for tasks
 * Features:
 * - Add comments (all authenticated users)
 * - @mention any employee with autocomplete
 * - @material autocomplete from the Material Library (thumbnail, name, category); free tags still allowed but flagged
 * - @material chips: library items open a quick view, free tags show as "not in library"
 * - View last 5 comments with scrollbar for more
 * - Comment Deletion: Super Developer and Nitin Chalke (nitin.chalke@stepron.com) only
 * - Shows user avatar, name, role badge, timestamp
 */
const TaskComments = ({ taskId, onCommentAdded }) => {
    const user = useSelector((state) => state.user.user);
    const [comments, setComments] = useState([]);
    const [newComment, setNewComment] = useState("");
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [showAllComments, setShowAllComments] = useState(false);

    // Dynamic Materials state
    const [materialsList, setMaterialsList] = useState([
        "AP300", "Phenolic", "ACM", "Single Skin", "Perforated", "Terracotta", "Plate", "Zinc", "Insulated", "T&G"
    ]);

    // Autocomplete popup state: mode can be 'mention' or 'material'
    const [popupMode, setPopupMode] = useState(null); // 'mention' | 'material' | null
    const [filterQuery, setFilterQuery] = useState("");
    const [matchStartPos, setMatchStartPos] = useState(null);
    const [matchEndPos, setMatchEndPos] = useState(null);
    const [selectedIndex, setSelectedIndex] = useState(0);

    // Material Library: autocomplete rows ({code,name,category,thumb,inLibrary}), which posted tags are library items, quick view
    const [libSuggest, setLibSuggest] = useState(null);
    const [libResolved, setLibResolved] = useState({});
    const [quickCode, setQuickCode] = useState(null);

    const [employees, setEmployees] = useState([]);
    const [selectedMentions, setSelectedMentions] = useState([]); // [{_id, name}]

    // Comment deletion state
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingCommentId, setDeletingCommentId] = useState(null);

    const textareaRef = useRef(null);
    const popupRef = useRef(null);

    // Permission check for comment deletion
    const userRole = (user?.userRole || user?.role || "").toLowerCase().replace(/[-_]/g, ' ');
    const userEmail = (user?.email || "").toLowerCase().trim();
    const isSuperDev = userRole === "super developer";
    const isNitinChalke = userEmail === "nitin.chalke@stepron.com";
    const canDeleteComments = isSuperDev || isNitinChalke;

    // Fetch employees for @mention
    useEffect(() => {
        const fetchEmployees = async () => {
            if (!user?.token) return;
            try {
                const res = await GetCall("employee/mentions", {}, user.token);
                if (res?.data?.employees) {
                    setEmployees(res.data.employees);
                }
            } catch (error) {
                console.error("Error fetching employees:", error);
            }
        };
        fetchEmployees();
    }, [user?.token]);

    // Fetch distinct existing materials across tasks
    const fetchMaterials = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("task/materials/distinct", {}, user.token);
            if (res?.data?.materials && Array.isArray(res.data.materials) && res.data.materials.length > 0) {
                setMaterialsList(res.data.materials);
            }
        } catch (error) {
            console.error("Error fetching distinct materials:", error);
        }
    }, [user?.token]);

    useEffect(() => {
        fetchMaterials();
    }, [fetchMaterials]);

    useEffect(() => {
        if (popupMode !== "material" || !user?.token) return;
        let live = true;
        const t = setTimeout(() => {
            GetCall("materials/suggest", { q: filterQuery }, user.token, { silent: true, suppressErrorToast: true })
                .then((res) => { if (live && Array.isArray(res?.data?.items)) setLibSuggest(res.data.items); })
                .catch(() => { if (live) setLibSuggest(null); });
        }, 120);
        return () => { live = false; clearTimeout(t); };
    }, [popupMode, filterQuery, user?.token]);

    // Filter employees based on query
    const filteredEmployees = filterQuery
        ? employees.filter(emp =>
            emp.name?.toLowerCase().includes(filterQuery.toLowerCase()) ||
            emp.firstName?.toLowerCase().includes(filterQuery.toLowerCase()) ||
            emp.lastName?.toLowerCase().includes(filterQuery.toLowerCase())
        ).slice(0, 8)
        : employees.slice(0, 8);

    // Filter materials based on query (library suggestions first; the old distinct-tags list if the library isn't reachable)
    const filteredMaterials = libSuggest
        ? libSuggest.map(m => m.code)
        : filterQuery
            ? materialsList.filter(m => m.toLowerCase().includes(filterQuery.toLowerCase()))
            : materialsList;
    const matMeta = new Map((libSuggest || []).map(m => [m.code.toLowerCase(), m]));

    const isCustomMaterial = filterQuery && filterQuery.trim() && /^[A-Za-z0-9_\-.]+$/.test(filterQuery.trim()) && !filteredMaterials.some(
        m => m.toLowerCase() === filterQuery.trim().toLowerCase()
    );

    // Handle text input and detect triggers
    const handleTextChange = (e) => {
        const value = e.target.value;
        setNewComment(value);

        const cursorPos = e.target.selectionStart;
        const textBeforeCursor = value.substring(0, cursorPos);

        // 1. Check for @material trigger (e.g. "@material" or "@material AP300" or "@material ")
        const matMatch = textBeforeCursor.match(/@material\s*([\w\-\.]*)$/i);
        if (matMatch) {
            setPopupMode("material");
            setFilterQuery(matMatch[1] || "");
            setMatchStartPos(cursorPos - matMatch[0].length);
            setMatchEndPos(cursorPos);
            setSelectedIndex(0);
            return;
        }

        // 2. Check for regular @ trigger (e.g. "@" or "@john" or "@mat")
        const atMatch = textBeforeCursor.match(/@([\w\-]*)$/);
        if (atMatch) {
            const query = atMatch[1];
            setPopupMode("mention");
            setFilterQuery(query);
            setMatchStartPos(cursorPos - atMatch[0].length);
            setMatchEndPos(cursorPos);
            setSelectedIndex(0);
            return;
        }

        // No trigger active
        setPopupMode(null);
        setFilterQuery("");
    };

    // Open material picker from toolbar button or shortcut
    const handleOpenMaterialPicker = () => {
        setNewComment(prev => {
            const trimmed = prev.trimEnd();
            return trimmed ? `${trimmed} @material ` : `@material `;
        });
        setPopupMode("material");
        setFilterQuery("");
        setSelectedIndex(0);
        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                const len = textareaRef.current.value.length;
                setMatchStartPos(len - "@material ".length);
                setMatchEndPos(len);
                textareaRef.current.setSelectionRange(len, len);
            }
        }, 50);
    };

    // Select a material from dropdown
    const handleSelectMaterial = (matName) => {
        const selected = matName?.trim();
        if (!selected) return;

        const cursorPos = textareaRef.current?.selectionStart || newComment.length;
        const start = matchStartPos !== null ? matchStartPos : 0;
        const end = matchEndPos !== null ? matchEndPos : cursorPos;

        const before = newComment.substring(0, start);
        const after = newComment.substring(end);
        const insertion = `@material ${selected} `;

        setNewComment(before + insertion + after);
        setPopupMode(null);
        setFilterQuery("");

        // Also add to local material list if new
        if (!materialsList.some(m => m.toLowerCase() === selected.toLowerCase())) {
            setMaterialsList(prev => [...prev, selected].sort((a, b) => a.localeCompare(b)));
        }

        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                const newPos = (before + insertion).length;
                textareaRef.current.setSelectionRange(newPos, newPos);
            }
        }, 20);
    };

    // Select an employee mention from dropdown
    const handleSelectMention = (employee) => {
        if (matchStartPos === null) return;

        const name = employee.name || `${employee.firstName} ${employee.lastName}`.trim();
        const before = newComment.substring(0, matchStartPos);
        const after = newComment.substring(matchEndPos !== null ? matchEndPos : (matchStartPos + filterQuery.length + 1));
        const insertion = `@${name} `;

        setNewComment(before + insertion + after);
        setSelectedMentions(prev => {
            if (prev.some(m => m._id === employee._id)) return prev;
            return [...prev, { _id: employee._id, name }];
        });

        setPopupMode(null);
        setFilterQuery("");

        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                const newPos = (before + insertion).length;
                textareaRef.current.setSelectionRange(newPos, newPos);
            }
        }, 20);
    };

    // Remove a mention chip
    const removeMention = (mentionId) => {
        setSelectedMentions(prev => prev.filter(m => m._id !== mentionId));
    };

    // Keyboard navigation in popup
    const handleKeyDown = (e) => {
        if (!popupMode) return;

        const isMatPromptInMention = popupMode === "mention" && (filterQuery.toLowerCase().startsWith("m") || filterQuery.toLowerCase().startsWith("mat"));
        
        let totalItems = 0;
        if (popupMode === "material") {
            totalItems = filteredMaterials.length + (isCustomMaterial ? 1 : 0);
        } else if (popupMode === "mention") {
            totalItems = filteredEmployees.length + (isMatPromptInMention ? 1 : 0);
        }

        if (totalItems === 0) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex(prev => (prev < totalItems - 1 ? prev + 1 : 0));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex(prev => (prev > 0 ? prev - 1 : totalItems - 1));
        } else if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            if (popupMode === "material") {
                if (selectedIndex < filteredMaterials.length) {
                    handleSelectMaterial(filteredMaterials[selectedIndex]);
                } else if (isCustomMaterial) {
                    handleSelectMaterial(filterQuery.trim());
                }
            } else if (popupMode === "mention") {
                if (isMatPromptInMention && selectedIndex === 0) {
                    setPopupMode("material");
                    setFilterQuery("");
                    setSelectedIndex(0);
                } else {
                    const empIdx = isMatPromptInMention ? selectedIndex - 1 : selectedIndex;
                    if (filteredEmployees[empIdx]) {
                        handleSelectMention(filteredEmployees[empIdx]);
                    }
                }
            }
        } else if (e.key === "Escape") {
            e.preventDefault();
            setPopupMode(null);
        }
    };

    // Fetch comments for task
    const fetchComments = useCallback(async () => {
        if (!taskId || !user?.token) return;

        setLoading(true);
        try {
            const res = await fetch(`/api/task/${taskId}/comments`, {
                headers: { Authorization: `Bearer ${user.token}` },
            });

            if (res.ok) {
                const data = await res.json();
                setComments(data.comments || []);
            }
        } catch (error) {
            console.error("Error fetching comments:", error);
        } finally {
            setLoading(false);
        }
    }, [taskId, user?.token]);

    useEffect(() => {
        fetchComments();
    }, [fetchComments]);

    useEffect(() => {
        if (!user?.token || !comments.length) return;
        const tags = [...new Set(comments.flatMap(c => [
            ...(c.materials || []),
            ...[...String(c.text || "").matchAll(/@material\s+([A-Za-z0-9_\-.]+)/gi)].map(m => m[1]),
        ]).map(t => String(t).toLowerCase()))];
        if (!tags.length) return;
        PostCall("materials/resolve", { tags }, user.token, { silent: true, suppressErrorToast: true })
            .then((res) => setLibResolved(res?.data?.items || {}))
            .catch(() => undefined);
    }, [comments, user?.token]);

    // Submit new comment
    const handleSubmit = async () => {
        if (!newComment.trim() || !taskId || !user?.token) return;

        setSubmitting(true);
        try {
            const mentionIds = selectedMentions.map(m => m._id);

            const res = await fetch(`/api/task/${taskId}/comment`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${user.token}`,
                },
                body: JSON.stringify({
                    text: newComment.trim(),
                    mentions: mentionIds
                }),
            });

            if (res.ok) {
                const data = await res.json();
                setComments((prev) => [data.comment, ...prev]);
                setNewComment("");
                setSelectedMentions([]);

                const mentionInfo = mentionIds.length > 0
                    ? ` (notified ${mentionIds.length} user${mentionIds.length > 1 ? 's' : ''})`
                    : '';
                toast.success(`Comment added!${mentionInfo} 💬`);
                
                // Refresh materials list & notify parent
                fetchMaterials();
                onCommentAdded?.();
            } else {
                const error = await res.json();
                toast.error(error.message || "Failed to add comment");
            }
        } catch (error) {
            console.error("Error adding comment:", error);
            toast.error("Failed to add comment");
        } finally {
            setSubmitting(false);
        }
    };

    // Delete comment (Authorized for Super Developer & Nitin Chalke)
    const handleDeleteComment = async (commentId) => {
        if (!taskId || !commentId || !user?.token) return;

        setDeletingCommentId(commentId);
        try {
            const res = await DeleteCall(`task/${taskId}/comment/${commentId}`, {}, user.token);
            if (res?.status === 200 || res?.data?.message) {
                setComments(prev => prev.filter(c => c._id !== commentId));
                toast.success("Comment deleted successfully 🗑️");
                setConfirmDeleteId(null);
                fetchMaterials();
                onCommentAdded?.();
            } else {
                toast.error(res?.data?.message || "Failed to delete comment");
            }
        } catch (error) {
            console.error("Error deleting comment:", error);
            toast.error("Failed to delete comment");
        } finally {
            setDeletingCommentId(null);
        }
    };

    // Get role badge styling
    const getRoleBadge = (role) => {
        const roleColors = {
            "super developer": { bg: "bg-amber-500/20", text: "text-amber-500", label: "Super Developer" },
            "super-developer": { bg: "bg-amber-500/20", text: "text-amber-500", label: "Super Developer" },
            "super-admin": { bg: "bg-red-500/20", text: "text-red-400", label: "Super Admin" },
            "super": { bg: "bg-red-500/20", text: "text-red-400", label: "Super Admin" },
            "admin": { bg: "bg-purple-500/20", text: "text-purple-400", label: "Admin" },
            "coordinator": { bg: "bg-blue-500/20", text: "text-blue-400", label: "Coordinator" },
            "employee": { bg: "bg-green-500/20", text: "text-green-400", label: "Employee" },
        };
        const key = role?.toLowerCase()?.replace(/[-_]/g, ' ');
        return roleColors[key] || roleColors.employee;
    };

    // Generate avatar color
    const getAvatarColor = (name) => {
        const colors = [
            "#6366F1", "#8B5CF6", "#EC4899", "#EF4444", "#F97316",
            "#EAB308", "#22C55E", "#14B8A6", "#0EA5E9", "#3B82F6",
        ];
        const index = name?.charCodeAt(0) % colors.length || 0;
        return colors[index];
    };

    // Render comment text with emerald material badges and blue mentions
    const renderCommentText = (text) => {
        if (!text) return null;
        const parts = text.split(/(@material\s+[A-Za-z0-9_\-\.]+|@\w+(?:\s\w+)?)/gi);

        return (
            <span className="whitespace-pre-wrap break-words">
                {parts.map((part, i) => {
                    if (!part) return null;

                    const materialMatch = part.match(/^@material\s+([A-Za-z0-9_\-\.]+)$/i);
                    if (materialMatch) {
                        const matName = materialMatch[1];
                        const lib = libResolved[matName.toLowerCase()];
                        if (lib) {
                            return (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => setQuickCode(lib.code)}
                                    className="inline-flex items-center gap-1.5 font-bold text-xs px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/80 shadow-xs mx-0.5 align-middle hover:bg-emerald-100 dark:hover:bg-emerald-900/60 hover:shadow-sm transition cursor-pointer"
                                    title={`${lib.code} · ${lib.name} — open in the Material Library`}
                                >
                                    <Tag className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span className="uppercase tracking-wide font-black">{matName}</span>
                                </button>
                            );
                        }
                        return (
                            <span
                                key={i}
                                className="inline-flex items-center gap-1.5 font-bold text-xs px-2.5 py-0.5 rounded-md bg-default-100 text-default-600 border border-dashed border-default-300 mx-0.5 align-middle select-all"
                                title={`${matName} — not in the Material Library`}
                            >
                                <Tag className="w-3 h-3 shrink-0 opacity-70" />
                                <span className="uppercase tracking-wide font-black">{matName}</span>
                            </span>
                        );
                    }

                    if (part.startsWith('@')) {
                        return (
                            <span key={i} className="text-blue-500 dark:text-blue-400 font-semibold bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/50 px-1.5 py-0.5 rounded text-xs mx-0.5">
                                {part}
                            </span>
                        );
                    }

                    return part;
                })}
            </span>
        );
    };

    const displayComments = showAllComments ? comments : comments.slice(0, 5);
    const hasMoreComments = comments.length > 5;
    const charCount = newComment.length;
    const charColor = charCount > 1950 ? "text-red-400" : charCount > 1800 ? "text-amber-400" : "text-gray-500";

    const isMatPromptInMention = popupMode === "mention" && (filterQuery.toLowerCase().startsWith("m") || filterQuery.toLowerCase().startsWith("mat"));

    return (
        <div className="space-y-4">
            {/* Add Comment Form */}
            <div className="space-y-3">
                {/* Selected Mentions Pills */}
                {selectedMentions.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                        {selectedMentions.map((mention) => (
                            <Chip
                                key={mention._id}
                                size="sm"
                                variant="flat"
                                color="primary"
                                onClose={() => removeMention(mention._id)}
                                startContent={<AtSign className="w-3 h-3" />}
                            >
                                {mention.name}
                            </Chip>
                        ))}
                    </div>
                )}

                {/* Textarea with Autocomplete Popup */}
                <div className="relative">
                    <Textarea
                        ref={textareaRef}
                        placeholder="Add a comment... (Type @ to mention, or @material to select existing material)"
                        value={newComment}
                        onChange={handleTextChange}
                        onKeyDown={handleKeyDown}
                        minRows={2}
                        maxRows={4}
                        maxLength={2000}
                        classNames={{
                            input: "bg-default-100",
                            inputWrapper: "bg-default-100/50 border border-white/10",
                        }}
                    />

                    {/* 🏷️ MATERIAL PICKER POPUP (Shows when typing @material) */}
                    {popupMode === "material" && (
                        <div
                            ref={popupRef}
                            className="absolute top-full left-0 mt-1 w-80 bg-content1 border border-emerald-300 dark:border-emerald-700/60 rounded-xl shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100"
                        >
                            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-200/60 dark:border-emerald-900/50 flex items-center justify-between">
                                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                                    <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    {libSuggest ? "Material Library" : "Select Existing Material"}
                                </span>
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                                    {filteredMaterials.length} available
                                </span>
                            </div>

                            <div className="max-h-56 overflow-y-auto divide-y divide-default-100">
                                {filteredMaterials.map((mat, idx) => {
                                    const meta = matMeta.get(mat.toLowerCase());
                                    const inLib = !libSuggest || meta?.inLibrary;
                                    return (
                                        <button
                                            key={mat}
                                            type="button"
                                            onClick={() => handleSelectMaterial(mat)}
                                            className={`w-full flex items-center justify-between gap-2 p-2 transition-colors text-left text-xs ${
                                                idx === selectedIndex
                                                    ? "bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-100 font-bold"
                                                    : "hover:bg-default-100 text-foreground font-medium"
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                {meta?.thumb
                                                    ? <img src={fileSrc(meta.thumb)} alt="" className="w-8 h-8 rounded-md object-cover border border-default-200 shrink-0" loading="lazy" />
                                                    : <span className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${inLib ? "bg-emerald-100 dark:bg-emerald-900/50" : "bg-default-100"}`}><Tag className={`w-3.5 h-3.5 ${inLib ? "text-emerald-600" : "text-default-400"}`} /></span>}
                                                <div className="min-w-0">
                                                    <div className="uppercase tracking-wide truncate">{mat}</div>
                                                    {meta?.name && <div className="text-[10px] font-normal normal-case text-default-500 truncate">{meta.name}{meta.category ? ` · ${meta.category}` : ""}</div>}
                                                </div>
                                            </div>
                                            {libSuggest && !inLib
                                                ? <span className="text-[9px] font-semibold uppercase text-amber-600 shrink-0" title="Used in tasks but not in the Material Library">Not in library</span>
                                                : <span className="text-[10px] font-mono text-default-400 shrink-0">{meta?.uses ? `${meta.uses} tasks` : "Select"}</span>}
                                        </button>
                                    );
                                })}

                                {/* Custom Material Option if typing a unique name */}
                                {isCustomMaterial && (
                                    <button
                                        type="button"
                                        onClick={() => handleSelectMaterial(filterQuery.trim())}
                                        className={`w-full flex items-center justify-between p-2.5 transition-colors text-left text-xs bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 ${
                                            selectedIndex === filteredMaterials.length ? "ring-2 ring-amber-500 font-bold" : "hover:bg-amber-100/50"
                                        }`}
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                            <span>{libSuggest ? "Not in library — tag anyway" : "Use new material"}: <strong>"{filterQuery.trim()}"</strong></span>
                                        </div>
                                        <span className="text-[10px] uppercase font-bold text-amber-600">+ Add</span>
                                    </button>
                                )}

                                {filteredMaterials.length === 0 && !isCustomMaterial && (
                                    <div className="p-4 text-center text-xs text-default-400">
                                        No materials found. Type a name to create one.
                                    </div>
                                )}
                            </div>

                            <div className="p-1.5 bg-default-50 border-t border-default-100 text-[10px] text-default-400 text-center">
                                ↑↓ Navigate • Enter Select • Esc Close
                            </div>
                        </div>
                    )}

                    {/* 👤 EMPLOYEE MENTION POPUP (Shows when typing @...) */}
                    {popupMode === "mention" && (filteredEmployees.length > 0 || isMatPromptInMention) && (
                        <div
                            ref={popupRef}
                            className="absolute top-full left-0 mt-1 w-80 bg-content1 border border-default-200 rounded-xl shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100"
                        >
                            {/* Special Material Tag Switcher Option */}
                            {isMatPromptInMention && (
                                <div className="p-2 border-b border-emerald-200/50 dark:border-emerald-900/40 bg-emerald-50/70 dark:bg-emerald-950/40">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPopupMode("material");
                                            setFilterQuery("");
                                            setSelectedIndex(0);
                                        }}
                                        className="w-full flex items-center justify-between p-2 rounded-lg bg-emerald-100/80 dark:bg-emerald-900/40 hover:bg-emerald-200 dark:hover:bg-emerald-900/60 transition-colors text-left text-emerald-800 dark:text-emerald-200 font-medium text-xs group cursor-pointer"
                                    >
                                        <span className="flex items-center gap-1.5 font-bold">
                                            <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                            Tag Material (@material...)
                                        </span>
                                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono group-hover:underline">
                                            Browse List →
                                        </span>
                                    </button>
                                </div>
                            )}

                            <div className="p-2 border-b border-default-100 bg-default-50 flex items-center justify-between">
                                <p className="text-xs text-default-500 flex items-center gap-1">
                                    <AtSign className="w-3 h-3" />
                                    Mention a team member
                                </p>
                            </div>
                            <div className="max-h-52 overflow-y-auto">
                                {filteredEmployees.map((emp, index) => {
                                    const itemIdx = isMatPromptInMention ? index + 1 : index;
                                    return (
                                        <button
                                            key={emp._id}
                                            type="button"
                                            onClick={() => handleSelectMention(emp)}
                                            className={`w-full flex items-center gap-3 p-2.5 transition-colors text-left border-b border-default-50 last:border-0 ${
                                                itemIdx === selectedIndex
                                                    ? 'bg-primary-100 dark:bg-primary-900/30'
                                                    : 'hover:bg-default-100'
                                            }`}
                                        >
                                            <div
                                                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                                                style={{ backgroundColor: getAvatarColor(emp.name || emp.firstName) }}
                                            >
                                                {(emp.name || emp.firstName)?.charAt(0)?.toUpperCase() || "?"}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-xs font-semibold truncate text-foreground">
                                                    {emp.name || `${emp.firstName} ${emp.lastName}`}
                                                </p>
                                                <p className="text-[10px] text-default-500 truncate">
                                                    {emp.designation || emp.role || "Employee"}
                                                </p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="p-1.5 border-t border-default-100 bg-default-50 text-[10px] text-default-400 text-center">
                                ↑↓ navigate • Enter select • Esc close
                            </div>
                        </div>
                    )}
                </div>

                {/* Action bar */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs ${charColor}`}>
                            {charCount}/2000
                        </span>

                        {/* Quick Tag Material Button */}
                        <button
                            type="button"
                            onClick={handleOpenMaterialPicker}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700/60 px-2.5 py-1 rounded-md transition-all shadow-xs cursor-pointer"
                            title="Insert and select from existing material list"
                        >
                            <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>@material</span>
                        </button>

                        {/* Fast Material presets chips */}
                        <div className="hidden sm:flex items-center gap-1">
                            {materialsList.slice(0, 4).map(mat => (
                                <button
                                    key={mat}
                                    type="button"
                                    onClick={() => handleSelectMaterial(mat)}
                                    className="text-[10px] font-semibold px-2 py-0.5 rounded bg-default-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-600 border border-default-200 transition-all cursor-pointer"
                                >
                                    +{mat}
                                </button>
                            ))}
                        </div>
                    </div>

                    <Button
                        size="sm"
                        color="primary"
                        isLoading={submitting}
                        isDisabled={!newComment.trim()}
                        onPress={handleSubmit}
                        startContent={!submitting && <Send className="w-4 h-4" />}
                    >
                        Post Comment
                    </Button>
                </div>
            </div>

            {/* Comments List */}
            {loading ? (
                <div className="flex items-center justify-center py-6">
                    <Spinner size="sm" />
                    <span className="ml-2 text-default-400 text-sm">Loading comments...</span>
                </div>
            ) : comments.length === 0 ? (
                <div className="text-center py-6 text-default-400">
                    <MessageCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No comments yet. Be the first to comment!</p>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className={showAllComments && hasMoreComments ? "max-h-80 overflow-y-auto pr-1 space-y-3" : "space-y-3"}>
                        {displayComments.map((comment) => {
                            const roleBadge = getRoleBadge(comment.userRole);
                            const hasMentions = comment.mentions && comment.mentions.length > 0;
                            const isConfirmingDelete = confirmDeleteId === comment._id;
                            const isBeingDeleted = deletingCommentId === comment._id;

                            return (
                                <div
                                    key={comment._id}
                                    className={`p-3 rounded-lg border transition-colors ${
                                        hasMentions
                                            ? "bg-blue-500/5 border-blue-500/20"
                                            : "bg-default-50 border-default-100"
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        {/* Avatar */}
                                        <div
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                                            style={{ backgroundColor: getAvatarColor(comment.userName) }}
                                        >
                                            {comment.userName?.charAt(0)?.toUpperCase() || "U"}
                                        </div>

                                        {/* Content */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-medium text-sm text-foreground">
                                                        {comment.userName}
                                                    </span>
                                                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${roleBadge.bg} ${roleBadge.text}`}>
                                                        {roleBadge.label}
                                                    </span>
                                                    <span className="text-xs text-default-400 flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                                                    </span>
                                                </div>

                                                {/* 🗑️ Delete Button (Super Developer or Nitin Chalke only) */}
                                                {canDeleteComments && (
                                                    <div>
                                                        {isConfirmingDelete ? (
                                                            <div className="flex items-center gap-1.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-2 py-0.5 rounded-md text-xs animate-in fade-in duration-100">
                                                                <span className="text-red-600 dark:text-red-400 text-[11px] font-bold">Delete?</span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteComment(comment._id)}
                                                                    disabled={isBeingDeleted}
                                                                    className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer transition-colors"
                                                                >
                                                                    {isBeingDeleted ? "..." : "Yes"}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setConfirmDeleteId(null)}
                                                                    className="px-1 py-0.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 text-[10px] cursor-pointer"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmDeleteId(comment._id)}
                                                                className="p-1 rounded-md text-default-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                                                                title="Delete comment (Super Developer / Nitin Chalke)"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <p className="text-sm text-default-600">
                                                {renderCommentText(comment.text)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Show More/Less Button */}
                    {hasMoreComments && (
                        <div className="text-center pt-2">
                            <Button
                                size="sm"
                                variant="flat"
                                color="default"
                                onPress={() => setShowAllComments(!showAllComments)}
                                startContent={showAllComments ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            >
                                {showAllComments
                                    ? "Show less"
                                    : `Show ${comments.length - 5} more comment${comments.length - 5 > 1 ? 's' : ''}`
                                }
                            </Button>
                        </div>
                    )}
                </div>
            )}

            <MaterialQuickView code={quickCode} onClose={() => setQuickCode(null)} />
        </div>
    );
};

export default TaskComments;
