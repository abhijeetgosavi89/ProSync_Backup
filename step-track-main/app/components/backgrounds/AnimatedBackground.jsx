"use client";

import React, { useEffect, useState, useRef, useMemo, lazy, Suspense } from "react";
import { useTheme } from "../ThemeProvider";

/**
 * 🎨 Enhanced Animated Background System
 * 
 * Multiple background styles with smooth animations:
 * - CSS-based: Gradient Mesh, Particles, Waves, Aurora, Geometric, Constellation, Minimal
 * - Vanta.js 3D: Birds, Waves, Fog, Net, Globe, Cells, Halo, Dots, Topology
 * - Custom: User/Admin uploaded images
 */

// Lazy load VantaBackground to reduce initial bundle
const VantaBackground = lazy(() => import("./VantaBackground"));

// ============================================
// GRADIENT MESH BACKGROUND
// ============================================
export function GradientMeshBackground({ intensity = "medium" }) {
    const { currentColors, theme } = useTheme();
    const isDark = theme === "dark";

    const opacityMap = {
        low: isDark ? "0.3" : "0.4",
        medium: isDark ? "0.5" : "0.6",
        high: isDark ? "0.7" : "0.8",
    };

    return (
        <div className="absolute inset-0 overflow-hidden">
            <div className={`absolute inset-0 ${isDark ? "bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950" : "bg-gradient-to-br from-slate-50 via-white to-gray-50"}`} />

            <div className="absolute top-0 -left-40 w-[500px] h-[500px] rounded-full blur-[100px] animate-float"
                style={{ background: `radial-gradient(circle, hsl(${currentColors?.primary || "217 91% 60%"} / ${opacityMap[intensity]}) 0%, transparent 70%)`, animationDuration: "20s" }} />
            <div className="absolute top-1/4 -right-20 w-[400px] h-[400px] rounded-full blur-[80px] animate-float"
                style={{ background: `radial-gradient(circle, hsl(${currentColors?.secondary || "199 89% 48%"} / ${opacityMap[intensity]}) 0%, transparent 70%)`, animationDuration: "25s", animationDelay: "-5s" }} />
            <div className="absolute bottom-0 left-1/3 w-[450px] h-[450px] rounded-full blur-[90px] animate-float"
                style={{ background: `radial-gradient(circle, hsl(${currentColors?.accent || "201 96% 32%"} / ${opacityMap[intensity]}) 0%, transparent 70%)`, animationDuration: "30s", animationDelay: "-10s" }} />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full blur-[120px] animate-pulse"
                style={{ background: `radial-gradient(circle, hsl(${currentColors?.primary || "217 91% 60%"} / ${isDark ? 0.15 : 0.1}) 0%, transparent 60%)`, animationDuration: "4s" }} />
        </div>
    );
}

