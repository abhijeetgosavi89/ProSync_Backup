"use client";

import React, { useState, useEffect } from "react";
import { useTheme } from "../ThemeProvider";
import { 
    Award, 
    Flame, 
    Star, 
    Trophy, 
    Zap, 
    Target,
    TrendingUp,
    CheckCircle,
    Clock,
    Calendar,
    Sparkles,
    Crown,
    Medal,
    Rocket
} from "lucide-react";

/**
 * 🎊 Confetti Animation Component
 * Shows celebration confetti for achievements
 */
export function ConfettiCelebration({ trigger, duration = 3000 }) {
    const [particles, setParticles] = useState([]);
    const { currentColors } = useTheme();

    useEffect(() => {
        if (!trigger) return;

        const colors = [
            `hsl(${currentColors?.primary || "217 91% 60%"})`,
            `hsl(${currentColors?.secondary || "199 89% 48%"})`,
            "#FFD700", "#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4"
        ];

        const newParticles = Array.from({ length: 50 }, (_, i) => ({
            id: i,
            x: Math.random() * 100,
            color: colors[Math.floor(Math.random() * colors.length)],
            delay: Math.random() * 0.5,
            rotation: Math.random() * 360,
            size: Math.random() * 8 + 4,
        }));

        setParticles(newParticles);

        const timeout = setTimeout(() => setParticles([]), duration);
        return () => clearTimeout(timeout);
    }, [trigger, currentColors, duration]);

    if (particles.length === 0) return null;

    return (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
            {particles.map((particle) => (
                <div
                    key={particle.id}
                    className="absolute animate-confetti"
                    style={{
                        left: `${particle.x}%`,
                        top: "-20px",
                        width: particle.size,
                        height: particle.size,
                        backgroundColor: particle.color,
                        borderRadius: Math.random() > 0.5 ? "50%" : "2px",
                        animationDelay: `${particle.delay}s`,
                        transform: `rotate(${particle.rotation}deg)`,
                    }}
                />
            ))}
        </div>
    );
}

/**
 * 🏆 Achievement Badge Component
 * Animated badge with glow effect
 */
export function AchievementBadge({ 
    type = "bronze",
    icon: Icon = Award,
    title,
    description,
    unlocked = false,
    progress = 0,
    onClick 
}) {
    const { currentColors } = useTheme();
    const [isHovered, setIsHovered] = useState(false);

    const badgeStyles = {
        bronze: {
            gradient: "from-amber-600 to-amber-800",
            glow: "shadow-amber-500/50",
            bg: "bg-amber-100 dark:bg-amber-900/30",
        },
        silver: {
            gradient: "from-gray-400 to-gray-600",
            glow: "shadow-gray-400/50",
            bg: "bg-gray-100 dark:bg-gray-800/30",
        },
        gold: {
            gradient: "from-yellow-400 to-amber-500",
            glow: "shadow-yellow-400/50",
            bg: "bg-yellow-100 dark:bg-yellow-900/30",
        },
        platinum: {
            gradient: "from-cyan-300 to-blue-500",
            glow: "shadow-cyan-400/50",
            bg: "bg-cyan-100 dark:bg-cyan-900/30",
        },
        diamond: {
            gradient: "from-violet-400 to-purple-600",
            glow: "shadow-violet-400/50",
            bg: "bg-violet-100 dark:bg-violet-900/30",
        },
    };

    const style = badgeStyles[type] || badgeStyles.bronze;

    return (
        <button
            onClick={onClick}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className={`
                relative flex flex-col items-center p-4 rounded-2xl
                transition-all duration-300 group
                ${unlocked ? style.bg : "bg-gray-100 dark:bg-gray-800/50"}
                ${unlocked && isHovered ? "scale-105" : ""}
                ${!unlocked ? "opacity-50 grayscale" : ""}
            `}
        >
            {/* Badge Icon */}
            <div className={`
                relative w-16 h-16 rounded-full flex items-center justify-center
                ${unlocked 
                    ? `bg-gradient-to-br ${style.gradient} shadow-lg ${isHovered ? style.glow : ""} shadow-xl`
                    : "bg-gray-300 dark:bg-gray-700"
                }
                transition-all duration-300
            `}>
                {unlocked && (
                    <div className="absolute inset-0 rounded-full animate-ping opacity-20 bg-white" />
                )}
                <Icon className={`w-8 h-8 ${unlocked ? "text-white" : "text-gray-500"}`} />
                
                {/* Sparkle effects for unlocked badges */}
                {unlocked && isHovered && (
                    <>
                        <Sparkles className="absolute -top-2 -right-2 w-4 h-4 text-yellow-400 animate-bounce-gentle" />
                        <Sparkles className="absolute -bottom-1 -left-1 w-3 h-3 text-yellow-300 animate-bounce-gentle" style={{ animationDelay: "0.2s" }} />
                    </>
                )}
            </div>

            {/* Title & Description */}
            <p className={`mt-2 text-sm font-semibold ${unlocked ? "text-gray-900 dark:text-white" : "text-gray-500"}`}>
                {title}
            </p>
            {description && (
                <p className="text-[10px] text-gray-500 dark:text-gray-400 text-center mt-1">
                    {description}
                </p>
            )}

            {/* Progress bar for locked badges */}
            {!unlocked && progress > 0 && (
                <div className="w-full mt-2">
                    <div className="h-1 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div 
                            className={`h-full bg-gradient-to-r ${style.gradient}`}
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1">{progress}% complete</p>
                </div>
            )}
        </button>
    );
}

