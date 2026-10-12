"use client";

import React from "react";

/**
 * Keeps one broken card/tab from taking the whole page down.
 * Shows a small inline notice with a retry instead.
 */
export default class SectionBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }
    static getDerivedStateFromError(error) {
        return { error };
    }
    componentDidCatch(error, info) {
        console.error(`[section] ${this.props.name || "section"} failed to render`, error, info?.componentStack);
    }
    componentDidUpdate(prev) {
        if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
    }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div role="alert" className="rounded-2xl border border-dashed border-border bg-card px-4 py-6 text-center">
                <p className="text-sm font-medium text-foreground">{this.props.name ? `${this.props.name} couldn't be shown` : "This section couldn't be shown"}</p>
                <p className="text-xs text-muted-foreground mt-1">The rest of the page is fine. Try again, or tell IT if it keeps happening.</p>
                <button type="button" onClick={() => this.setState({ error: null })} className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
                    Try again
                </button>
            </div>
        );
    }
}
