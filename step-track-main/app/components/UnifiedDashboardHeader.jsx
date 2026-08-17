"use client";

import React from "react";
import { Button } from "@heroui/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { 
  RefreshCw, Calendar, Sparkles, Activity, AlertCircle, MessageSquare 
} from "lucide-react";
import { format } from "date-fns";
import Link from "next/link";
import NotificationCenter from "@/app/components/NotificationCenter";
import { useTheme } from "@/app/components/ThemeProvider";

export default function UnifiedDashboardHeader({ 
  user, 
  taskStats = {}, 
  dateFilter, 
  setDateFilter, 
  customDateRange, 
  setCustomDateRange, 
  handleRefresh, 
  loading 
}) {
  const { currentColors } = useTheme();
  const [popoverOpen, setPopoverOpen] = React.useState(false);

  const startDateVal = customDateRange?.start || customDateRange?.from;
  const endDateVal = customDateRange?.end || customDateRange?.to;

  const [tempRange, setTempRange] = React.useState({
    from: startDateVal ? new Date(startDateVal) : undefined,
    to: endDateVal ? new Date(endDateVal) : undefined,
  });

  // Sync tempRange ONLY when popover opens
  React.useEffect(() => {
    if (popoverOpen) {
      const s = customDateRange?.start || customDateRange?.from;
      const e = customDateRange?.end || customDateRange?.to;
      setTempRange({
        from: s ? new Date(s) : undefined,
        to: e ? new Date(e) : undefined,
      });
    }
  }, [popoverOpen]);

  const handleApplyCustomRange = (rangeToApply = tempRange) => {
    if (!rangeToApply?.from) return;
    const start = rangeToApply.from;
    const end = rangeToApply.to || rangeToApply.from;
    setCustomDateRange({
      start,
      end,
      from: start,
      to: end,
    });
    setPopoverOpen(false);
  };

  return (
    <div className={`bg-gradient-to-r ${currentColors?.headerGradient || "from-blue-600 to-purple-600"} rounded-2xl p-6 text-white relative overflow-hidden shadow-xl border border-white/10`}>
      <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/4 blur-xl" />
      <div className="absolute bottom-0 left-0 w-32 h-32 bg-white/10 rounded-full translate-y-1/2 -translate-x-1/4 blur-lg" />
      
      <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-3xl animate-bounce-slow">{currentColors?.emoji || "👋"}</span>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Welcome back, {user?.firstName}!</h1>
              <p className="text-white/80 text-sm md:text-base mt-1 flex items-center gap-2">
                <Sparkles size={14} className="text-amber-300" />
                Real-time operational intelligence for your workspace
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-4 mt-4">
             <div className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full border border-white/10 backdrop-blur-sm">
                <Activity size={14} className="text-green-300" />
                <span className="text-xs font-medium">{taskStats.inProgressTasks || taskStats.totalInProgress || 0} Active Tasks</span>
             </div>
             <div className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full border border-white/10 backdrop-blur-sm">
                <AlertCircle size={14} className="text-red-300" />
                <span className="text-xs font-medium">{taskStats.overdueTasks || taskStats.overdue || 0} Overdue</span>
             </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
            <PopoverTrigger asChild>
              <Button variant="flat" className="bg-white/15 hover:bg-white/25 text-white border border-white/20 h-10 min-w-[160px]">
                <Calendar className="mr-2 h-4 w-4" />
                {dateFilter === 'custom' && startDateVal ? (
                  <span className="truncate">
                    {format(new Date(startDateVal), "MMM d")}
                    {endDateVal ? ` - ${format(new Date(endDateVal), "MMM d")}` : ""}
                  </span>
                ) : (
                  <span>
                    {dateFilter === 'month' && "This Month"}
                    {dateFilter === 'quarter' && "Last Quarter"}
                    {dateFilter === 'year' && "This Year"}
                    {dateFilter === 'all' && "All Time"}
                    {dateFilter === 'day' && "Today"}
                    {dateFilter === 'week' && "This Week"}
                    {!['month', 'quarter', 'year', 'all', 'day', 'week', 'custom'].includes(dateFilter) && "Select Period"}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <div className="flex flex-col sm:flex-row">
                <div className="flex flex-col gap-1 p-2 border-r border-default-200 min-w-[140px]">
                  {[
                    { label: 'Today', value: 'day' },
                    { label: 'This Week', value: 'week' },
                    { label: 'This Month', value: 'month' },
                    { label: 'Last Quarter', value: 'quarter' },
                    { label: 'This Year', value: 'year' },
                    { label: 'All Time', value: 'all' },
                    { label: 'Custom Range', value: 'custom' }
                  ].map((opt) => (
                    <Button
                      key={opt.value}
                      variant={dateFilter === opt.value ? "flat" : "light"}
                      color={dateFilter === opt.value ? "primary" : "default"}
                      className="justify-start text-xs h-8"
                      onPress={() => {
                        setDateFilter(opt.value);
                        if (opt.value !== 'custom') {
                          setPopoverOpen(false);
                        }
                      }}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
                {dateFilter === 'custom' && (
                  <div className="p-3 flex flex-col items-center gap-2 max-w-[310px]">
                    {/* Start & End Date Selection Badges */}
                    <div className="flex items-center justify-between gap-2 w-full p-2 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 text-xs">
                      <div className={`flex-1 p-1.5 rounded text-center border ${tempRange?.from ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-bold' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-400'}`}>
                        <span className="text-[9px] block text-gray-500 uppercase tracking-wider font-semibold">Start Date</span>
                        <span className="truncate block">{tempRange?.from ? format(tempRange.from, "MMM d, yyyy") : "Select Date"}</span>
                      </div>
                      <span className="text-gray-400 font-bold">→</span>
                      <div className={`flex-1 p-1.5 rounded text-center border ${tempRange?.to ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-bold' : tempRange?.from ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 font-bold animate-pulse' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-400'}`}>
                        <span className="text-[9px] block text-gray-500 uppercase tracking-wider font-semibold">End Date</span>
                        <span className="truncate block">{tempRange?.to ? format(tempRange.to, "MMM d, yyyy") : tempRange?.from ? "Pick 2nd Date..." : "Select Date"}</span>
                      </div>
                    </div>

                    <CalendarComponent
                      mode="range"
                      min={1}
                      selected={tempRange?.from ? tempRange : undefined}
                      onSelect={(range) => {
                        const newRange = range || { from: undefined, to: undefined };
                        setTempRange(newRange);
                        if (newRange.from && newRange.to) {
                          handleApplyCustomRange(newRange);
                        }
                      }}
                      numberOfMonths={1}
                    />

                    <div className="w-full flex flex-col items-center gap-1.5 pt-2 border-t border-gray-100 dark:border-gray-800">
                      <p className="text-[11px] text-gray-600 dark:text-gray-300 text-center font-medium">
                        {!tempRange?.from 
                          ? "1️⃣ Click your Start Date on calendar" 
                          : !tempRange?.to 
                            ? "2️⃣ Now click your End Date on calendar" 
                            : `Selected: ${format(tempRange.from, "MMM d")} - ${format(tempRange.to, "MMM d, yyyy")}`}
                      </p>
                      {tempRange?.from && (
                        <div className="flex gap-2 w-full">
                          <Button
                            size="sm"
                            variant="flat"
                            className="flex-1 h-7 text-xs font-bold text-gray-600 dark:text-gray-300"
                            onPress={() => setTempRange({ from: undefined, to: undefined })}
                          >
                            Reset
                          </Button>
                          <Button
                            size="sm"
                            color="primary"
                            className="flex-[2] h-7 text-xs font-bold"
                            onPress={() => handleApplyCustomRange(tempRange)}
                          >
                            Apply {tempRange?.to ? `(${format(tempRange.from, "MMM d")} - ${format(tempRange.to, "MMM d")})` : `(${format(tempRange.from, "MMM d")})`}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>

          <Button isIconOnly variant="flat" onClick={handleRefresh} isLoading={loading}
            className="bg-white/15 hover:bg-white/25 text-white border border-white/20 h-10 w-10">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>

          <Link href="/super-admin/forum">
            <Button variant="flat" className="bg-white/15 hover:bg-white/25 text-white border border-white/20 h-10 px-4 transition-all">
              <MessageSquare className="mr-2 h-4 w-4" />
              <span className="hidden sm:inline">Feedback & Suggestions</span>
              <span className="sm:hidden">Feedback</span>
            </Button>
          </Link>

          <div className="h-10 w-px bg-white/20 mx-1 hidden sm:block" />

          <NotificationCenter />

          <div className="hidden lg:flex flex-col items-end bg-white text-slate-900 rounded-xl px-4 py-1.5 border border-slate-200/50 min-w-[120px] shadow-sm">
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-extrabold">Today</p>
            <p className="text-sm font-bold leading-none text-slate-900">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
