"use client";
import React from "react";
import BiometricLogSheetTab from "../components/BiometricLogSheetTab";

export default function LogSheetPage() {
    return (
        <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-h-[calc(100vh-64px)] overflow-hidden">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">
                    Biometric Log Sheet
                </h1>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                    View detailed biometric punch logs and task hours comparison.
                </p>
            </div>
            
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 h-full overflow-hidden flex flex-col">
                <BiometricLogSheetTab />
            </div>
        </div>
    );
}
