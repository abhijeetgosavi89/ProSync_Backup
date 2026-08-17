"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import { useTheme } from "../ThemeProvider";
import * as THREE from "three";

/**
 * 🎨 Vanta.js Animated 3D Backgrounds
 * 
 * Professional WebGL-powered backgrounds with proper THREE.js integration
 */

// Set THREE globally for Vanta (required)
if (typeof window !== "undefined") {
    window.THREE = THREE;
}

// Convert HSL string to hex color
const hslToHex = (hslString) => {
    if (!hslString) return "#3B82F6";

    const parts = hslString.split(" ");
    if (parts.length < 3) return "#3B82F6";

    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]) / 100;
    const l = parseFloat(parts[2]) / 100;

    const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };

    let r, g, b;
    if (s === 0) {
        r = g = b = l;
    } else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h / 360 + 1 / 3);
        g = hue2rgb(p, q, h / 360);
        b = hue2rgb(p, q, h / 360 - 1 / 3);
    }

    const toHex = (x) => {
        const hex = Math.round(x * 255).toString(16);
        return hex.length === 1 ? "0" + hex : hex;
    };

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

// Convert hex to integer for Vanta
const hexToInt = (hex) => {
    if (!hex) return 0x3B82F6;
    return parseInt(hex.replace("#", ""), 16);
};

// Safe Vanta effects (working reliably with React)
const safeEffects = ["birds", "waves", "fog", "net", "globe", "cells", "halo", "dots"];

/**
 * Decide whether this device should run a WebGL background at all.
 *
 * These effects render continuously on the GPU. On low-end hardware — which a
 * drafting/ops workforce is likely to have — that competes with the actual app
 * and can make the whole tab unresponsive. Degrading to the CSS background is
 * always preferable to a janky or frozen page.
 */
const shouldRender3DBackground = () => {
    if (typeof window === "undefined") return false;

    try {
        // Respect the OS accessibility setting. Continuous motion can trigger
        // motion sickness and vestibular symptoms.
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
            return false;
        }

        // No WebGL == Vanta cannot initialise; fail fast instead of throwing.
        const canvas = document.createElement("canvas");
        const gl =
            canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
        if (!gl) return false;

        // Coarse low-end heuristics. Both properties are optional, so only
        // reject when the browser actually reports a low value.
        if (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2) {
            return false;
        }
        if (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 2) {
            return false;
        }

        return true;
    } catch {
        // Any detection failure -> fall back to the CSS background.
        return false;
    }
};