// ============================================
// PARTICLES BACKGROUND
// ============================================
export function ParticlesBackground({ count = 50 }) {
    const { theme } = useTheme();
    const isDark = theme === "dark";
    const canvasRef = useRef(null);
    const particlesRef = useRef([]);
    const animationRef = useRef(null);
    const mouseRef = useRef({ x: -1000, y: -1000 });

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext("2d", { alpha: true });
        const resizeCanvas = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };
        resizeCanvas();
        window.addEventListener("resize", resizeCanvas);

        const handleMouseMove = (e) => { mouseRef.current = { x: e.clientX, y: e.clientY }; };
        const handleMouseLeave = () => { mouseRef.current = { x: -1000, y: -1000 }; };
        window.addEventListener("mousemove", handleMouseMove);
        window.addEventListener("mouseleave", handleMouseLeave);

        particlesRef.current = Array.from({ length: count }, () => ({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            vx: (Math.random() - 0.5) * 0.5,
            vy: (Math.random() - 0.5) * 0.5,
            radius: Math.random() * 3 + 1,
            opacity: Math.random() * 0.5 + 0.3,
        }));

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const particles = particlesRef.current;
            const mouse = mouseRef.current;

            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                const dx = p.x - mouse.x, dy = p.y - mouse.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 150) {
                    const force = (150 - dist) / 150;
                    p.vx += (dx / dist) * force * 0.5;
                    p.vy += (dy / dist) * force * 0.5;
                }
                p.vx *= 0.99; p.vy *= 0.99;
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0) p.x = canvas.width; else if (p.x > canvas.width) p.x = 0;
                if (p.y < 0) p.y = canvas.height; else if (p.y > canvas.height) p.y = 0;

                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = isDark ? `rgba(148, 163, 184, ${p.opacity})` : `rgba(100, 116, 139, ${p.opacity * 0.8})`;
                ctx.fill();

                for (let j = i + 1; j < particles.length; j++) {
                    const o = particles[j];
                    const cdx = p.x - o.x, cdy = p.y - o.y;
                    const cd = Math.sqrt(cdx * cdx + cdy * cdy);
                    if (cd < 120) {
                        ctx.beginPath();
                        ctx.moveTo(p.x, p.y);
                        ctx.lineTo(o.x, o.y);
                        ctx.strokeStyle = isDark ? `rgba(148, 163, 184, ${0.2 * (1 - cd / 120)})` : `rgba(100, 116, 139, ${0.15 * (1 - cd / 120)})`;
                        ctx.lineWidth = 1;
                        ctx.stroke();
                    }
                }
            }
            animationRef.current = requestAnimationFrame(animate);
        };
        animate();

        return () => {
            window.removeEventListener("resize", resizeCanvas);
            window.removeEventListener("mousemove", handleMouseMove);
            window.removeEventListener("mouseleave", handleMouseLeave);
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [count, isDark]);

    return (
        <div className="absolute inset-0">
            <div className={`absolute inset-0 ${isDark ? "bg-slate-950" : "bg-slate-50"}`} />
            <canvas ref={canvasRef} className="absolute inset-0" />
        </div>
    );
}

// ============================================
// WAVES BACKGROUND
// ============================================
export function WavesBackground() {
    const { currentColors, theme } = useTheme();
    const isDark = theme === "dark";

    return (
        <div className="absolute inset-0 overflow-hidden">
            <div className={`absolute inset-0 ${isDark ? "bg-slate-950" : "bg-slate-50"}`} />
            <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 1440 320" preserveAspectRatio="none" style={{ height: "50vh", minHeight: "250px" }}>
                <defs>
                    <linearGradient id="wave1" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" style={{ stopColor: `hsl(${currentColors?.primary})`, stopOpacity: isDark ? 0.25 : 0.15 }} />
                        <stop offset="100%" style={{ stopColor: `hsl(${currentColors?.secondary})`, stopOpacity: isDark ? 0.25 : 0.15 }} />
                    </linearGradient>
                </defs>
                <path fill="url(#wave1)" className="animate-wave" d="M0,160L48,176C96,192,192,224,288,213.3C384,203,480,149,576,138.7C672,128,768,160,864,186.7C960,213,1056,235,1152,224C1248,213,1344,171,1392,149.3L1440,128L1440,320L0,320Z" />
            </svg>
        </div>
    );
}

// ============================================
// AURORA BACKGROUND
// ============================================
export function AuroraBackground() {
    const { currentColors, theme } = useTheme();
    const isDark = theme === "dark";

    return (
        <div className="absolute inset-0 overflow-hidden">
            <div className={`absolute inset-0 ${isDark ? "bg-slate-950" : "bg-slate-50"}`} />
            <div className="absolute inset-0 opacity-40 animate-aurora" style={{ background: `radial-gradient(ellipse 80% 50% at 50% -20%, hsl(${currentColors?.primary} / ${isDark ? 0.5 : 0.3}), transparent), radial-gradient(ellipse 60% 40% at 30% 10%, hsl(${currentColors?.secondary} / ${isDark ? 0.4 : 0.25}), transparent)` }} />
            {isDark && [...Array(80)].map((_, i) => (
                <div key={i} className="absolute w-1 h-1 bg-white rounded-full animate-twinkle"
                    style={{ top: `${Math.random() * 70}%`, left: `${Math.random() * 100}%`, opacity: Math.random() * 0.7 + 0.3, animationDelay: `${Math.random() * 3}s` }} />
            ))}
        </div>
    );
}

