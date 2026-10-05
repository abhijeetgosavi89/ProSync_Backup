"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";

/**
 * 🎨 PROSync Theme System
 * 
 * Features:
 * - Light/Dark mode toggle
 * - Multiple accent color schemes
 * - Persistent preferences via localStorage
 * - System preference detection
 * - Admin-controlled global settings (override user settings)
 * - Vanta.js 3D background effects
 * - Real-time sync for admin changes
 */

// Available color schemes with their accent colors
export const colorSchemes = {
    ocean: {
        name: "Ocean",
        emoji: "🌊",
        description: "Cool blue tones",
        primary: "217 91% 60%",
        secondary: "199 89% 48%",
        accent: "201 96% 32%",
        gradient: "from-blue-500 to-cyan-500",
        headerGradient: "from-blue-600 to-cyan-600",
        lightBg: "#F0F9FF",
        darkBg: "#0C1929",
    },
    forest: {
        name: "Forest",
        emoji: "🌲",
        description: "Natural green vibes",
        primary: "142 76% 36%",
        secondary: "160 84% 39%",
        accent: "158 64% 52%",
        gradient: "from-green-500 to-emerald-500",
        headerGradient: "from-green-600 to-emerald-600",
        lightBg: "#F0FDF4",
        darkBg: "#0A1F15",
    },
    sunset: {
        name: "Sunset",
        emoji: "🌅",
        description: "Warm orange & red",
        primary: "24 95% 53%",
        secondary: "0 84% 60%",
        accent: "38 92% 50%",
        gradient: "from-orange-500 to-red-500",
        headerGradient: "from-orange-600 to-red-600",
        lightBg: "#FFF7ED",
        darkBg: "#1C130A",
    },
    lavender: {
        name: "Lavender",
        emoji: "💜",
        description: "Elegant purple",
        primary: "262 83% 58%",
        secondary: "271 81% 56%",
        accent: "280 68% 60%",
        gradient: "from-violet-500 to-purple-500",
        headerGradient: "from-violet-600 to-purple-600",
        lightBg: "#FAF5FF",
        darkBg: "#150F1F",
    },
    rose: {
        name: "Rose",
        emoji: "🌹",
        description: "Soft pink tones",
        primary: "330 81% 60%",
        secondary: "336 80% 58%",
        accent: "340 75% 55%",
        gradient: "from-pink-500 to-rose-500",
        headerGradient: "from-pink-600 to-rose-600",
        lightBg: "#FDF2F8",
        darkBg: "#1C0F14",
    },
    midnight: {
        name: "Midnight",
        emoji: "🌙",
        description: "Deep indigo",
        primary: "238 84% 67%",
        secondary: "243 75% 59%",
        accent: "239 84% 67%",
        gradient: "from-indigo-500 to-blue-600",
        headerGradient: "from-indigo-600 to-blue-700",
        lightBg: "#EEF2FF",
        darkBg: "#0F0F23",
    },
    slate: {
        name: "Slate",
        emoji: "🪨",
        description: "Professional gray",
        primary: "215 16% 47%",
        secondary: "215 25% 27%",
        accent: "210 40% 96%",
        gradient: "from-slate-500 to-gray-600",
        headerGradient: "from-slate-600 to-gray-700",
        lightBg: "#F8FAFC",
        darkBg: "#0F172A",
    },
    teal: {
        name: "Teal",
        emoji: "🦚",
        description: "Fresh teal",
        primary: "173 80% 40%",
        secondary: "174 72% 56%",
        accent: "167 98% 39%",
        gradient: "from-teal-500 to-cyan-500",
        headerGradient: "from-teal-600 to-cyan-600",
        lightBg: "#F0FDFA",
        darkBg: "#0A1F1C",
    },
    // ─── Added 2026-08 ───────────────────────────────────────────────
    nord: {
        name: "Nord",
        emoji: "❄️",
        description: "Calm arctic blue-grey",
        primary: "213 32% 52%",
        secondary: "210 34% 63%",
        accent: "193 43% 67%",
        gradient: "from-sky-600 to-slate-500",
        headerGradient: "from-sky-700 to-slate-600",
        lightBg: "#F4F7FB",
        darkBg: "#121720",
    },
    amber: {
        name: "Warm Amber",
        emoji: "🕯️",
        description: "Low blue light — easier on evening shifts",
        primary: "32 95% 44%",
        secondary: "25 90% 52%",
        accent: "43 96% 46%",
        gradient: "from-amber-500 to-orange-600",
        headerGradient: "from-amber-600 to-orange-700",
        lightBg: "#FDF8F0",
        darkBg: "#1A140C",
    },
    obsidian: {
        name: "Obsidian",
        emoji: "🖤",
        description: "True black — saves OLED battery, reduces eye strain",
        primary: "158 64% 52%",
        secondary: "160 84% 39%",
        accent: "173 80% 46%",
        gradient: "from-emerald-400 to-teal-500",
        headerGradient: "from-emerald-500 to-teal-600",
        lightBg: "#FFFFFF",
        darkBg: "#000000",
    },
    contrast: {
        name: "High Contrast",
        emoji: "🔳",
        description: "Maximum readability and accessibility",
        primary: "221 83% 45%",
        secondary: "222 47% 20%",
        accent: "217 91% 35%",
        gradient: "from-blue-700 to-indigo-800",
        headerGradient: "from-blue-800 to-indigo-900",
        lightBg: "#FFFFFF",
        darkBg: "#000000",
    },
};

