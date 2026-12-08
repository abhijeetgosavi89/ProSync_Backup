"use client";
import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import useUiPrefs from "@/app/hooks/useUiPrefs";
import { getReportIncludeIT, setReportIncludeIT } from "@/app/assets/apicall";
import { Card, CardBody } from "@heroui/react";
import MasterDataReport from "./components/MasterDataReport"; // Import new component
import CustomReports from "./components/CustomReports"; // Import CustomReports
import {
  User,
  Calendar,
  ClipboardList,
  UserPlus,
  Code,
  GraduationCap,
  BarChart3,
  Sparkles,
  FileSpreadsheet, // Import icon
  ClipboardCheck,
  Boxes,
  Scale,
  Timer
} from "lucide-react";

// Import report components
import Reports from "./components/Reports";
import TaskReport from "./components/TaskReport";
import AdvancedReports from "./components/AdvancedReports";
import TaskExtractionReport from "./components/TaskExtractionReport"; // Import new extraction component
import DailySchedulingReport from "./components/DailySchedulingReport";
import ReviewFormReport from "./components/ReviewFormReport";
import MaterialUsageReport from "@/app/components/materials/MaterialUsageReport";
import EstimateVsActualReport from "./components/qb/EstimateVsActualReport";
import ClientSlaReport from "./components/qb/ClientSlaReport";



// Placeholder components for other report types
const AttendanceReport = () => (
  <Card className="w-full">
    <CardBody className="p-6">
      <div className="text-center py-12">
        <Calendar className="mx-auto h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Attendance Report
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          Track employee attendance, leaves, and working hours
        </p>
        <div className="text-sm text-gray-500">
          API: <code className="bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
            GET /report/attendance
          </code>
        </div>
      </div>
    </CardBody>
  </Card>
);


const HiringReport = () => (
  <Card className="w-full">
    <CardBody className="p-6">
      <div className="text-center py-12">
        <UserPlus className="mx-auto h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Hiring Report
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          Recruitment statistics, hiring trends, and department growth
        </p>
        <div className="text-sm text-gray-500">
          API: <code className="bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
            GET /report/hiring
          </code>
        </div>
      </div>
    </CardBody>
  </Card>
);

const DevelopmentTaskReport = () => (
  <Card className="w-full">
    <CardBody className="p-6">
      <div className="text-center py-12">
        <Code className="mx-auto h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Development Task Report
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          Development project progress, code quality, and delivery metrics
        </p>
        <div className="text-sm text-gray-500">
          API: <code className="bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
            GET /report/development-tasks
          </code>
        </div>
      </div>
    </CardBody>
  </Card>
);

const TrainingTaskReport = () => (
  <Card className="w-full">
    <CardBody className="p-6">
      <div className="text-center py-12">
        <GraduationCap className="mx-auto h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Training Task Report
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          Training progress, skill development, and learning outcomes
        </p>
        <div className="text-sm text-gray-500">
          API: <code className="bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
            GET /report/training-tasks
          </code>
        </div>
      </div>
    </CardBody>
  </Card>
);

const SystemUsageReport = () => (
  <Card className="w-full">
    <CardBody className="p-6">
      <div className="text-center py-12">
        <BarChart3 className="mx-auto h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          System Usage Report
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          Platform usage analytics, user activity, and system performance
        </p>
        <div className="text-sm text-gray-500">
          API: <code className="bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
            GET /report/system-usage
          </code>
        </div>
      </div>
    </CardBody>
  </Card>
);

