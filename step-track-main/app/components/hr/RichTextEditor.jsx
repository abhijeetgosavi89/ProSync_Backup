"use client";

import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Bold, Italic, Underline, Heading2, Heading3, List, ListOrdered, AlignLeft, AlignCenter, AlignRight, Code2, Minus, Undo2, Redo2 } from "lucide-react";

/**
 * Small rich-text editor for letters and policies (contentEditable + a toolbar,
 * with an HTML source view). Output is sanitised on the server, so this only
 * needs to be pleasant to use. `ref.insert(text)` drops text at the caret.
 */
const RichTextEditor = forwardRef(function RichTextEditor({ value, onChange, minHeight = 320, placeholder = "Start writing…" }, ref) {
    const el = useRef(null);
    const savedRange = useRef(null);
    const [source, setSource] = useState(false);

    // Sync external value in without clobbering the caret while typing.
    useEffect(() => {
        if (!source && el.current && el.current.innerHTML !== (value || "")) el.current.innerHTML = value || "";
    }, [value, source]);

    const emit = () => onChange?.(el.current?.innerHTML || "");

    const saveSelection = () => {
        const sel = window.getSelection();
        if (sel?.rangeCount && el.current?.contains(sel.anchorNode)) savedRange.current = sel.getRangeAt(0).cloneRange();
    };
    const restoreSelection = () => {
        el.current?.focus();
        const sel = window.getSelection();
        if (savedRange.current && sel) { sel.removeAllRanges(); sel.addRange(savedRange.current); }
    };

    const exec = (cmd, arg) => {
        restoreSelection();
        document.execCommand(cmd, false, arg);
        saveSelection();
        emit();
    };

    useImperativeHandle(ref, () => ({
        insert: (text) => {
            if (source) { onChange?.(`${value || ""}${text}`); return; }
            restoreSelection();
            document.execCommand("insertText", false, text);
            saveSelection();
            emit();
        },
        focus: () => el.current?.focus(),
    }));

    const tools = [
        [Undo2, "Undo", () => exec("undo")],
        [Redo2, "Redo", () => exec("redo")],
        null,
        [Heading2, "Heading", () => exec("formatBlock", "<h2>")],
        [Heading3, "Sub-heading", () => exec("formatBlock", "<h3>")],
        [Bold, "Bold", () => exec("bold")],
        [Italic, "Italic", () => exec("italic")],
        [Underline, "Underline", () => exec("underline")],
        null,
        [List, "Bullets", () => exec("insertUnorderedList")],
        [ListOrdered, "Numbered list", () => exec("insertOrderedList")],
        [AlignLeft, "Align left", () => exec("justifyLeft")],
        [AlignCenter, "Centre", () => exec("justifyCenter")],
        [AlignRight, "Align right", () => exec("justifyRight")],
        [Minus, "Divider", () => exec("insertHorizontalRule")],
    ];

    return (
        <div className="rounded-xl border border-border bg-background overflow-hidden">
            <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/40 px-1.5 py-1">
                {tools.map((t, i) =>
                    t === null ? <span key={i} className="mx-1 h-5 w-px bg-border" /> : (
                        <button
                            key={t[1]}
                            type="button"
                            title={t[1]}
                            aria-label={t[1]}
                            disabled={source}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={t[2]}
                            className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-40"
                        >
                            {React.createElement(t[0], { className: "h-4 w-4" })}
                        </button>
                    )
                )}
                <button
                    type="button"
                    onClick={() => setSource((s) => !s)}
                    className={`ml-auto h-8 px-2 rounded-md flex items-center gap-1 text-xs font-medium ${source ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:bg-background"}`}
                >
                    <Code2 className="h-4 w-4" /> HTML
                </button>
            </div>
            {source ? (
                <textarea
                    value={value || ""}
                    onChange={(e) => onChange?.(e.target.value)}
                    spellCheck={false}
                    className="w-full p-4 font-mono text-xs bg-background text-foreground outline-none resize-y"
                    style={{ minHeight }}
                />
            ) : (
                <div
                    ref={el}
                    contentEditable
                    suppressContentEditableWarning
                    data-placeholder={placeholder}
                    onInput={emit}
                    onKeyUp={saveSelection}
                    onMouseUp={saveSelection}
                    onBlur={saveSelection}
                    className="rte-body p-5 text-sm text-foreground outline-none overflow-y-auto [&_h2]:text-lg [&_h2]:font-bold [&_h2]:my-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:my-2 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_hr]:my-4 [&_hr]:border-border empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground"
                    style={{ minHeight, maxHeight: "65vh" }}
                />
            )}
        </div>
    );
});

export default RichTextEditor;
