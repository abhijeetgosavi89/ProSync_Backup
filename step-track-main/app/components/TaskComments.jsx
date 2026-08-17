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
import { MessageCircle, Send, Clock, AtSign, ChevronDown, ChevronUp } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { GetCall } from "@/app/assets/apicall";

/**
 * TaskComments - Enhanced comment section for tasks
 * Features:
 * - Add comments (all authenticated users)
 * - @mention any employee with autocomplete
 * - View last 5 comments with scrollbar for more
 * - Immutable - comments cannot be deleted
 * - Shows user avatar, name, role badge, timestamp
 */
const TaskComments = ({ taskId, onCommentAdded }) => {
    const user = useSelector((state) => state.user.user);
    const [comments, setComments] = useState([]);
    const [newComment, setNewComment] = useState("");
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [showAllComments, setShowAllComments] = useState(false);

    // @mention state
    const [mentionSearch, setMentionSearch] = useState("");
    const [mentionPosition, setMentionPosition] = useState(null);
    const [showMentionPopup, setShowMentionPopup] = useState(false);
    const [employees, setEmployees] = useState([]);
    const [selectedMentions, setSelectedMentions] = useState([]); // [{_id, name}]
    const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
    const textareaRef = useRef(null);
    const mentionPopupRef = useRef(null);

    // Fetch employees for @mention
    useEffect(() => {
        const fetchEmployees = async () => {
            if (!user?.token) return;
            try {
                const res = await GetCall("employee/mentions", {}, user.token);
                if (res.data?.employees) {
                    setEmployees(res.data.employees);
                }
            } catch (error) {
                console.error("Error fetching employees:", error);
            }
        };
        fetchEmployees();
    }, [user?.token]);

    // Filter employees based on search
    const filteredEmployees = mentionSearch
        ? employees.filter(emp =>
            emp.name?.toLowerCase().includes(mentionSearch.toLowerCase()) ||
            emp.firstName?.toLowerCase().includes(mentionSearch.toLowerCase()) ||
            emp.lastName?.toLowerCase().includes(mentionSearch.toLowerCase())
        ).slice(0, 8)
        : employees.slice(0, 8);

    // Handle text input and detect @mention
    const handleTextChange = (e) => {
        const value = e.target.value;
        setNewComment(value);

        // Detect @ trigger
        const cursorPos = e.target.selectionStart;
        const textBeforeCursor = value.substring(0, cursorPos);
        const atMatch = textBeforeCursor.match(/@(\w*)$/);

        if (atMatch) {
            setMentionSearch(atMatch[1]);
            setMentionPosition(cursorPos - atMatch[0].length);
            setShowMentionPopup(true);
            setSelectedMentionIndex(0);
        } else {
            setShowMentionPopup(false);
            setMentionSearch("");
        }
    };

    // Handle keyboard navigation in mention popup
    const handleKeyDown = (e) => {
        if (!showMentionPopup || filteredEmployees.length === 0) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedMentionIndex(prev =>
                prev < filteredEmployees.length - 1 ? prev + 1 : 0
            );
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedMentionIndex(prev =>
                prev > 0 ? prev - 1 : filteredEmployees.length - 1
            );
        } else if (e.key === "Enter" && showMentionPopup) {
            e.preventDefault();
            handleSelectMention(filteredEmployees[selectedMentionIndex]);
        } else if (e.key === "Escape") {
            setShowMentionPopup(false);
        }
    };

    // Select a mention from popup
    const handleSelectMention = (employee) => {
        if (mentionPosition === null) return;

        const name = employee.name || `${employee.firstName} ${employee.lastName}`;
        const beforeMention = newComment.substring(0, mentionPosition);
        const afterMention = newComment.substring(mentionPosition + mentionSearch.length + 1);

        setNewComment(beforeMention + `@${name} ` + afterMention);
        setSelectedMentions(prev => {
            // Avoid duplicates
            if (prev.some(m => m._id === employee._id)) return prev;
            return [...prev, { _id: employee._id, name }];
        });
        setShowMentionPopup(false);
        setMentionSearch("");

        // Focus back to textarea
        setTimeout(() => textareaRef.current?.focus(), 0);
    };

    // Remove a mention
    const removeMention = (mentionId) => {
        setSelectedMentions(prev => prev.filter(m => m._id !== mentionId));
    };

    // Fetch comments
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

    // Submit new comment with mentions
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
                // Add new comment to top of list
                setComments((prev) => [data.comment, ...prev]);
                setNewComment("");
                setSelectedMentions([]);

                const mentionInfo = mentionIds.length > 0
                    ? ` (notified ${mentionIds.length} user${mentionIds.length > 1 ? 's' : ''})`
                    : '';
                toast.success(`Comment added!${mentionInfo} 💬`);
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

    // Get role badge color
    const getRoleBadge = (role) => {
        const roleColors = {
            "super-admin": { bg: "bg-red-500/20", text: "text-red-400", label: "Super Admin" },
            "admin": { bg: "bg-purple-500/20", text: "text-purple-400", label: "Admin" },
            "coordinator": { bg: "bg-blue-500/20", text: "text-blue-400", label: "Coordinator" },
            "employee": { bg: "bg-green-500/20", text: "text-green-400", label: "Employee" },
        };
        return roleColors[role?.toLowerCase()] || roleColors.employee;
    };

    // Generate avatar color from name
    const getAvatarColor = (name) => {
        const colors = [
            "#6366F1", "#8B5CF6", "#EC4899", "#EF4444", "#F97316",
            "#EAB308", "#22C55E", "#14B8A6", "#0EA5E9", "#3B82F6",
        ];
        const index = name?.charCodeAt(0) % colors.length || 0;
        return colors[index];
    };

    // Render mention text with highlighted @mentions
    const renderCommentText = (text) => {
        return (
            <span className="whitespace-pre-wrap break-words">
                {text.split(/(@\w+(?:\s\w+)?)/g).map((part, i) => {
                    if (part.startsWith('@')) {
                        return (
                            <span key={i} className="text-blue-400 font-medium bg-blue-500/10 px-1 rounded">
                                {part}
                            </span>
                        );
                    }
                    return part;
                })}
            </span>
        );
    };

    // Show only first 5 comments, or all if showAllComments is true
    const displayComments = showAllComments ? comments : comments.slice(0, 5);
    const hasMoreComments = comments.length > 5;
    const charCount = newComment.length;
    const charColor = charCount > 1950 ? "text-red-400" : charCount > 1800 ? "text-amber-400" : "text-gray-500";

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

                {/* Textarea with @mention popup */}
                <div className="relative">
                    <Textarea
                        ref={textareaRef}
                        placeholder="Add a comment... (type @ to mention someone)"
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

                    {/* @Mention Popup - Positioned below textarea */}
                    {showMentionPopup && filteredEmployees.length > 0 && (
                        <div
                            ref={mentionPopupRef}
                            className="absolute top-full left-0 mt-1 w-72 bg-content1 border border-default-200 rounded-xl shadow-2xl overflow-hidden"
                            style={{ zIndex: 9999 }}
                        >
                            <div className="p-2 border-b border-default-100 bg-default-50">
                                <p className="text-xs text-default-500 flex items-center gap-1">
                                    <AtSign className="w-3 h-3" />
                                    Mention a team member
                                </p>
                            </div>
                            <div className="max-h-56 overflow-y-auto">
                                {filteredEmployees.map((emp, index) => (
                                    <button
                                        key={emp._id}
                                        onClick={() => handleSelectMention(emp)}
                                        className={`w-full flex items-center gap-3 p-3 transition-colors text-left border-b border-default-50 last:border-0
                                            ${index === selectedMentionIndex
                                                ? 'bg-primary-100 dark:bg-primary-900/30'
                                                : 'hover:bg-default-100'
                                            }`}
                                    >
                                        <div
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                                            style={{ backgroundColor: getAvatarColor(emp.name || emp.firstName) }}
                                        >
                                            {(emp.name || emp.firstName)?.charAt(0)?.toUpperCase() || "?"}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium truncate text-foreground">
                                                {emp.name || `${emp.firstName} ${emp.lastName}`}
                                            </p>
                                            <p className="text-xs text-default-500 truncate">
                                                {emp.designation || emp.role || "Employee"}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                            <div className="p-2 border-t border-default-100 bg-default-50">
                                <p className="text-[10px] text-default-400 text-center">
                                    ↑↓ to navigate • Enter to select • Esc to close
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Action bar */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <span className={`text-xs ${charColor}`}>
                            {charCount}/2000
                        </span>
                        <span className="text-xs text-default-400 flex items-center gap-1">
                            <AtSign className="w-3 h-3" />
                            Type @ to mention
                        </span>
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
                    {/* Comments container with scroll when showing all */}
                    <div className={showAllComments && hasMoreComments ? "max-h-80 overflow-y-auto pr-1 space-y-3" : "space-y-3"}>
                        {displayComments.map((comment) => {
                            const roleBadge = getRoleBadge(comment.userRole);
                            const hasMentions = comment.mentions && comment.mentions.length > 0;

                            return (
                                <div
                                    key={comment._id}
                                    className={`p-3 rounded-lg border transition-colors ${hasMentions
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
                                            <div className="flex items-center gap-2 flex-wrap mb-1">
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
        </div>
    );
};

export default TaskComments;
