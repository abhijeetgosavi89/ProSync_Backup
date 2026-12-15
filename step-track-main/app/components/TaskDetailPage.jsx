"use client";

import React, { useState, useEffect } from "react";
import { fmtMDY } from "@/app/utilities/dueDates";
import PersonAvatar from "@/app/components/people/PersonAvatar";
import { useSelector } from "react-redux";
import QuickBasePanel, { showQuickBasePanel } from "@/app/components/quickbase/QuickBasePanel";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { 
  X, ExternalLink, FileText, FolderOpen, AlertCircle,
  Building, MapPin, Target, User, Calendar, Clock, Timer,
  Users, Bell, HelpCircle, History, Copy, Flag, ChevronLeft,
  Loader2, Zap, Info, MoreHorizontal, ChevronDown, ChevronRight,
  Activity, TrendingUp, AlertOctagon, CheckSquare,
  Globe, Server, Save, Pencil, Shield, BarChart3, Package, 
  CheckCircle, AlertTriangle, MessageCircle, Link2
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { 
  Tabs, TabsContent, TabsList, TabsTrigger 
} from "@/components/ui/tabs";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { GetCall, PatchCall } from "@/app/assets/apicall";
import { differenceInCalendarDays, startOfDay } from "date-fns";
import { toast } from "sonner";

import TaskComments from "@/app/components/TaskComments";
import TaskReviewFormDialog from "@/app/components/taskReview/TaskReviewFormDialog";
import EmployeeTaskAcknowledgment from "@/app/employee/components/EmployeeTaskAcknowledgment";

// ── Helpers ──────────────────────────────────────────────────────────

const fmt = (d) => fmtMDY(d) || "N/A";

const priorityColor = {
  High: "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300",
  Urgent: "bg-red-200 text-red-800 border-red-300 dark:bg-red-900/60 dark:text-red-200",
  Normal: "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/40 dark:text-orange-300",
  Medium: "bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/40 dark:text-yellow-300",
  Low: "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-300",
};

const statusColor = {
  "In Progress": "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300",
  "Completed": "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-300",
  "Pending": "bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/40 dark:text-yellow-300",
  "Not Started": "bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300",
  "On Hold": "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
};

const Chip = ({ children, className = "", color = "default", icon: Icon }) => {
  const colors = {
    default: "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-700 dark:text-gray-300",
    primary: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300",
    secondary: "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/40 dark:text-purple-300",
    success: "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-300",
    warning: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300",
    danger: "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300",
  };
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border",
      colors[color], className
    )}>
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </span>
  );
};

// ── Section Wrapper ───────────────────────────────────────────────────

const Section = ({ title, icon: Icon, children, accent, className }) => (
  <div className={cn(
    "rounded-xl border p-5 space-y-4 shadow-sm",
    accent
      ? "bg-gradient-to-br from-blue-50/40 to-indigo-50/40 border-blue-200/60 dark:from-blue-950/10 dark:to-indigo-950/10 dark:border-blue-800/40"
      : "bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800",
    className
  )}>
    <h4 className="font-semibold text-sm text-gray-800 dark:text-gray-200 flex items-center gap-2">
      <Icon className="h-4 w-4 text-primary" />
      {title}
    </h4>
    {children}
  </div>
);

// ── Quick-Links Section (Full Page Adaptation) ──────────────────────────