/**
 * 🔥 Streak Counter Component
 * Shows consecutive days/tasks streak with fire animation
 */
export function StreakCounter({ count = 0, label = "Day Streak", record = 0 }) {
    const { currentColors } = useTheme();
    const isOnFire = count >= 7;

    return (
        <div className="relative flex items-center gap-3 p-4 rounded-2xl bg-gradient-to-br from-orange-50 to-red-50 dark:from-orange-950/30 dark:to-red-950/30 overflow-hidden">
            {/* Background fire effect */}
            {isOnFire && (
                <div className="absolute inset-0 opacity-20">
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-gradient-to-t from-orange-500 to-transparent blur-2xl animate-pulse" />
                </div>
            )}

            {/* Fire icon with animation */}
            <div className={`relative ${isOnFire ? "animate-wiggle" : ""}`}>
                <Flame className={`w-12 h-12 ${isOnFire ? "text-orange-500" : "text-orange-300"}`} />
                {isOnFire && (
                    <Flame className="absolute inset-0 w-12 h-12 text-yellow-400 animate-pulse opacity-50" />
                )}
            </div>

            {/* Counter */}
            <div className="relative">
                <div className="flex items-baseline gap-1">
                    <span className={`text-4xl font-bold ${isOnFire ? "text-orange-600 dark:text-orange-400" : "text-gray-700 dark:text-gray-300"}`}>
                        {count}
                    </span>
                    {isOnFire && <Sparkles className="w-5 h-5 text-yellow-500 animate-bounce-gentle" />}
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{label}</p>
                {record > 0 && (
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        Record: {record} days 🏆
                    </p>
                )}
            </div>
        </div>
    );
}

/**
 * 📊 XP Progress Bar Component
 * Shows level progress with animated fill
 */
export function XPProgressBar({ 
    currentXP = 0, 
    requiredXP = 1000, 
    level = 1,
    title = "Novice"
}) {
    const { currentColors } = useTheme();
    const progress = Math.min((currentXP / requiredXP) * 100, 100);

    const levelTitles = {
        1: { title: "Novice", icon: Star },
        2: { title: "Apprentice", icon: Target },
        3: { title: "Skilled", icon: TrendingUp },
        4: { title: "Expert", icon: Zap },
        5: { title: "Master", icon: Trophy },
        6: { title: "Champion", icon: Crown },
        7: { title: "Legend", icon: Rocket },
    };

    const currentLevel = levelTitles[level] || levelTitles[1];
    const LevelIcon = currentLevel.icon;

    return (
        <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-950/30 dark:to-purple-950/30">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-xl bg-gradient-to-br ${currentColors?.gradient || "from-blue-500 to-purple-500"}`}>
                        <LevelIcon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <p className="font-semibold text-gray-900 dark:text-white">Level {level}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{currentLevel.title}</p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                        {currentXP.toLocaleString()} XP
                    </p>
                    <p className="text-[10px] text-gray-400">
                        {(requiredXP - currentXP).toLocaleString()} to next level
                    </p>
                </div>
            </div>

            {/* Progress bar */}
            <div className="relative h-3 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div 
                    className={`absolute inset-y-0 left-0 bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-purple-500"} rounded-full transition-all duration-500`}
                    style={{ width: `${progress}%` }}
                >
                    {/* Shimmer effect */}
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer" />
                </div>
            </div>

            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">
                {progress.toFixed(1)}% to Level {level + 1}
            </p>
        </div>
    );
}