export default function VantaBackground({
    effect = "waves",
    options = {},
}) {
    const vantaRef = useRef(null);
    const vantaEffectRef = useRef(null);
    const [mounted, setMounted] = useState(false);
    const [error, setError] = useState(null);
    // Set when the device can't (or shouldn't) run WebGL — see
    // shouldRender3DBackground. Falls back to the static gradient below.
    const [use2DFallback, setUse2DFallback] = useState(false);
    const { theme, currentColors } = useTheme();
    const isDark = theme === "dark";

    // Convert theme colors to hex
    const primaryHex = useMemo(() => hslToHex(currentColors?.primary), [currentColors?.primary]);
    const secondaryHex = useMemo(() => hslToHex(currentColors?.secondary), [currentColors?.secondary]);

    // Base colors as integers
    const primaryInt = useMemo(() => hexToInt(primaryHex), [primaryHex]);
    const secondaryInt = useMemo(() => hexToInt(secondaryHex), [secondaryHex]);
    const bgInt = useMemo(() => isDark ? 0x0f172a : 0xf8fafc, [isDark]);

    useEffect(() => {
        setMounted(true);
        return () => {
            // Safe cleanup
            if (vantaEffectRef.current) {
                try {
                    vantaEffectRef.current.destroy();
                } catch (e) {
                    // Ignore cleanup errors
                }
                vantaEffectRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!mounted || !vantaRef.current) return;

        // Bail out on reduced-motion, no WebGL, or low-end hardware. The CSS
        // background still renders underneath, so the page looks intentional
        // rather than broken.
        if (!shouldRender3DBackground()) {
            setUse2DFallback(true);
            return;
        }

        // Skip problematic effects
        const effectName = effect.toLowerCase();
        if (!safeEffects.includes(effectName)) {
            console.warn(`Vanta effect "${effect}" may have issues, using "waves" fallback`);
            return;
        }

        let isCancelled = false;

        const initVanta = async () => {
            try {
                // Cleanup previous effect
                if (vantaEffectRef.current) {
                    try {
                        vantaEffectRef.current.destroy();
                    } catch (e) {
                        // Ignore cleanup errors
                    }
                    vantaEffectRef.current = null;
                }

                // Dynamically import the effect
                let VantaEffect;
                switch (effectName) {
                    case "birds":
                        VantaEffect = (await import("vanta/dist/vanta.birds.min")).default;
                        break;
                    case "waves":
                        VantaEffect = (await import("vanta/dist/vanta.waves.min")).default;
                        break;
                    case "fog":
                        VantaEffect = (await import("vanta/dist/vanta.fog.min")).default;
                        break;
                    case "net":
                        VantaEffect = (await import("vanta/dist/vanta.net.min")).default;
                        break;
                    case "globe":
                        VantaEffect = (await import("vanta/dist/vanta.globe.min")).default;
                        break;
                    case "cells":
                        VantaEffect = (await import("vanta/dist/vanta.cells.min")).default;
                        break;
                    case "halo":
                        VantaEffect = (await import("vanta/dist/vanta.halo.min")).default;
                        break;
                    case "dots":
                        VantaEffect = (await import("vanta/dist/vanta.dots.min")).default;
                        break;
                    default:
                        VantaEffect = (await import("vanta/dist/vanta.waves.min")).default;
                }

                if (isCancelled || !vantaRef.current) return;

                // Base options
                const effectOptions = {
                    el: vantaRef.current,
                    THREE: THREE,
                    mouseControls: true,
                    touchControls: true,
                    gyroControls: false,
                    minHeight: 200.00,
                    minWidth: 200.00,
                    scale: 1.00,
                    scaleMobile: 1.00,
                    ...options,
                };

                // Apply effect-specific options with theme colors
                switch (effectName) {
                    case "birds":
                        Object.assign(effectOptions, {
                            backgroundColor: bgInt,
                            color1: primaryInt,
                            color2: secondaryInt,
                            colorMode: "lerp",
                            birdSize: 1.0,
                            wingSpan: 20.00,
                            speedLimit: 4.00,
                            separation: 40.00,
                            alignment: 30.00,
                            cohesion: 30.00,
                            quantity: 3.00,
                        });
                        break;

                    case "waves":
                        Object.assign(effectOptions, {
                            color: primaryInt,
                            shininess: 35.00,
                            waveHeight: 15.00,
                            waveSpeed: 0.75,
                            zoom: 0.85,
                        });
                        break;

                    case "fog":
                        Object.assign(effectOptions, {
                            highlightColor: primaryInt,
                            midtoneColor: secondaryInt,
                            lowlightColor: bgInt,
                            baseColor: bgInt,
                            blurFactor: 0.6,
                            speed: 1.5,
                            zoom: 1.2,
                        });
                        break;

                    case "net":
                        Object.assign(effectOptions, {
                            backgroundColor: bgInt,
                            color: primaryInt,
                            points: 10.00,
                            maxDistance: 20.00,
                            spacing: 16.00,
                            showDots: true,
                        });
                        break;

                    case "globe":
                        Object.assign(effectOptions, {
                            backgroundColor: bgInt,
                            color: primaryInt,
                            color2: secondaryInt,
                            size: 1.2,
                        });
                        break;

                    case "cells":
                        Object.assign(effectOptions, {
                            color1: primaryInt,
                            color2: secondaryInt,
                            size: 1.5,
                            speed: 1.0,
                        });
                        break;

                    case "halo":
                        Object.assign(effectOptions, {
                            backgroundColor: bgInt,
                            baseColor: primaryInt,
                            size: 1.3,
                        });
                        break;

                    case "dots":
                        Object.assign(effectOptions, {
                            backgroundColor: bgInt,
                            color: primaryInt,
                            color2: secondaryInt,
                            size: 3.0,
                            spacing: 30.00,
                            showLines: true,
                        });
                        break;
                }

                vantaEffectRef.current = VantaEffect(effectOptions);
                setError(null);
            } catch (err) {
                console.warn("Vanta.js effect failed to load:", err);
                setError(err.message);
            }
        };

        // Small delay to ensure DOM is ready
        const timer = setTimeout(initVanta, 100);

        return () => {
            isCancelled = true;
            clearTimeout(timer);
            if (vantaEffectRef.current) {
                try {
                    vantaEffectRef.current.destroy();
                } catch (e) {
                    // Ignore cleanup errors
                }
                vantaEffectRef.current = null;
            }
        };
    }, [mounted, effect, primaryInt, secondaryInt, bgInt, options]);

    if (!mounted) return null;

    // Show fallback gradient on error, or when 3D is unavailable/disabled
    if (error || use2DFallback) {
        return (
            <div
                className="fixed inset-0 z-0 pointer-events-none"
                style={{
                    background: isDark
                        ? `linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)`
                        : `linear-gradient(135deg, #f8fafc 0%, #e2e8f0 50%, #f8fafc 100%)`,
                }}
            />
        );
    }

    return (
        <div
            ref={vantaRef}
            className="fixed inset-0 z-0 pointer-events-none"
            style={{
                width: "100vw",
                height: "100vh",
            }}
        />
    );
}

// Export available safe Vanta effects
export const vantaEffects = [
    { key: "vanta-birds", name: "3D Birds", emoji: "🐦", description: "Animated flying birds" },
    { key: "vanta-waves", name: "3D Waves", emoji: "🌊", description: "Ocean wave simulation" },
    { key: "vanta-fog", name: "3D Fog", emoji: "🌫️", description: "Atmospheric fog effect" },
    { key: "vanta-net", name: "3D Net", emoji: "🕸️", description: "Connected nodes network" },
    { key: "vanta-globe", name: "3D Globe", emoji: "🌍", description: "Globe with connections" },
    { key: "vanta-cells", name: "3D Cells", emoji: "🧬", description: "Organic cells animation" },
    { key: "vanta-halo", name: "3D Halo", emoji: "💫", description: "Glowing rings effect" },
    { key: "vanta-dots", name: "3D Dots", emoji: "⚪", description: "Floating connected dots" },
];
