"use client";
import React, { createContext, useContext, useState, useEffect } from "react";

/**
 * Accessibility Context for managing accessibility preferences
 */
const AccessibilityContext = createContext({
    reducedMotion: false,
    highContrast: false,
    fontSize: "normal",
    setFontSize: () => { },
    announceToScreenReader: () => { },
});

export function useAccessibility() {
    return useContext(AccessibilityContext);
}

/**
 * AccessibilityProvider - Provides accessibility features across the app
 */
export function AccessibilityProvider({ children }) {
    const [reducedMotion, setReducedMotion] = useState(false);
    const [highContrast, setHighContrast] = useState(false);
    const [fontSize, setFontSize] = useState("normal"); // small, normal, large

    // Detect user preferences
    useEffect(() => {
        // Check for reduced motion preference
        const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReducedMotion(motionQuery.matches);

        const handleMotionChange = (e) => setReducedMotion(e.matches);
        motionQuery.addEventListener("change", handleMotionChange);

        // Check for high contrast preference
        const contrastQuery = window.matchMedia("(prefers-contrast: more)");
        setHighContrast(contrastQuery.matches);

        const handleContrastChange = (e) => setHighContrast(e.matches);
        contrastQuery.addEventListener("change", handleContrastChange);

        // Load saved preferences
        const savedFontSize = localStorage.getItem("prosync_font_size");
        if (savedFontSize) setFontSize(savedFontSize);

        return () => {
            motionQuery.removeEventListener("change", handleMotionChange);
            contrastQuery.removeEventListener("change", handleContrastChange);
        };
    }, []);

    // Update document classes based on preferences
    useEffect(() => {
        const html = document.documentElement;

        // Font size
        html.classList.remove("text-sm", "text-base", "text-lg");
        if (fontSize === "small") html.classList.add("text-sm");
        else if (fontSize === "large") html.classList.add("text-lg");
        else html.classList.add("text-base");

        // High contrast
        if (highContrast) html.classList.add("high-contrast");
        else html.classList.remove("high-contrast");

        // Reduced motion
        if (reducedMotion) html.classList.add("reduce-motion");
        else html.classList.remove("reduce-motion");
    }, [fontSize, highContrast, reducedMotion]);

    // Save font size preference
    const handleSetFontSize = (size) => {
        setFontSize(size);
        localStorage.setItem("prosync_font_size", size);
    };

    // Screen reader announcements
    const announceToScreenReader = (message, priority = "polite") => {
        const region = document.getElementById("sr-announcer");
        if (region) {
            region.setAttribute("aria-live", priority);
            region.textContent = message;
            // Clear after announcement
            setTimeout(() => {
                region.textContent = "";
            }, 1000);
        }
    };

    return (
        <AccessibilityContext.Provider
            value={{
                reducedMotion,
                highContrast,
                fontSize,
                setFontSize: handleSetFontSize,
                announceToScreenReader,
            }}
        >
            {/* Screen reader announcement region */}
            <div
                id="sr-announcer"
                className="sr-only"
                role="status"
                aria-live="polite"
                aria-atomic="true"
            />
            {children}
        </AccessibilityContext.Provider>
    );
}

/**
 * SkipLink - Hidden link that shows on focus for keyboard users
 */
export function SkipLink({ href = "#main-content", children = "Skip to main content" }) {
    return (
        <a
            href={href}
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-md focus:shadow-lg"
        >
            {children}
        </a>
    );
}

/**
 * FocusTrap - Traps focus within a container (for modals)
 */
export function FocusTrap({ children, active = true }) {
    const containerRef = React.useRef(null);

    useEffect(() => {
        if (!active || !containerRef.current) return;

        const container = containerRef.current;
        const focusableElements = container.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        const handleKeyDown = (e) => {
            if (e.key !== "Tab") return;

            if (e.shiftKey) {
                if (document.activeElement === firstElement) {
                    e.preventDefault();
                    lastElement?.focus();
                }
            } else {
                if (document.activeElement === lastElement) {
                    e.preventDefault();
                    firstElement?.focus();
                }
            }
        };

        // Focus first element on mount
        firstElement?.focus();

        container.addEventListener("keydown", handleKeyDown);
        return () => container.removeEventListener("keydown", handleKeyDown);
    }, [active]);

    return <div ref={containerRef}>{children}</div>;
}

/**
 * VisuallyHidden - Hide content visually but keep for screen readers
 */
export function VisuallyHidden({ children, as: Component = "span" }) {
    return <Component className="sr-only">{children}</Component>;
}

/**
 * Keyboard navigation hook
 */
export function useKeyboardNavigation(items, options = {}) {
    const { onSelect, loop = true, orientation = "vertical" } = options;
    const [activeIndex, setActiveIndex] = useState(0);

    const handleKeyDown = (e) => {
        const isVertical = orientation === "vertical";
        const prevKey = isVertical ? "ArrowUp" : "ArrowLeft";
        const nextKey = isVertical ? "ArrowDown" : "ArrowRight";

        switch (e.key) {
            case prevKey:
                e.preventDefault();
                setActiveIndex((prev) => {
                    if (prev === 0) return loop ? items.length - 1 : 0;
                    return prev - 1;
                });
                break;
            case nextKey:
                e.preventDefault();
                setActiveIndex((prev) => {
                    if (prev === items.length - 1) return loop ? 0 : items.length - 1;
                    return prev + 1;
                });
                break;
            case "Enter":
            case " ":
                e.preventDefault();
                onSelect?.(items[activeIndex], activeIndex);
                break;
            case "Home":
                e.preventDefault();
                setActiveIndex(0);
                break;
            case "End":
                e.preventDefault();
                setActiveIndex(items.length - 1);
                break;
        }
    };

    return {
        activeIndex,
        setActiveIndex,
        handleKeyDown,
        getItemProps: (index) => ({
            tabIndex: index === activeIndex ? 0 : -1,
            "aria-selected": index === activeIndex,
            onFocus: () => setActiveIndex(index),
        }),
    };
}

export default AccessibilityProvider;