/**
 * 🎯 Daily Goals Widget
 * Shows daily task goals with progress
 */
export function DailyGoalsWidget({ goals = [] }) {
    const { currentColors } = useTheme();
    const completedCount = goals.filter(g => g.completed).length;
    const totalCount = goals.length;
    const allCompleted = completedCount === totalCount && totalCount > 0;

    return (
        <div className={`p-4 rounded-2xl transition-all duration-300 ${
            allCompleted 
                ? "bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30" 
                : "bg-white dark:bg-slate-800/50"
        }`}>
            <div className="flex items-center justify-between mb-4">
                <h4 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <Target className="w-5 h-5 text-blue-500" />
                    Daily Goals
                </h4>
                <span className={`text-sm font-bold ${allCompleted ? "text-green-600" : "text-gray-500"}`}>
                    {completedCount}/{totalCount}
                </span>
            </div>

            <div className="space-y-3">
                {goals.map((goal, index) => (
                    <div 
                        key={index}
                        className={`flex items-center gap-3 p-2 rounded-lg transition-all duration-300 ${
                            goal.completed 
                                ? "bg-green-100/50 dark:bg-green-900/20" 
                                : "bg-gray-50 dark:bg-gray-700/30"
                        }`}
                    >
                        <div className={`
                            w-6 h-6 rounded-full flex items-center justify-center
                            ${goal.completed 
                                ? "bg-green-500 text-white" 
                                : "border-2 border-gray-300 dark:border-gray-600"
                            }
                        `}>
                            {goal.completed && <CheckCircle className="w-4 h-4" />}
                        </div>
                        <span className={`text-sm flex-1 ${goal.completed ? "line-through text-gray-400" : "text-gray-700 dark:text-gray-300"}`}>
                            {goal.title}
                        </span>
                        {goal.xp && (
                            <span className={`text-xs font-medium ${goal.completed ? "text-green-600" : "text-gray-400"}`}>
                                +{goal.xp} XP
                            </span>
                        )}
                    </div>
                ))}
            </div>

            {allCompleted && (
                <div className="mt-4 p-3 bg-green-100 dark:bg-green-900/30 rounded-xl text-center">
                    <p className="text-green-700 dark:text-green-400 font-semibold flex items-center justify-center gap-2">
                        <Trophy className="w-5 h-5" />
                        All goals completed! 🎉
                    </p>
                </div>
            )}
        </div>
    );
}

/**
 * 👤 Animated Avatar Ring
 * Shows user status with animated ring
 */
export function AnimatedAvatarRing({ 
    src, 
    name, 
    status = "online",
    size = "md",
    showStatus = true 
}) {
    const { currentColors } = useTheme();

    const sizes = {
        sm: "w-10 h-10",
        md: "w-16 h-16",
        lg: "w-24 h-24",
        xl: "w-32 h-32",
    };

    const statusColors = {
        online: "bg-green-500",
        away: "bg-yellow-500",
        busy: "bg-red-500",
        offline: "bg-gray-400",
    };

    const initials = name?.split(" ").map(n => n[0]).join("").toUpperCase() || "?";

    return (
        <div className="relative inline-block">
            {/* Animated ring */}
            <div className={`
                absolute inset-0 rounded-full
                bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-purple-500"}
                ${status === "online" ? "animate-spin-slow" : ""}
            `} style={{ padding: "3px" }}>
                <div className="w-full h-full rounded-full bg-white dark:bg-slate-900" />
            </div>

            {/* Avatar */}
            <div className={`relative ${sizes[size]} rounded-full overflow-hidden border-4 border-white dark:border-slate-900`}>
                {src ? (
                    <img src={src} alt={name} className="w-full h-full object-cover" />
                ) : (
                    <div className={`w-full h-full bg-gradient-to-br ${currentColors?.gradient || "from-blue-500 to-purple-500"} flex items-center justify-center`}>
                        <span className="text-white font-bold text-lg">{initials}</span>
                    </div>
                )}
            </div>

            {/* Status indicator */}
            {showStatus && (
                <div className={`
                    absolute bottom-0 right-0 w-4 h-4 rounded-full
                    ${statusColors[status]}
                    border-2 border-white dark:border-slate-900
                    ${status === "online" ? "animate-pulse" : ""}
                `} />
            )}
        </div>
    );
}

// Export all components
export default {
    ConfettiCelebration,
    AchievementBadge,
    StreakCounter,
    XPProgressBar,
    DailyGoalsWidget,
    AnimatedAvatarRing,
};

