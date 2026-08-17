"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

// Global cache invalidation tracker
let cacheVersion = 0;

/**
 * Hook to fetch and cache calculation settings for use across components
 * Provides settings as a key-value map for easy lookup
 */
export function useCalculationSettings() {
    const user = useSelector((state) => state.user.user);
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const lastCacheVersion = useRef(cacheVersion);

    // Fetch settings map on mount or when cache is invalidated
    const fetchSettings = useCallback(async (forceRefresh = false) => {
        if (!user?.token) {
            setLoading(false);
            return;
        }

        try {
            setLoading(true);

            // Check if cache was invalidated since last fetch
            const cacheInvalidated = lastCacheVersion.current !== cacheVersion;

            // Try to get from localStorage first (unless force refresh)
            if (!forceRefresh && !cacheInvalidated) {
                const cached = localStorage.getItem("calculation-settings-cache");
                const cacheTime = localStorage.getItem("calculation-settings-cache-time");
                const now = Date.now();

                // Use cache if less than 5 minutes old
                if (cached && cacheTime && now - parseInt(cacheTime) < 5 * 60 * 1000) {
                    setSettings(JSON.parse(cached));
                    setLoading(false);
                    return;
                }
            }

            // Update our tracked version
            lastCacheVersion.current = cacheVersion;

            // Fetch fresh data
            console.log("📡 Fetching fresh calculation settings from API...");
            const response = await GetCall("calculation-settings/map", {}, user.token);
            if (response?.status === 200 && response.data?.data) {
                setSettings(response.data.data);
                // Cache for 5 minutes
                const now = Date.now();
                localStorage.setItem("calculation-settings-cache", JSON.stringify(response.data.data));
                localStorage.setItem("calculation-settings-cache-time", now.toString());
                console.log("✅ Calculation settings loaded and cached");
            }
        } catch (err) {
            console.error("Error fetching calculation settings:", err);
            setError(err);
            // Fall back to defaults
            setSettings(getDefaultSettings());
        } finally {
            setLoading(false);
        }
    }, [user?.token]);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    // Check for cache invalidation when cacheVersion changes
    useEffect(() => {
        if (lastCacheVersion.current !== cacheVersion) {
            console.log("🔄 Cache invalidation detected, refetching...");
            fetchSettings(true);
        }
    }, [fetchSettings]);

    // Refresh settings (call after saving changes)
    const refresh = useCallback(() => {
        cacheVersion++;
        localStorage.removeItem("calculation-settings-cache");
        localStorage.removeItem("calculation-settings-cache-time");
        fetchSettings(true);
    }, [fetchSettings]);

    // Get single setting value with fallback
    const getSetting = useCallback(
        (key, defaultValue) => {
            if (!settings) return defaultValue;
            return settings[key] !== undefined ? settings[key] : defaultValue;
        },
        [settings]
    );

    // Memoized calculation config objects
    const healthConfig = useMemo(() => ({
        overduePerTask: getSetting("health_overdue_penalty_per_task", 5),
        overdueMax: getSetting("health_overdue_penalty_max", 30),
        errorThreshold: getSetting("health_error_threshold", 10),
        errorPenalty: getSetting("health_error_penalty", 10),
        lowCompletionThreshold: getSetting("health_low_completion_threshold", 50),
        lowCompletionPenalty: getSetting("health_low_completion_penalty", 15),
    }), [getSetting]);

    const qualityHubConfig = useMemo(() => ({
        lowQCThreshold: getSetting("quality_low_qc_threshold", 5),
        lowQCPenalty: getSetting("quality_low_qc_penalty", 15),
        highQCThreshold: getSetting("quality_high_qc_threshold", 30),
        highQCPenalty: getSetting("quality_high_qc_penalty", 10),
        errorRateMultiplier: getSetting("quality_error_rate_multiplier", 2),
        errorCountMultiplier: getSetting("quality_error_count_multiplier", 2),
        errorCountMaxPenalty: getSetting("quality_error_count_max_penalty", 30),
    }), [getSetting]);

    const employeeConfig = useMemo(() => ({
        lowQCThreshold: getSetting("emp_low_qc_threshold", 5),
        minHoursForQCCheck: getSetting("emp_min_hours_for_qc_check", 10),
        lowQCPenalty: getSetting("emp_low_qc_penalty", 10),
        errorRateMultiplier: getSetting("emp_error_rate_multiplier", 3),
        errorCountMultiplier: getSetting("emp_error_count_multiplier", 5),
        goodPerformanceMinTasks: getSetting("emp_good_performance_min_tasks", 5),
        goodPerformanceBonus: getSetting("emp_good_performance_bonus", 10),
    }), [getSetting]);

    const efficiencyConfig = useMemo(() => ({
        overworkThreshold: getSetting("eff_overwork_threshold", 9),
        overworkPenalty: getSetting("eff_overwork_penalty", 20),
        lowQCThreshold: getSetting("eff_low_qc_threshold", 15),
        lowQCPenalty: getSetting("eff_low_qc_penalty", 15),
        overduePenalty: getSetting("eff_overdue_penalty", 30),
        errorDensityThreshold: getSetting("eff_error_density_threshold", 0.5),
        errorDensityPenalty: getSetting("eff_error_density_penalty", 15),
        noTeamPenalty: getSetting("eff_no_team_penalty", 20),
    }), [getSetting]);

    const taskQualityConfig = useMemo(() => ({
        errorPenaltyMultiplier: getSetting("tq_error_penalty_multiplier", 20),
        errorPenaltyMax: getSetting("tq_error_penalty_max", 40),
        qcBonusMultiplier: getSetting("tq_qc_bonus_multiplier", 0.5),
        qcBonusMax: getSetting("tq_qc_bonus_max", 25),
    }), [getSetting]);

    const riskConfig = useMemo(() => ({
        overduePoints: getSetting("risk_overdue_points", 30),
        dueSoonDays: getSetting("risk_due_soon_days", 2),
        dueSoonPoints: getSetting("risk_due_soon_points", 20),
        errorMultiplier: getSetting("risk_error_multiplier", 10),
        overworkThreshold: getSetting("risk_overwork_threshold", 8),
        overworkPoints: getSetting("risk_overwork_points", 15),
        overtimeThreshold: getSetting("risk_overtime_threshold", 5),
        overtimePoints: getSetting("risk_overtime_points", 10),
    }), [getSetting]);

    const gradesConfig = useMemo(() => ({
        healthGrades: getSetting("grade_health_thresholds", { A: 80, B: 60, C: 40, D: 0 }),
        qualityGrades: getSetting("grade_quality_thresholds", { "A+": 90, A: 80, B: 70, C: 60, D: 50, F: 0 }),
    }), [getSetting]);

    const thresholdsConfig = useMemo(() => ({
        qcRatioLow: getSetting("qc_ratio_low_threshold", 15),
        qcRatioMedium: getSetting("qc_ratio_medium_threshold", 25),
        behindScheduleBuffer: getSetting("behind_schedule_buffer", 20),
        overworkWarning: getSetting("overwork_warning_threshold", 9),
    }), [getSetting]);

    return {
        settings,
        loading,
        error,
        refresh,
        getSetting,
        // Category configs
        healthConfig,
        qualityHubConfig,
        employeeConfig,
        efficiencyConfig,
        taskQualityConfig,
        riskConfig,
        gradesConfig,
        thresholdsConfig,
    };
}