function QuickLinksSection({ task, onUpdate }) {
  const token = useSelector((s) => s.user.user?.token);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    logSheetLink: task?.logSheetLink || "",
    networkSharePath: task?.networkSharePath || "",
    queryRfi: task?.queryRfi || false,
    projectLogSheet: task?.projectLogSheet || false,
  });

  useEffect(() => {
    setForm({
      logSheetLink: task?.logSheetLink || "",
      networkSharePath: task?.networkSharePath || "",
      queryRfi: task?.queryRfi || false,
      projectLogSheet: task?.projectLogSheet || false,
    });
  }, [task?._id]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await PatchCall("task/quick-links", { taskId: task._id, ...form }, token);
      if (res.status === 200) {
        toast.success("Links Updated", { description: "Changes saved and audit-logged." });
        setEditing(false);
        onUpdate?.(res.data?.task);
      } else throw new Error(res.data?.message || "Save failed");
    } catch (e) {
      toast.error("Error", { description: e.message });
    } finally { setSaving(false); }
  };

  const copyPath = (path) => {
    // If it's ||DATA||, copy the JSON inside
    const cleanPath = path.startsWith("||DATA||") ? path.replace("||DATA||", "") : path;
    navigator.clipboard.writeText(cleanPath);
    toast.success("Copied", { description: "Path copied to clipboard" });
  };

  const parseLink = (val) => {
    if (!val) return null;
    if (val.startsWith("||DATA||")) {
      try {
        const data = JSON.parse(val.replace("||DATA||", ""));
        return { isData: true, ...data };
      } catch (e) { return { isData: true, raw: val }; }
    }
    return { isData: false, url: val };
  };

  const LinkRow = ({ icon: Icon, label, field, placeholder }) => {
    const parsed = parseLink(form[field]);
    return (
      <div className="space-y-1.5">
        <label className="text-[11px] uppercase tracking-wider font-semibold text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5" /> {label}
        </label>
        {editing ? (
          <input
            value={form[field]}
            onChange={(e) => setForm(p => ({ ...p, [field]: e.target.value }))}
            placeholder={placeholder}
            className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        ) : form[field] ? (
          <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-800/50 p-2 rounded-lg border border-gray-100 dark:border-gray-800">
            {parsed.isData ? (
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <Badge variant="outline" className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 border-blue-200 text-[10px] h-5">DATA</Badge>
                <span className="text-sm font-medium truncate text-gray-600 dark:text-gray-400">
                  {parsed.classification ? `Class: ${parsed.classification}` : "Structured Object"}
                </span>
              </div>
            ) : (
              <a href={form[field]} target="_blank" rel="noopener noreferrer"
                className="text-sm text-primary hover:underline truncate flex-1 font-medium">
                {form[field]}
              </a>
            )}
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copyPath(form[field])}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
              {!parsed.isData && (
                <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                  <a href={form[field]} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <span className="text-sm text-gray-400 italic flex items-center gap-1.5 p-2 bg-gray-50 dark:bg-gray-800/30 rounded-lg border border-dashed">
            <Link2 className="h-3 w-3" /> Not set
          </span>
        )}
      </div>
    );
  };

  const ToggleRow = ({ icon: Icon, label, field, desc }) => (
    <div className={cn(
      "flex items-center justify-between p-3 rounded-lg border transition-all",
      form[field] ? "bg-primary/5 border-primary/20" : "bg-gray-50 border-gray-200 dark:bg-gray-800/50 dark:border-gray-700"
    )}>
      <div className="flex items-center gap-3">
        <div className={cn("p-1.5 rounded-md", form[field] ? "bg-primary/10" : "bg-gray-100 dark:bg-gray-700")}>
          <Icon className={cn("h-4 w-4", form[field] ? "text-primary" : "text-gray-400")} />
        </div>
        <div>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">{label}</p>
          <p className="text-[10px] text-gray-500">{desc}</p>
        </div>
      </div>
      <button
        disabled={!editing}
        onClick={() => editing && setForm(p => ({ ...p, [field]: !p[field] }))}
        className={cn(
          "relative inline-flex h-5 w-9 rounded-full transition-colors focus:outline-none",
          form[field] ? "bg-primary" : "bg-gray-300 dark:bg-gray-600",
          !editing && "opacity-60 cursor-not-allowed"
        )}>
        <span className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ml-0.5",
          form[field] ? "translate-x-4" : "translate-x-0"
        )} />
      </button>
    </div>
  );

  return (
    <Section title="Quick Links & Actions" icon={ExternalLink} accent>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ToggleRow icon={HelpCircle} label="Query / RFI" field="queryRfi" desc="RFI pending" />
        <ToggleRow icon={FileText} label="Project Log Sheet" field="projectLogSheet" desc="Log sheet ready" />
      </div>
      <div className="space-y-4 p-4 rounded-xl bg-white/60 dark:bg-gray-950/40 border border-blue-100 dark:border-blue-900/20">
        <LinkRow icon={FileText} label="Log Sheet Link" field="logSheetLink" placeholder="https://docs.google.com/..." />
        <LinkRow icon={Server} label="Network Share Path" field="networkSharePath" placeholder="\\\\server\\share\\..." />
      </div>
      <div className="flex items-center justify-between pt-1">
        <p className="text-[10px] text-gray-400 flex items-center gap-1">
          <History className="h-3.5 w-3.5 text-gray-300" /> All changes are audit-logged
        </p>
        <div className="flex gap-2">
          {editing ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Save className="h-3.5 w-3.5 mr-1.5" />Save Changes</>}
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)} className="h-8">
              <Pencil className="h-3 w-3 mr-1.5" /> Edit Links
            </Button>
          )}
        </div>
      </div>
    </Section>
  );
}