// Background types available (CSS + Vanta.js effects)
export const backgroundTypes = [
    // CSS-based backgrounds
    { key: "gradient", name: "Gradient Mesh", emoji: "🌈", description: "Flowing color gradients", category: "css" },
    { key: "particles", name: "Particles", emoji: "✨", description: "Interactive floating dots", category: "css" },
    { key: "waves", name: "Waves", emoji: "🌊", description: "Smooth wave animations", category: "css" },
    { key: "aurora", name: "Aurora", emoji: "🌌", description: "Northern lights effect", category: "css" },
    { key: "geometric", name: "Geometric", emoji: "🔷", description: "Hexagons & shapes", category: "css" },
    { key: "constellation", name: "Constellation", emoji: "⭐", description: "Twinkling star network", category: "css" },
    { key: "minimal", name: "Minimal", emoji: "◻️", description: "Clean & simple", category: "css" },

    // Vanta.js 3D backgrounds (stable effects only)
    { key: "vanta-birds", name: "3D Birds", emoji: "🐦", description: "Animated flying birds", category: "vanta" },
    { key: "vanta-waves", name: "3D Waves", emoji: "🌊", description: "Ocean wave simulation", category: "vanta" },
    { key: "vanta-fog", name: "3D Fog", emoji: "🌫️", description: "Atmospheric fog effect", category: "vanta" },
    { key: "vanta-net", name: "3D Net", emoji: "🕸️", description: "Connected nodes network", category: "vanta" },
    { key: "vanta-globe", name: "3D Globe", emoji: "🌍", description: "Globe with connections", category: "vanta" },
    { key: "vanta-cells", name: "3D Cells", emoji: "🧬", description: "Organic cells animation", category: "vanta" },
    { key: "vanta-halo", name: "3D Halo", emoji: "💫", description: "Glowing rings effect", category: "vanta" },
    { key: "vanta-dots", name: "3D Dots", emoji: "⚪", description: "Floating connected dots", category: "vanta" },

    // Custom image
    { key: "image", name: "Custom Image", emoji: "🖼️", description: "Upload your own", category: "custom" },
];

/**
 * Read the auth token from redux-persist storage.
 *
 * ThemeProvider sits OUTSIDE the redux <Provider> in app/layout.js, so it can't
 * use useSelector. It previously read "prosync-token" / "prosync-user" from
 * localStorage — keys this app never writes — so the token was always null and
 * theme preferences silently never synced to the backend.
 *
 * The real location is redux-persist's "persist:root" (persistConfig.key =
 * "root" in app/redux/store.js), where each slice is stored as a JSON string.
 */
const getAuthToken = () => {
    try {
        if (typeof window === "undefined") return null;

        const root = localStorage.getItem("persist:root");
        if (!root) return null;

        const userSlice = JSON.parse(root)?.user;
        if (!userSlice) return null;

        // Slices are double-encoded by redux-persist.
        const parsed = typeof userSlice === "string" ? JSON.parse(userSlice) : userSlice;
        return parsed?.user?.token || null;
    } catch {
        // Corrupt or absent persisted state — treat as logged out.
        return null;
    }
};

