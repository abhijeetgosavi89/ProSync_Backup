"use client";

import React from "react";
import { Card, CardBody } from "@heroui/react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";

/**
 * Presentational cards for the employee dashboard.
 *
 * StatCard previously lived inside the DashBoard component body. A component
 * declared inside another component gets a NEW function identity on every
 * render, so React unmounts and remounts the entire subtree each time — losing
 * DOM state and re-running effects. At module scope (plus React.memo) the
 * dashboard re-renders these instead of re-mounting them.
 */
export const StatCard = React.memo(function StatCard({
  title,
  value,
  icon: Icon,
  color,
  trend,
  subtitle,
  iconColor,
}) {
  // Read the palette directly rather than closing over the parent's copy.
  const { currentColors } = useTheme();

  return (
    <Card
      className={`${color} border-none shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 overflow-hidden relative`}
    >
      {/* Decorative gradient line at top */}
      <div
        className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-purple-500"}`}
      />
      <CardBody className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              {title}
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <p className="text-3xl font-bold text-gray-900 dark:text-white">{value || 0}</p>
              {trend !== undefined && trend !== null && (
                <span
                  className={`inline-flex items-center text-xs font-medium px-1.5 py-0.5 rounded-full ${
                    trend > 0
                      ? "text-green-700 bg-green-100 dark:text-green-400 dark:bg-green-900/30"
                      : trend < 0
                        ? "text-red-700 bg-red-100 dark:text-red-400 dark:bg-red-900/30"
                        : "text-gray-700 bg-gray-100 dark:text-gray-400 dark:bg-gray-800"
                  }`}
                >
                  {trend > 0 ? (
                    <TrendingUp className="h-3 w-3 mr-0.5" />
                  ) : trend < 0 ? (
                    <TrendingDown className="h-3 w-3 mr-0.5" />
                  ) : null}
                  {Math.abs(trend)}%
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{subtitle}</p>
            )}
          </div>
          <div className={`p-3 rounded-xl ${iconColor || "bg-gray-100 dark:bg-gray-800"}`}>
            <Icon className="h-6 w-6 text-gray-700 dark:text-gray-300" />
          </div>
        </div>
      </CardBody>
    </Card>
  );
});