// ============================================
// GEOMETRIC BACKGROUND
// ============================================
export function GeometricBackground() {
    const { currentColors, theme } = useTheme();
    const isDark = theme === "dark";

    const hexagons = useMemo(() => Array.from({ length: 8 }, () => ({
        size: 40 + Math.random() * 60, x: Math.random() * 100, y: Math.random() * 100,
        delay: Math.random() * 5, duration: 15 + Math.random() * 15, rotate: Math.random() * 360,
    })), []);

    return (
        <div className="absolute inset-0 overflow-hidden">
            <div className={`absolute inset-0 ${isDark ? "bg-slate-950" : "bg-slate-50"}`} />
            <div className="absolute inset-0" style={{ backgroundImage: `radial-gradient(circle, ${isDark ? "rgba(148,163,184,0.15)" : "rgba(100,116,139,0.12)"} 1px, transparent 1px)`, backgroundSize: "40px 40px" }} />
            {hexagons.map((hex, i) => (
                <div key={i} className="absolute animate-float" style={{ left: `${hex.x}%`, top: `${hex.y}%`, width: `${hex.size}px`, height: `${hex.size}px`, animationDuration: `${hex.duration}s`, animationDelay: `-${hex.delay}s` }}>
                    <svg viewBox="0 0 100 100" className="w-full h-full">
                        <polygon points="50,2 95,25 95,75 50,98 5,75 5,25" fill="none" stroke={`hsl(${currentColors?.primary})`} strokeWidth="1.5" opacity={isDark ? 0.2 : 0.15} />
                    </svg>
                </div>
            ))}
        </div>
    );
}

// ============================================
// CONSTELLATION BACKGROUND
// ============================================
export function ConstellationBackground() {
    const { theme } = useTheme();
    const isDark = theme === "dark";
    const canvasRef = useRef(null);
    const animationRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        const stars = Array.from({ length: 80 }, () => ({
            x: Math.random() * canvas.width, y: Math.random() * canvas.height,
            radius: Math.random() * 2 + 0.5, twinkle: Math.random(), twinkleSpeed: 0.01 + Math.random() * 0.02,
        }));

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            stars.forEach((s, i) => {
                stars.slice(i + 1).forEach(o => {
                    const d = Math.sqrt((s.x - o.x) ** 2 + (s.y - o.y) ** 2);
                    if (d < 150) {
                        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(o.x, o.y);
                        ctx.strokeStyle = isDark ? `rgba(148, 163, 184, ${0.08 * (1 - d / 150)})` : `rgba(100, 116, 139, ${0.06 * (1 - d / 150)})`;
                        ctx.stroke();
                    }
                });
            });
            stars.forEach(s => {
                s.twinkle += s.twinkleSpeed;
                ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
                ctx.fillStyle = isDark ? `rgba(255, 255, 255, ${0.5 + Math.sin(s.twinkle) * 0.3})` : `rgba(100, 116, 139, ${(0.5 + Math.sin(s.twinkle) * 0.3) * 0.8})`;
                ctx.fill();
            });
            animationRef.current = requestAnimationFrame(animate);
        };
        animate();

        return () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); };
    }, [isDark]);

    return (
        <div className="absolute inset-0">
            <div className={`absolute inset-0 ${isDark ? "bg-slate-950" : "bg-slate-50"}`} />
            <canvas ref={canvasRef} className="absolute inset-0" />
        </div>
    );
}