// Theme context type
const ThemeContext = createContext({
    theme: "system",
    colorScheme: "ocean",
    backgroundType: "gradient",
    backgroundImage: null,
    backgroundIntensity: "medium",
    adminSettings: null,
    controlMode: "all", // 'full' | 'colors' | 'all'
    canUserCustomize: true,
    canChangeColors: true,
    canChangeBackground: true,
    isAdminOverride: false,
    hasAdminImage: false,
    enabledStyles: [],
    toggleTheme: () => { },
    setTheme: () => { },
    setColorScheme: () => { },
    setBackgroundType: () => { },
    setBackgroundImage: () => { },
    setBackgroundIntensity: () => { },
    refreshAdminSettings: () => { },
    currentColors: colorSchemes.ocean,
});

export const useTheme = () => useContext(ThemeContext);

export default function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState("light");
    const [colorScheme, setColorSchemeState] = useState("ocean");
    const [backgroundType, setBackgroundTypeState] = useState("gradient");
    const [backgroundImage, setBackgroundImageState] = useState(null);
    const [backgroundIntensity, setBackgroundIntensityState] = useState("medium");
    const [mounted, setMounted] = useState(false);

    // Admin settings state
    const [adminSettings, setAdminSettings] = useState(null);
    const [controlMode, setControlMode] = useState("all"); // 'full' | 'colors' | 'all'
    const [canUserCustomize, setCanUserCustomize] = useState(true);
    const [canChangeColors, setCanChangeColors] = useState(true);
    const [canChangeBackground, setCanChangeBackground] = useState(true);
    const [isAdminOverride, setIsAdminOverride] = useState(false);
    const [hasAdminImage, setHasAdminImage] = useState(false);
    const [enabledStyles, setEnabledStyles] = useState([]);

    // Apply theme variables to document
    const applyThemeVariables = useCallback((scheme, isDark) => {
        const colors = colorSchemes[scheme] || colorSchemes.ocean;
        const root = document.documentElement;

        root.style.setProperty("--color-scheme-primary", colors.primary);
        root.style.setProperty("--color-scheme-secondary", colors.secondary);
        root.style.setProperty("--color-scheme-accent", colors.accent);
        root.style.setProperty("--color-scheme-gradient", colors.gradient);
        root.style.setProperty("--color-scheme-header-gradient", colors.headerGradient);

        root.setAttribute("data-color-scheme", scheme);
        root.setAttribute("data-theme", isDark ? "dark" : "light");
        root.classList.toggle("dark", isDark);
    }, []);

    // Fetch admin settings from API
    const fetchAdminSettings = useCallback(async () => {
        try {
            console.log("\ud83c\udfa8 ThemeProvider: Fetching admin settings...");
            const response = await fetch('/api/app-settings');
            console.log("\ud83c\udfa8 ThemeProvider: Response status:", response.status);

            if (response.ok) {
                const data = await response.json();
                console.log("\ud83c\udfa8 ThemeProvider: Full data:", data);

                const settings = data.settings;
                setAdminSettings(settings);

                const appearance = settings?.appearance;
                console.log("\ud83c\udfa8 ThemeProvider: Appearance settings:", appearance);

                if (!appearance) {
                    console.warn("\ud83c\udfa8 ThemeProvider: No appearance settings found!");
                    return settings;
                }

                // Get control mode (default: 'all' = employees have full control)
                const mode = appearance.controlMode || 'all';
                setControlMode(mode);

                // Load enabled background styles
                if (appearance.enabledBackgroundStyles?.length > 0) {
                    setEnabledStyles(appearance.enabledBackgroundStyles);

                    // 🔄 AUTO-RESET: If user's current selection is now disabled by admin, reset to "minimal"
                    const userCurrentBg = localStorage.getItem("prosync-background-type");
                    if (userCurrentBg && !appearance.enabledBackgroundStyles.includes(userCurrentBg)) {
                        console.log(`🔄 User's background "${userCurrentBg}" was disabled by admin, resetting to minimal`);
                        setBackgroundTypeState("minimal");
                        localStorage.setItem("prosync-background-type", "minimal");
                    }
                } else {
                    setEnabledStyles(backgroundTypes.map(b => b.key));
                }

                // Check for admin background image
                const adminHasImage = appearance.backgroundImage && appearance.backgroundImage !== "";
                setHasAdminImage(adminHasImage);

                // Set permissions based on control mode
                switch (mode) {
                    case 'full':
                        // Admin controls everything
                        setCanUserCustomize(false);
                        setCanChangeColors(false);
                        setCanChangeBackground(false);
                        setIsAdminOverride(true);
                        break;
                    case 'colors':
                        // Users can only change colors and theme mode
                        setCanUserCustomize(true);
                        setCanChangeColors(true);
                        setCanChangeBackground(false);
                        setIsAdminOverride(true); // Background still controlled by admin
                        console.log("\ud83c\udfa8 ThemeProvider: Mode 'colors' - background enforced, colors free");
                        break;
                    case 'all':
                    default:
                        // Users have full control (admin settings are defaults)
                        setCanUserCustomize(true);
                        setCanChangeColors(true);
                        setCanChangeBackground(true);
                        setIsAdminOverride(false);
                        console.log("\ud83c\udfa8 ThemeProvider: Mode 'all' - users have full control, admin settings are defaults only");
                        break;
                }

                // Always apply admin background when mode is 'full' or 'colors'
                if (mode !== 'all') {
                    console.log("\ud83c\udfa8 ThemeProvider: Enforcing admin settings (mode:", mode, ")");
                    // Apply admin background
                    if (adminHasImage) {
                        console.log("\ud83c\udfa8 ThemeProvider: Setting admin background image");
                        setBackgroundTypeState("image");
                        setBackgroundImageState(appearance.backgroundImage);
                    } else if (appearance.defaultBackgroundType) {
                        console.log("\ud83c\udfa8 ThemeProvider: Setting admin background type:", appearance.defaultBackgroundType);
                        setBackgroundTypeState(appearance.defaultBackgroundType);
                    }

                    if (appearance.backgroundIntensity) {
                        setBackgroundIntensityState(appearance.backgroundIntensity);
                    }
                } else {
                    console.log("\ud83c\udfa8 ThemeProvider: Mode 'all' - NOT enforcing admin settings, users keep their preferences");
                }

                // Apply admin color/theme only when mode is 'full'
                if (mode === 'full') {
                    console.log("\ud83c\udfa8 ThemeProvider: Full mode - also enforcing colors and theme");
                    if (appearance.defaultColorScheme) {
                        setColorSchemeState(appearance.defaultColorScheme);
                    }

                    const adminTheme = appearance.defaultTheme;
                    if (adminTheme && adminTheme !== "system") {
                        setThemeState(adminTheme);
                        applyThemeVariables(
                            appearance.defaultColorScheme || colorScheme,
                            adminTheme === "dark"
                        );
                    }
                }

                // Add smooth transition class for theme changes
                document.documentElement.classList.add('theme-transition');
                setTimeout(() => {
                    document.documentElement.classList.remove('theme-transition');
                }, 500);

                return settings;
            }
        } catch (error) {
            console.error("\ud83c\udfa8 ThemeProvider: Error fetching admin settings:", error);
        }
        return null;
    }, [applyThemeVariables, colorScheme]);

    // On mount, load local settings then fetch admin settings
    useEffect(() => {
        setMounted(true);

        // Determine theme once - check localStorage first, then system preference
        let initialTheme = localStorage.getItem("prosync-theme");

        // ✅ Default to "system" if no preference is saved
        if (!initialTheme) {
            initialTheme = "system";
            localStorage.setItem("prosync-theme", "system");
        }

        const savedColorScheme = localStorage.getItem("prosync-color-scheme") || "ocean";
        const savedBackgroundType = localStorage.getItem("prosync-background-type") || "gradient";
        const savedBackgroundImage = localStorage.getItem("prosync-background-image") || null;
        const savedBackgroundIntensity = localStorage.getItem("prosync-background-intensity") || "medium";

        // Set all states at once
        setThemeState(initialTheme);
        setColorSchemeState(savedColorScheme);
        setBackgroundTypeState(savedBackgroundType);
        setBackgroundImageState(savedBackgroundImage);
        setBackgroundIntensityState(savedBackgroundIntensity);

        // Apply theme
        // "system" follows the OS preference instead of silently meaning light.
        const prefersDark = typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
        applyThemeVariables(savedColorScheme, initialTheme === "dark" || (initialTheme === "system" && prefersDark));

        // Fetch admin settings (may override local)
        fetchAdminSettings();
    }, [applyThemeVariables, fetchAdminSettings]);

    // System theme change listener
    useEffect(() => {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

        const handleChange = (e) => {
            // Update if theme is explicitly set to 'system' OR if no preference is saved (legacy fallback)
            const currentTheme = localStorage.getItem("prosync-theme");
            if ((currentTheme === "system" || !currentTheme) && !isAdminOverride) {
                const newEffectiveTheme = e.matches ? "dark" : "light";
                // Don't change the stored state (keep it "system"), just re-apply variables
                applyThemeVariables(colorScheme, e.matches);
            }
        };

        mediaQuery.addEventListener("change", handleChange);
        return () => mediaQuery.removeEventListener("change", handleChange);
    }, [colorScheme, applyThemeVariables, isAdminOverride]);

    // Listen for admin theme updates (immediate updates from same browser, no polling)
    useEffect(() => {
        if (typeof window === "undefined" || !mounted) return;

        // Listen for custom event (for immediate updates from admin panel in same browser)
        const handleAdminThemeUpdate = () => {
            fetchAdminSettings();
        };
        window.addEventListener("prosync:adminThemeUpdated", handleAdminThemeUpdate);

        return () => {
            window.removeEventListener("prosync:adminThemeUpdated", handleAdminThemeUpdate);
        };
    }, [fetchAdminSettings, mounted]);

    const toggleTheme = useCallback(() => {
        if (!canChangeColors) return; // Use granular permission
        const newTheme = theme === "light" ? "dark" : "light";
        setThemeState(newTheme);
        localStorage.setItem("prosync-theme", newTheme);
        applyThemeVariables(colorScheme, newTheme === "dark");
    }, [theme, canChangeColors, colorScheme, applyThemeVariables]);

    const setTheme = useCallback((newTheme) => {
        if (!canChangeColors) return; // Use granular permission
        setThemeState(newTheme);
        localStorage.setItem("prosync-theme", newTheme);

        const isSystem = newTheme === "system";
        const effectiveTheme = isSystem
            ? window.matchMedia("(prefers-color-scheme: dark)").matches
                ? "dark"
                : "light"
            : newTheme;

        applyThemeVariables(colorScheme, effectiveTheme === "dark");

        // Sync to the backend so the preference follows the user across devices.
        // Best-effort: a failure here must never block the local theme change.
        try {
            const token = getAuthToken();
            if (token) {
                fetch('/api/user/theme-preference', {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({ themePreference: newTheme })
                }).catch(err => console.error("Failed to sync theme preference:", err));
            }
        } catch (error) {
            console.error("Error syncing theme:", error);
        }
    }, [colorScheme, applyThemeVariables, canChangeColors]);

    const setColorScheme = useCallback((newScheme) => {
        if (!canChangeColors) return; // Use granular permission
        if (!colorSchemes[newScheme]) return;
        setColorSchemeState(newScheme);
        localStorage.setItem("prosync-color-scheme", newScheme);
        const isDark = theme === "dark" || (theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
        applyThemeVariables(newScheme, isDark);
    }, [theme, applyThemeVariables, canChangeColors]);

    const setBackgroundType = useCallback((newType) => {
        if (!canChangeBackground) return; // Use granular permission
        setBackgroundTypeState(newType);
        localStorage.setItem("prosync-background-type", newType);
    }, [canChangeBackground]);

    const setBackgroundImage = useCallback((imageUrl) => {
        if (!canChangeBackground) return; // Use granular permission
        setBackgroundImageState(imageUrl);
        if (imageUrl) {
            localStorage.setItem("prosync-background-image", imageUrl);
        } else {
            localStorage.removeItem("prosync-background-image");
        }
    }, [canChangeBackground]);

    const setBackgroundIntensity = useCallback((intensity) => {
        if (!canChangeBackground) return; // Use granular permission
        setBackgroundIntensityState(intensity);
        localStorage.setItem("prosync-background-intensity", intensity);
    }, [canChangeBackground]);

    const refreshAdminSettings = useCallback(() => {
        return fetchAdminSettings();
    }, [fetchAdminSettings]);

    const currentColors = colorSchemes[colorScheme] || colorSchemes.ocean;

    if (!mounted) {
        return <div style={{ visibility: "hidden" }} suppressHydrationWarning={true}>{children}</div>;
    }

    return (
        <ThemeContext.Provider value={{
            theme,
            colorScheme,
            backgroundType,
            backgroundImage,
            backgroundIntensity,
            adminSettings,
            controlMode,
            canUserCustomize,
            canChangeColors,
            canChangeBackground,
            isAdminOverride,
            hasAdminImage,
            enabledStyles,
            toggleTheme,
            setTheme,
            setColorScheme,
            setBackgroundType,
            setBackgroundImage,
            setBackgroundIntensity,
            refreshAdminSettings,
            currentColors,
            colorSchemes,
            backgroundTypes,
        }}>
            {children}
        </ThemeContext.Provider>
    );
}