// Default settings fallback
function getDefaultSettings() {
    return {
        // Health Score
        health_overdue_penalty_per_task: 5,
        health_overdue_penalty_max: 30,
        health_error_threshold: 10,
        health_error_penalty: 10,
        health_low_completion_threshold: 50,
        health_low_completion_penalty: 15,
        // Quality Hub
        quality_low_qc_threshold: 5,
        quality_low_qc_penalty: 15,
        quality_high_qc_threshold: 30,
        quality_high_qc_penalty: 10,
        quality_error_rate_multiplier: 2,
        quality_error_count_multiplier: 2,
        quality_error_count_max_penalty: 30,
        // Employee Score
        emp_low_qc_threshold: 5,
        emp_min_hours_for_qc_check: 10,
        emp_low_qc_penalty: 10,
        emp_error_rate_multiplier: 3,
        emp_error_count_multiplier: 5,
        emp_good_performance_min_tasks: 5,
        emp_good_performance_bonus: 10,
        // Efficiency
        eff_overwork_threshold: 9,
        eff_overwork_penalty: 20,
        eff_low_qc_threshold: 15,
        eff_low_qc_penalty: 15,
        eff_overdue_penalty: 30,
        eff_error_density_threshold: 0.5,
        eff_error_density_penalty: 15,
        eff_no_team_penalty: 20,
        // Task Quality
        tq_error_penalty_multiplier: 20,
        tq_error_penalty_max: 40,
        tq_qc_bonus_multiplier: 0.5,
        tq_qc_bonus_max: 25,
        // Risk
        risk_overdue_points: 30,
        risk_due_soon_days: 2,
        risk_due_soon_points: 20,
        risk_error_multiplier: 10,
        risk_overwork_threshold: 8,
        risk_overwork_points: 15,
        risk_overtime_threshold: 5,
        risk_overtime_points: 10,
        // Grades
        grade_health_thresholds: { A: 80, B: 60, C: 40, D: 0 },
        grade_quality_thresholds: { "A+": 90, A: 80, B: 70, C: 60, D: 50, F: 0 },
        // Thresholds
        qc_ratio_low_threshold: 15,
        qc_ratio_medium_threshold: 25,
        behind_schedule_buffer: 20,
        overwork_warning_threshold: 9,
        // Features
        enable_points_and_badges: false,
    };
}

export default useCalculationSettings;

// Export utility to clear cache from anywhere (e.g., after saving settings)
// This increments cacheVersion so any mounted hooks will detect the change and refetch
export function clearCalculationSettingsCache() {
    if (typeof window !== 'undefined') {
        cacheVersion++;  // Increment to signal cache invalidation to all hooks
        localStorage.removeItem("calculation-settings-cache");
        localStorage.removeItem("calculation-settings-cache-time");
        console.log("🔄 Calculation settings cache cleared (version:", cacheVersion, ")");
    }
}