// ============================================
// MINIMAL BACKGROUND
// ============================================
export function MinimalBackground() {
    const { currentColors, theme } = useTheme();
    const isDark = theme === "dark";

    return (
        <div className="absolute inset-0 overflow-hidden">
            <div className="absolute inset-0" style={{ background: isDark ? "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)" : "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 50%, #f8fafc 100%)" }} />
            <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 0%, hsl(${currentColors?.primary} / ${isDark ? 0.1 : 0.06}), transparent 60%)` }} />
        </div>
    );
}

// ============================================
// CUSTOM IMAGE BACKGROUND
// ============================================
export function ImageBackground({ imageUrl, overlay = true }) {
    const { theme } = useTheme();
    const isDark = theme === "dark";

    return (
        <div className="absolute inset-0 overflow-hidden">
            {imageUrl ? (
                <>
                    <img src={imageUrl} alt="Background" className="absolute inset-0 w-full h-full object-cover" />
                    {overlay && (
                        <div className="absolute inset-0" style={{ background: isDark ? "linear-gradient(to bottom, rgba(15,23,42,0.85), rgba(15,23,42,0.95))" : "linear-gradient(to bottom, rgba(248,250,252,0.85), rgba(248,250,252,0.95))" }} />
                    )}
                </>
            ) : (
                <MinimalBackground />
            )}
        </div>
    );
}

// ============================================
// MAIN ANIMATED BACKGROUND COMPONENT
// ============================================
const cssBackgrounds = {
    gradient: GradientMeshBackground,
    particles: ParticlesBackground,
    waves: WavesBackground,
    aurora: AuroraBackground,
    geometric: GeometricBackground,
    constellation: ConstellationBackground,
    minimal: MinimalBackground,
    image: ImageBackground,
};

export default function AnimatedBackground({ type = "gradient", imageUrl = null, intensity = "medium", ...props }) {
    const [mounted, setMounted] = useState(false);
    const { enabledStyles, hasAdminImage, isAdminOverride } = useTheme();

    useEffect(() => { setMounted(true); }, []);

    if (!mounted) return null;

    // 🖼️ ADMIN IMAGE OVERRIDE: If admin has set a global background image AND type is "image", always allow it
    // This bypasses the enabledStyles check for admin-defined images
    const isAdminImageBackground = type === "image" && (hasAdminImage || isAdminOverride);

    // 🚫 EFFECT BLOCKING: Check if the requested effect is enabled by admin
    // If enabledStyles is empty/undefined, all effects are allowed (backwards compatible)
    // Admin images always bypass this check
    const isEffectEnabled = isAdminImageBackground ||
        !enabledStyles ||
        enabledStyles.length === 0 ||
        enabledStyles.includes(type);

    if (!isEffectEnabled) {
        console.log(`🚫 Background effect "${type}" is disabled by admin, using minimal fallback`);
        return (
            <div className="fixed inset-0 z-0 pointer-events-none">
                <MinimalBackground />
            </div>
        );
    }

    // Check if it's a Vanta.js background
    if (type.startsWith("vanta-")) {
        // 🚀 LIGHTWEIGHT: Only load THREE.js/Vanta if this specific Vanta effect is enabled
        // Don't load the heavy libraries if no Vanta effects will be used
        console.log(`🎬 Loading Vanta.js effect: ${type}`);
        const vantaEffect = type.replace("vanta-", "");
        return (
            <Suspense fallback={<MinimalBackground />}>
                <VantaBackground effect={vantaEffect} {...props} />
            </Suspense>
        );
    }

    // CSS-based backgrounds (lightweight, no external dependencies)
    if (type === "image") {
        console.log(`🖼️ Rendering admin background image`);
        return (
            <div className="fixed inset-0 z-0 pointer-events-none">
                <ImageBackground imageUrl={imageUrl} {...props} />
            </div>
        );
    }

    const BackgroundComponent = cssBackgrounds[type] || GradientMeshBackground;
    return (
        <div className="fixed inset-0 z-0 pointer-events-none">
            <BackgroundComponent intensity={intensity} {...props} />
        </div>
    );
}

export { cssBackgrounds };