// ── Main Page Component ──────────────────────────────────────────────────

export default function TaskDetailPage({ taskId, isAdmin }) {
  const router = useRouter();
  const token = useSelector((s) => s.user.user?.token);
  const currentUser = useSelector((s) => s.user.user);

  // Fetch Task Data
  const { data: taskData, isLoading, error, refetch } = useQuery({
    queryKey: ["task", taskId],
    queryFn: async () => {
      const res = await GetCall(`task/${taskId}`, {}, token);
      if (res.status !== 200) throw new Error(res.data?.message || "Failed to fetch task");
      return res.data;
    },
    enabled: !!token && !!taskId,
  });

  const [task, setTask] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    if (taskData) setTask(taskData);
  }, [taskData]);

  // Fetch Lifecycle Data (for acknowledgments)
  const { data: lifecycleData, refetch: refetchLifecycle } = useQuery({
    queryKey: ["taskLifecycle", taskId],
    queryFn: async () => {
      const res = await GetCall(`task/${taskId}/lifecycle/timeline`, {}, token);
      if (res.status !== 200) return null;
      return res.data;
    },
    enabled: !!token && !!taskId,
  });

  // ── WebSocket Live Updates ──
  useEffect(() => {
    const handleLiveUpdate = (event) => {
      const { data, triggeredBy } = event.detail;
      
      // Only update if it's the current task
      if ((data._id?.toString() || data._id) === taskId) {
        console.log("🔄 TaskDetailPage: Received live update for current task");
        
        // Show toast if triggered by someone else
        if (triggeredBy && triggeredBy !== currentUser?._id) {
          toast.info("Task Updated Live", {
            description: "Someone else modified this task. Data has been synchronized.",
            icon: <Zap className="h-4 w-4 text-amber-500" />
          });
        }
        
        setTask(prev => ({ ...prev, ...data }));
      }
    };

    window.addEventListener('task-live-update', handleLiveUpdate);
    return () => window.removeEventListener('task-live-update', handleLiveUpdate);
  }, [taskId, currentUser?._id]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-muted-foreground animate-pulse">Loading task details...</p>
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-6 text-center px-4">
        <div className="bg-red-50 dark:bg-red-950/20 p-6 rounded-full">
          <AlertTriangle className="h-12 w-12 text-red-500" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">Task Not Found</h2>
          <p className="text-muted-foreground max-w-md">
            The task you're looking for might have been deleted or you don't have permission to view it.
          </p>
        </div>
        <Button onClick={() => router.back()} variant="outline" className="gap-2">
          <ChevronLeft className="h-4 w-4" /> Go Back
        </Button>
      </div>
    );
  }

  const project = task.project || {};
  const totalHours = (task.draftingHours || 0) + (task.qcHours || 0);
  const teamSize = task.employee?.length || task.totalTeamMembers || 0;
  const completion = task.completionPercentage || 0;
  const today = startOfDay(new Date());
  const isOverdue = task.isOverdue || ((task.revisedDueDate || task.dueDateByClient) && differenceInCalendarDays(new Date((task.revisedDueDate || task.dueDateByClient)), today) < 0 && task.draftingStatus !== "Completed");
  const daysLeft = (task.revisedDueDate || task.dueDateByClient)
    ? differenceInCalendarDays(new Date((task.revisedDueDate || task.dueDateByClient)), today)
    : null;

  const pColor = priorityColor[task.priority] || priorityColor.Normal;
  const sColor = statusColor[task.draftingStatus] || statusColor["Not Started"];

  const difficultyColor = { Easy: "success", Moderate: "warning", Complex: "danger" };
  const qualityColor = { Excellent: "success", Good: "primary", Fair: "warning", Poor: "danger" };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ── Navigation Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-6 border-gray-100 dark:border-gray-800">
        <div className="space-y-1">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => router.back()} 
            className="-ml-3 h-8 text-muted-foreground hover:text-primary transition-colors mb-2"
          >
            <ChevronLeft className="h-4 w-4 mr-1" /> Back to Dashboard
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">
              {project.projectName}
            </h1>
            <Badge className={cn("px-2.5 py-0.5", pColor)}>
              {task.priority || "Normal"}
            </Badge>
          </div>
          <p className="text-gray-500 dark:text-gray-400 font-medium flex items-center gap-2">
            <span className="bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded text-xs">
              {project.projectNumber}
            </span>
            <span className="text-gray-300">|</span>
            <span>{project.clientName}</span>
            {project.clientDepartment && (
              <>
                <span className="text-gray-300">|</span>
                <span className="text-xs">{project.clientDepartment}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
           <div className={cn("px-4 py-2 rounded-xl border text-sm font-bold shadow-sm", sColor)}>
             {task.draftingStatus || "N/A"}
           </div>
           {task.draftingStatus === "Completed" && (
             <>
               <span className="hidden sm:inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold text-muted-foreground" title="Completed tasks are locked">
                 🔒 Read-only
               </span>
               <Button variant="outline" size="sm" className="h-9" onClick={() => setReviewOpen(true)}>
                 📋 Review form
               </Button>
             </>
           )}
           {isOverdue && (
             <div className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold shadow-lg animate-pulse">
               OVERDUE
             </div>
           )}
        </div>
      </div>

      {/* ── Main Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Stats & Details (2/3) */}
        <div className="lg:col-span-2 space-y-8">

          {/* QuickBase mini view (Thermal / linked tasks) — collapsed by default */}
          {showQuickBasePanel(task) && (
            <QuickBasePanel
              task={task}
              token={token}
              userRole={currentUser?.userRole}
              onLinked={(t) => setTask((prev) => (prev ? { ...prev, qb: t?.qb } : prev))}
            />
          )}
          
          {/* Progress Card */}
          <Section title="Progress & Vital Metrics" icon={BarChart3} accent>
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex justify-between items-end">
                  <div className="space-y-1">
                    <p className="text-sm font-bold">Project Completion</p>
                    <p className="text-xs text-muted-foreground">Overall task progress based on log sheets</p>
                  </div>
                  <span className="text-2xl font-black text-primary">{completion}%</span>
                </div>
                <Progress
                  value={completion}
                  className="h-3"
                  indicatorClassName={
                    completion === 100 ? "bg-green-500"
                    : completion >= 70 ? "bg-blue-500"
                    : completion >= 30 ? "bg-amber-500"
                    : "bg-red-500"
                  }
                />
              </div>
              
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: "Planned Hours", value: totalHours, color: "text-blue-600 dark:text-blue-400", icon: Clock, bg: "bg-blue-50/50 dark:bg-blue-950/20" },
                  { label: "Active Team", value: teamSize, color: "text-purple-600 dark:text-purple-400", icon: Users, bg: "bg-purple-50/50 dark:bg-purple-950/20" },
                  { label: "QC Errors", value: task.totalErrorCount || 0, color: task.totalErrorCount > 0 ? "text-red-600 dark:text-red-400" : "text-green-600", icon: Shield, bg: task.totalErrorCount > 0 ? "bg-red-50/50 dark:bg-red-950/20" : "bg-green-50/50 dark:bg-green-950/20" },
                ].map(({ label, value, color, icon: Icon, bg }) => (
                  <div key={label} className={cn("p-4 rounded-2xl border border-transparent transition-all hover:border-gray-200 dark:hover:border-gray-700", bg)}>
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className={cn("h-4 w-4", color)} />
                      <span className="text-[10px] uppercase font-bold tracking-widest text-gray-500">{label}</span>
                    </div>
                    <div className={cn("text-3xl font-black tracking-tight", color)}>{value}</div>
                  </div>
                ))}
              </div>
            </div>
          </Section>

          {/* Details Tabs */}
          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="w-full justify-start bg-transparent border-b rounded-none h-auto p-0 space-x-6 mb-6">
              <TabsTrigger value="overview" className="border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-0 pb-3 text-sm font-bold transition-all">Overview</TabsTrigger>
              <TabsTrigger value="history" className="border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-0 pb-3 text-sm font-bold transition-all">Timeline & History</TabsTrigger>
              <TabsTrigger value="comments" className="border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-0 pb-3 text-sm font-bold transition-all">Discussion</TabsTrigger>
            </TabsList>
            
            <TabsContent value="overview" className="space-y-8 mt-0">
              {/* Project Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 <Section title="Project Metadata" icon={Building}>
                    <div className="space-y-4">
                      {[
                        { icon: Target, label: "Project Type", value: project.projectType },
                        { icon: User, label: "Project Owner", value: project.taskOwnerName },
                        { icon: Calendar, label: "Started On", value: fmt(project.projectDate) },
                        { icon: Globe, label: "Status", value: project.projectStatus || "Active" },
                      ].map(({ icon: Icon, label, value }) => value ? (
                        <div key={label} className="flex items-center justify-between group">
                          <div className="flex items-center gap-3">
                             <div className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 group-hover:bg-primary/10 transition-colors">
                                <Icon className="h-3.5 w-3.5 text-gray-400 group-hover:text-primary" />
                             </div>
                             <span className="text-xs font-semibold text-gray-500">{label}</span>
                          </div>
                          <span className="text-sm font-bold text-gray-800 dark:text-gray-200">{value}</span>
                        </div>
                      ) : null)}
                    </div>
                 </Section>

                 <Section title="Task Configuration" icon={Target}>
                    <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                      {[
                        { label: "Task Type", value: task.taskType, color: "primary" },
                        { label: "Difficulty", value: task.difficultyLevel, color: difficultyColor[task.difficultyLevel] || "default" },
                        { label: "QC Status", value: task.qCStatus, color: "secondary" },
                        { label: "Quality Score", value: task.qualityScore, color: qualityColor[task.qualityScore] || "default" },
                      ].filter(x => x.value).map(({ label, value, color }) => (
                        <div key={label} className="space-y-2">
                          <p className="text-[10px] uppercase font-bold tracking-widest text-gray-400">{label}</p>
                          <Chip color={color} className="w-full justify-center py-1">{value}</Chip>
                        </div>
                      ))}
                    </div>
                 </Section>
              </div>

              {/* Order Types */}
              {task.orderType?.length > 0 && (
                <Section title="Scope / Order Types" icon={Package}>
                  <div className="flex flex-wrap gap-2">
                    {(Array.isArray(task.orderType) ? task.orderType : [task.orderType]).map((o, i) => (
                      <div key={i} className="flex items-center gap-2 px-4 py-2 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 font-bold text-sm text-gray-700 dark:text-gray-300">
                        <Package className="h-4 w-4 text-primary" />
                        {o}
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Detailed Resource Team Section */}
              <Section title="Resource Team & Performance" icon={Users}>
                <div className="space-y-4">
                  {task.employee?.map((emp, i) => {
                    const logs = emp.workLogs || [];
                    const totalEmpHours = logs.reduce((acc, log) => acc + (parseFloat(log.hours) || 0), 0);
                    const totalEmpQCHours = logs.reduce((acc, log) => acc + (parseFloat(log.qcHours) || 0), 0);
                    const errors = emp.employeeErrors || [];
                    
                    return (
                      <Accordion type="single" collapsible key={i} className="border rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800">
                        <AccordionItem value={`item-${i}`} className="border-none">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 group">
                            <div className="flex items-center gap-4">
                              <div className="relative">
                                <PersonAvatar person={emp} size={48} ring className="shadow-sm transition-transform group-hover:scale-105" />
                                {errors.length > 0 && (
                                  <div className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-gray-900">
                                    {errors.length}
                                  </div>
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-bold text-gray-900 dark:text-white">{emp.name}</p>
                                  <Badge variant="outline" className="text-[9px] uppercase h-4 px-1.5 font-black border-primary/20 bg-primary/5 text-primary">
                                    {emp.workType || "Resource"}
                                  </Badge>
                                </div>
                                <p className="text-[11px] text-muted-foreground font-medium">{emp.username || "Team Member"}</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-6 mt-4 sm:mt-0">
                              <div className="text-right">
                                <p className="text-[10px] uppercase font-bold tracking-widest text-gray-400 mb-0.5">Acknowledgment</p>
                                <div className="flex items-center justify-end gap-1.5">
                                  {(() => {
                                    const userId = (emp._id || emp.employeeId?._id || emp.employeeId)?.toString();
                                    const ack = (lifecycleData?.acknowledgments || []).find(
                                      a => a.employeeId?.toString() === userId && a.stage === 1
                                    );
                                    if (ack) {
                                      return (
                                        <TooltipProvider>
                                          <Tooltip>
                                            <TooltipTrigger className="cursor-default">
                                              <div className="flex items-center gap-1 text-green-600 dark:text-green-400">
                                                <CheckCircle className="h-3.5 w-3.5" />
                                                <span className="text-xs font-bold">Acknowledged</span>
                                              </div>
                                            </TooltipTrigger>
                                            <TooltipContent className="bg-green-600 text-white font-bold border-none">
                                              {new Date(ack.acknowledgedAt).toLocaleString("en-US", {
                                                month: "short", day: "numeric", hour: "2-digit", minute: "2-digit"
                                              })}
                                            </TooltipContent>
                                          </Tooltip>
                                        </TooltipProvider>
                                      );
                                    }
                                    return (
                                      <div className="flex items-center gap-1 text-amber-500">
                                        <Clock className="h-3.5 w-3.5" />
                                        <span className="text-xs font-bold">Pending</span>
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>

                              <Separator orientation="vertical" className="h-8 hidden sm:block" />

                              <div className="text-right">
                                <p className="text-[10px] uppercase font-bold tracking-widest text-gray-400 mb-0.5">Total Effort</p>
                                <div className="flex items-center justify-end gap-1.5">
                                  <Timer className="h-3 w-3 text-indigo-500" />
                                  <span className="text-sm font-black text-gray-700 dark:text-gray-300">{totalEmpHours + totalEmpQCHours}h</span>
                                </div>
                              </div>
                              
                              <Separator orientation="vertical" className="h-8 hidden sm:block" />

                              <AccordionTrigger className="hover:no-underline py-0">
                                <div className="flex flex-col items-end mr-2">
                                   <span className="text-[10px] font-bold text-primary uppercase tracking-tight">Details</span>
                                </div>
                              </AccordionTrigger>
                            </div>
                          </div>

                          <AccordionContent className="px-4 pb-4 pt-2 border-t border-gray-50 dark:border-gray-800 bg-gray-50/30 dark:bg-gray-950/20">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
                              {/* Daily Breakdown */}
                              <div className="space-y-3">
                                <div className="flex items-center gap-2 mb-2">
                                  <Calendar className="h-3.5 w-3.5 text-primary" />
                                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Daily Hour Breakdown</span>
                                </div>
                                <ScrollArea className="w-full whitespace-nowrap rounded-xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
                                  <div className="flex gap-4">
                                    {logs.length > 0 ? logs.map((log, idx) => (
                                      <div key={idx} className="flex flex-col items-center min-w-[70px] space-y-1">
                                        <span className="text-[9px] font-bold text-gray-400 uppercase">{new Date(log.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                        <div className="h-10 w-full flex items-end justify-center gap-0.5 px-1">
                                           {/* Visual Bar */}
                                           <div 
                                              className="w-full bg-primary/20 rounded-t-sm transition-all hover:bg-primary/40" 
                                              style={{ height: `${Math.min(100, (parseFloat(log.hours) / 8) * 100)}%` }}
                                              title={`Hours: ${log.hours}`}
                                           />
                                           {parseFloat(log.qcHours) > 0 && (
                                              <div 
                                                className="w-full bg-purple-500/20 rounded-t-sm transition-all hover:bg-purple-500/40" 
                                                style={{ height: `${Math.min(100, (parseFloat(log.qcHours) / 8) * 100)}%` }}
                                                title={`QC: ${log.qcHours}`}
                                              />
                                           )}
                                        </div>
                                        <div className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                                          {parseFloat(log.hours) + parseFloat(log.qcHours)}h
                                        </div>
                                      </div>
                                    )) : (
                                      <span className="text-xs text-gray-400 italic">No daily logs recorded yet.</span>
                                    )}
                                  </div>
                                  <ScrollBar orientation="horizontal" />
                                </ScrollArea>
                              </div>

                              {/* Detailed Error Insights */}
                              <div className="space-y-3">
                                <div className="flex items-center gap-2 mb-2">
                                  <AlertOctagon className="h-3.5 w-3.5 text-red-500" />
                                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500">QC Errors & Insights</span>
                                </div>
                                <div className="space-y-2">
                                  {errors.length > 0 ? errors.map((err, idx) => (
                                    <div key={idx} className="flex flex-wrap items-center justify-between gap-y-2 p-2.5 rounded-xl border border-red-100 dark:border-red-900/30 bg-red-50/30 dark:bg-red-950/10 group/err">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="h-8 w-8 rounded-lg bg-red-100 dark:bg-red-900/40 flex items-center justify-center shrink-0">
                                          <span className="text-[10px] font-black text-red-600 dark:text-red-400">{err.errorTypeId || "ERR"}</span>
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate">{err.errorName || "Uncategorized Error"}</p>
                                          <p className="text-[10px] text-gray-500">ID: {err._id?.substring(0, 8) || "N/A"}
                                            {err.internal && <span className="ml-1.5 rounded bg-blue-100 px-1 font-semibold text-blue-700">Internal</span>}
                                            {err.external && <span className="ml-1 rounded bg-purple-100 px-1 font-semibold text-purple-700">External</span>}
                                          </p>
                                        </div>
                                      </div>
                                      {(err.reasons?.length > 0 || err.comment) && (
                                        <div className="basis-full flex flex-wrap items-center gap-1">
                                          {(err.reasons || []).map((r) => <span key={r} className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">{r}</span>)}
                                          {err.comment && <span className="text-[11px] text-gray-600 dark:text-gray-300">💬 {err.comment}</span>}
                                        </div>
                                      )}
                                      <Badge variant="outline" className="text-[9px] h-5 border-red-200 text-red-600 bg-white dark:bg-gray-900 group-hover/err:bg-red-600 group-hover/err:text-white transition-colors">
                                        Active
                                      </Badge>
                                    </div>
                                  )) : (
                                    <div className="flex flex-col items-center justify-center py-6 bg-green-50/30 dark:bg-green-950/10 rounded-xl border border-green-100 dark:border-green-900/20">
                                      <CheckSquare className="h-6 w-6 text-green-500 mb-2" />
                                      <p className="text-xs font-bold text-green-700 dark:text-green-400">Zero Errors Recorded</p>
                                      <p className="text-[10px] text-green-600/70">Excellent quality performance!</p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            {/* Insight Bar */}
                            <div className="mt-4 flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/10">
                               <div className="flex items-center gap-2">
                                  <TrendingUp className="h-3.5 w-3.5 text-primary" />
                                  <p className="text-[11px] font-medium text-gray-600 dark:text-gray-400">
                                     Performance: <span className="font-bold text-primary">{totalEmpHours > 0 ? "Active Logging" : "Idle"}</span> 
                                     {errors.length > 0 && ` • ${errors.length} quality flags raised`}
                                  </p>
                               </div>
                               <Button variant="ghost" size="sm" className="h-7 text-[10px] font-bold text-primary uppercase">
                                  View Full Log
                               </Button>
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      </Accordion>
                    );
                  })}
                  {(!task.employee || task.employee.length === 0) && (
                    <div className="text-center py-12 border-2 border-dashed rounded-2xl border-gray-100 dark:border-gray-800">
                      <Users className="h-10 w-10 text-gray-200 dark:text-gray-800 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground font-medium">No employees assigned to this task.</p>
                    </div>
                  )}
                </div>
              </Section>
            </TabsContent>

            <TabsContent value="history" className="mt-0">
               <Section title="Activity & Timeline" icon={History}>
                 <div className="space-y-8 py-4 relative ml-3">
                   {/* Vertical Line */}
                   <div className="absolute left-0 top-0 bottom-0 w-px bg-gray-100 dark:bg-gray-800 ml-[-12px]" />
                   
                   {[
                     { label: "Project Created", value: fmt(project.projectDate), icon: CheckCircle, color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/20" },
                     { label: "Task Assigned", value: fmt(task.assignedDate), icon: User, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/20" },
                     { 
                       label: "Submission Deadline", 
                       value: fmt((task.revisedDueDate || task.dueDateByClient)), 
                       icon: Clock, 
                       color: isOverdue ? "text-red-500" : "text-amber-500",
                       bg: isOverdue ? "bg-red-50 dark:bg-red-950/20" : "bg-amber-50 dark:bg-amber-950/20",
                       sub: isOverdue ? "OVERDUE" : `Due in ${daysLeft} days`
                     },
                     { label: "Actual Delivery", value: fmt(task.taskDeliveryDate), icon: Flag, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/20" },
                   ].filter(x => x.value).map((item, i) => (
                     <div key={i} className="relative pl-8 group">
                       {/* Circle Dot */}
                       <div className={cn("absolute left-[-12px] top-1.5 h-6 w-6 rounded-full border-4 border-white dark:border-gray-950 flex items-center justify-center z-10", item.bg)}>
                          <item.icon className={cn("h-3 w-3", item.color)} />
                       </div>
                       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-2xl bg-gray-50/50 dark:bg-gray-800/30 border border-transparent group-hover:border-primary/10 group-hover:bg-white dark:group-hover:bg-gray-900 transition-all shadow-sm">
                          <div className="space-y-1">
                             <p className="text-xs font-black uppercase tracking-widest text-gray-400">{item.label}</p>
                             <p className="text-sm font-bold text-gray-800 dark:text-gray-200">{item.value}</p>
                          </div>
                          {item.sub && (
                            <Badge variant="outline" className={cn("h-6", item.color === "text-red-500" ? "border-red-200 bg-red-50 text-red-600" : "border-amber-200 bg-amber-50 text-amber-600")}>
                              {item.sub}
                            </Badge>
                          )}
                       </div>
                     </div>
                   ))}
                 </div>
               </Section>
            </TabsContent>

            <TabsContent value="comments" className="mt-0">
               <Section title="Task Discussion" icon={MessageCircle}>
                 <div className="min-h-[400px]">
                   <TaskComments taskId={task._id} />
                 </div>
               </Section>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column: Quick Links & Summary (1/3) */}
        <div className="space-y-8">
          
          {/* Quick Links Section */}
          <QuickLinksSection task={task} onUpdate={(updated) => updated && setTask(t => ({ ...t, ...updated }))} />

          {/* Acknowledgement Card (Only for non-admin or specific views) */}
          <EmployeeTaskAcknowledgment
            task={task}
            onAcknowledged={refetch}
          />

          {/* Task Summary Card */}
          <Section title="Efficiency Summary" icon={Timer}>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/30">
                    <Timer className="h-4 w-4 text-indigo-500" />
                  </div>
                  <span className="text-xs font-bold text-gray-600 dark:text-gray-400">Task Age</span>
                </div>
                <span className="text-sm font-black">{task.taskAge || 0} Days</span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                    <CheckCircle className="h-4 w-4 text-emerald-500" />
                  </div>
                  <span className="text-xs font-bold text-gray-600 dark:text-gray-400">Workflow Stage</span>
                </div>
                <Badge variant="secondary" className="font-bold">{task.workflowStage || "Standard"}</Badge>
              </div>

              {task.totalErrorCount > 0 && (
                <div className="p-4 rounded-2xl bg-red-50/50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 space-y-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-red-500" />
                    <span className="text-xs font-black uppercase tracking-tight text-red-700 dark:text-red-400">QC Flag Raised</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-red-600/80 dark:text-red-400/80">
                    This task has {task.totalErrorCount} recorded errors. Please review the QC feedback in the logs before final submission.
                  </p>
                </div>
              )}
            </div>
          </Section>
        </div>
      </div>
      <TaskReviewFormDialog open={reviewOpen} onOpenChange={setReviewOpen} taskId={taskId} mode="view" />
    </div>
  );
}
