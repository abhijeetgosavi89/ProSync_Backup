"use client";

import React from "react";
import { useTheme } from "./ThemeProvider";

const ThemeToggle = ({ className = "" }) => {
    const { theme, toggleTheme } = useTheme();
    const isDark = theme === "dark";

    return (
        <button
            onClick={toggleTheme}
            className={`
        relative w-14 h-7 rounded-full p-1 
        transition-all duration-300 ease-in-out
        focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2
        ${isDark
                    ? "bg-indigo-600 shadow-lg shadow-indigo-500/30"
                    : "bg-gray-200 shadow-inner"}
        ${className}
      `}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
            {/* Toggle Circle */}
            <span
                className={`
          absolute top-1 w-5 h-5 rounded-full
          transition-all duration-300 ease-in-out
          flex items-center justify-center
          ${isDark
                        ? "translate-x-7 bg-gray-900"
                        : "translate-x-0 bg-white"}
          shadow-md
        `}
            >
                {/* Sun Icon */}
                <svg
                    className={`
            w-3 h-3 text-yellow-500
            transition-all duration-300
            ${isDark ? "opacity-0 rotate-90 scale-50" : "opacity-100 rotate-0 scale-100"}
          `}
                    fill="currentColor"
                    viewBox="0 0 20 20"
                >
                    <path
                        fillRule="evenodd"
                        d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                        clipRule="evenodd"
                    />
                </svg>

                {/* Moon Icon */}
                <svg
                    className={`
            absolute w-3 h-3 text-indigo-200
            transition-all duration-300
            ${isDark ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-50"}
          `}
                    fill="currentColor"
                    viewBox="0 0 20 20"
                >
                    <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                </svg>
            </span>

            {/* Stars Animation (Dark Mode) */}
            <span
                className={`
          absolute top-1.5 left-1.5 w-1 h-1 rounded-full bg-white
          transition-all duration-500
          ${isDark ? "opacity-100 scale-100" : "opacity-0 scale-0"}
        `}
                style={{ transitionDelay: "100ms" }}
            />
            <span
                className={`
          absolute top-3 left-3 w-0.5 h-0.5 rounded-full bg-white
          transition-all duration-500
          ${isDark ? "opacity-70 scale-100" : "opacity-0 scale-0"}
        `}
                style={{ transitionDelay: "200ms" }}
            />
        </button>
    );
};

export default ThemeToggle;