function Page() {
  const [selectedTab, setSelectedTab] = useState("daily-scheduling");
  // "Include IT work" — reports leave IT tasks out unless this is on. Saved on the user's account.
  const [reportPrefs, setReportPrefs, { loaded: prefsLoaded }] = useUiPrefs("reports", { includeIT: false });
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // before mount use "off" (same as the server render); then this browser's copy, then the account's
  const includeIT = prefsLoaded ? !!reportPrefs.includeIT : mounted ? getReportIncludeIT() : false;
  // keep the request flag in step with the saved choice before the reports below fetch
  if (prefsLoaded && getReportIncludeIT() !== includeIT) setReportIncludeIT(includeIT);
  const toggleIncludeIT = (on) => {
    setReportIncludeIT(on);
    setReportPrefs({ includeIT: on });
    queryClient.invalidateQueries();
  };


  const reportTabs = [
    {
      key: "daily-scheduling",
      title: "Daily Scheduling",
      shortTitle: "Scheduling",
      icon: <Calendar className="w-4 h-4" />,
      component: <DailySchedulingReport />,
      description: "Generate and export daily, weekly, monthly, or custom Daily Scheduling reports with capacity trends and analytics"
    },
    {
      key: "advanced-report",
      title: "Advanced Analytics",
      shortTitle: "Analytics",
      icon: <Sparkles className="w-4 h-4" />,
      component: <AdvancedReports />,
      description: "Comprehensive AI-powered analytics with PDF export"
    },

    {
      key: "task-extraction",
      title: "Task Extraction",
      shortTitle: "Extraction",
      icon: <FileSpreadsheet className="w-4 h-4" />,
      component: <TaskExtractionReport />,
      description: "Download detailed multi-sheet Excel reports based on date range"
    },
    {
      key: "qb-estimate-vs-actual",
      title: "Estimate vs Actual",
      shortTitle: "Est vs Act",
      icon: <Scale className="w-4 h-4" />,
      component: <EstimateVsActualReport />,
      description: "QuickBase estimated hours vs hours booked in ProSync, by task type, scope, order type, coordinator and employee"
    },
    {
      key: "qb-client-sla",
      title: "Client SLA",
      shortTitle: "SLA",
      icon: <Timer className="w-4 h-4" />,
      component: <ClientSlaReport />,
      description: "Thermal on-time %, turnaround, corrections rate and first-time-right from QuickBase-linked tasks"
    },
    {
      key: "qc-review-forms",
      title: "QC Review Forms",
      shortTitle: "QC Reviews",
      icon: <ClipboardCheck className="w-4 h-4" />,
      component: <ReviewFormReport />,
      description: "Tasks and their 2nd QC – Rework Cause Verification forms, exported to Excel for a date range"
    },
    {
      key: "material-usage",
      title: "Material Usage",
      shortTitle: "Materials",
      icon: <Boxes className="w-4 h-4" />,
      component: <MaterialUsageReport />,
      description: "Which @material tags appear most in tasks, by client and month"
    },
    {
      key: "custom-reports",
      title: "Custom Reports",
      shortTitle: "Custom",
      icon: <FileSpreadsheet className="w-4 h-4" />,
      component: <CustomReports />,
      description: "Generate detailed custom Excel reports"
    },
    {
      key: "user-report",
      title: "Employee Report",
      shortTitle: "Employee",
      icon: <User className="w-4 h-4" />,
      component: <Reports />,
      description: "Individual employee task performance and analytics"
    },
    {
      key: "task-report",
      title: "Organization Report",
      shortTitle: "Organization",
      icon: <ClipboardList className="w-4 h-4" />,
      component: <TaskReport />,
      description: "Overall organization task statistics and project progress"
    },
    // {
    //   key: "hiring-report",
    //   title: "Hiring Report",
    //   shortTitle: "Hiring",
    //   icon: <UserPlus className="w-4 h-4" />,
    //   component: <HiringReport />,
    //   description: "Recruitment and hiring analytics"
    // },
    // {
    //   key: "development-task-report",
    //   title: "Development Tasks",
    //   shortTitle: "Dev Tasks",
    //   icon: <Code className="w-4 h-4" />,
    //   component: <DevelopmentTaskReport />,
    //   description: "Development project tracking"
    // },
    // {
    //   key: "training-task-report",
    //   title: "Training Tasks",
    //   shortTitle: "Training",
    //   icon: <GraduationCap className="w-4 h-4" />,
    //   component: <TrainingTaskReport />,
    //   description: "Training and learning progress"
    // },
    // {
    //   key: "system-usage-report",
    //   title: "System Usage",
    //   shortTitle: "System",
    //   icon: <BarChart3 className="w-4 h-4" />,
    //   component: <SystemUsageReport />,
    //   description: "Platform usage and performance analytics"
    // }
  ];

  // Get current tab component
  const getCurrentComponent = () => {
    const currentTab = reportTabs.find(tab => tab.key === selectedTab);
    return currentTab ? currentTab.component : <Reports />;
  };

  return (
    <div className="flex flex-col w-full min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 shadow-sm border-b">
        <div className="px-4 sm:px-6 py-4 sm:py-6">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
            Reports Dashboard
          </h1>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400">
              Comprehensive analytics and reporting across all business functions
            </p>
            <label
              className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300"
              title="IT department tasks are left out of report numbers unless this is on"
            >
              <Switch checked={includeIT} onCheckedChange={toggleIncludeIT} />
              Include IT work
            </label>
          </div>
        </div>
      </div>

      {/* Custom Tab Navigation */}
      <div className="bg-white dark:bg-gray-800 border-b">
        <div className="px-4 sm:px-6">
          <div className="flex overflow-x-auto scrollbar-hide">
            <div className="flex space-x-1 min-w-full">
              {reportTabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setSelectedTab(tab.key)}
                  className={`
                    flex items-center space-x-2 px-3 sm:px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap
                    ${selectedTab === tab.key
                      ? 'border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
                    }
                  `}
                >
                  {tab.icon}
                  <span className="sm:hidden">{tab.shortTitle}</span>
                  <span className="hidden sm:inline">{tab.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 sm:p-6">
        <React.Fragment key={includeIT ? "with-it" : "no-it"}>{getCurrentComponent()}</React.Fragment>
      </div>
    </div>
  );
}

export default Page;
