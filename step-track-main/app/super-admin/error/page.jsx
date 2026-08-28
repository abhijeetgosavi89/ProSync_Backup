"use client";

import React, { useState } from "react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import ErrorSynopsis from "@/app/employee/components/ErrorSynopsis";
import ReadOnlyErrorList from "@/app/employee/components/ReadOnlyErrorList";
import { ListChecks, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

function AdminErrorPage() {
  const [activeTab, setActiveTab] = useState("list"); // 'list' | 'synopsis'

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-[1400px] mx-auto">
      {/* Top View Selector */}
      <div className="flex gap-1 p-1 bg-gray-100/80 dark:bg-gray-800/60 rounded-xl w-fit border border-gray-200/60 dark:border-gray-700/50">
        <button
          type="button"
          onClick={() => setActiveTab("list")}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200",
            activeTab === "list"
              ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm border border-gray-200/60 dark:border-gray-700"
              : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
          )}
        >
          <ListChecks className={cn("w-4 h-4", activeTab === "list" ? "text-rose-500" : "")} />
          Error List
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("synopsis")}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200",
            activeTab === "synopsis"
              ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm border border-gray-200/60 dark:border-gray-700"
              : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
          )}
        >
          <BarChart3 className={cn("w-4 h-4", activeTab === "synopsis" ? "text-rose-500" : "")} />
          Error Synopsis
        </button>
      </div>

      {activeTab === "list" ? <ReadOnlyErrorList /> : <ErrorSynopsis />}
    </div>
  );
}

export default isAuth(AdminErrorPage, ["admin", "Super", "Super Developer", "Admin", "super"]);
