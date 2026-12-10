"use client";

import React, { useState, useCallback, useEffect } from "react";
import PersonAvatar from "@/app/components/people/PersonAvatar";
import { stripCoordinatorEmail } from "@/app/utilities/coordinatorDisplay";
import { useSelector } from "react-redux";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  X, ExternalLink, FileText, FolderOpen, AlertCircle,
  Building, MapPin, Target, User, Calendar, Clock, Timer,
  Package, Shield, BarChart3, MessageCircle, Edit3, Link2,
  Globe, Server, Save, Pencil, CheckCircle, AlertTriangle,
  Users, Bell, HelpCircle, History, Copy, Flag, ChevronDown,
  AlertOctagon, CheckSquare, TrendingUp, Loader2
} from "lucide-react";
import { PostCall, GetCall, PatchCall, toastApiError } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import { Tooltip } from "@heroui/react";
import TaskComments from "@/app/components/TaskComments";
import QuickBasePanel, { showQuickBasePanel } from "@/app/components/quickbase/QuickBasePanel";
import { subTaskProgress } from "./it/ITTaskFields";
import EmployeeTaskAcknowledgment from "@/app/employee/components/EmployeeTaskAcknowledgment";

// ── Helpers ──────────────────────────────────────────────────────────

const fmt = (d) => {
  if (!d) return "N/A";
  return new Date(d).toLocaleDateString("en-US", {
    weekday: "short", year: "numeric", month: "short",
    day: "numeric", hour: "2-digit", minute: "2-digit",
  });
};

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

const Chip = ({ children, className = "", color = "default", size = "sm", icon: Icon }) => {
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

const Section = ({ title, icon: Icon, children, accent }) => (
  <div className={cn(
    "rounded-xl border p-4 space-y-3",
    accent
      ? "bg-gradient-to-br from-blue-50/60 to-indigo-50/60 border-blue-200/60 dark:from-blue-950/20 dark:to-indigo-950/20 dark:border-blue-800/40"
      : "bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800"
  )}>
    <h4 className="font-semibold text-sm text-gray-700 dark:text-gray-300 flex items-center gap-2">
      <Icon className="h-4 w-4 text-gray-500 dark:text-gray-400" />
      {title}
    </h4>
    {children}
  </div>
);

// ── Inline Quick-Links Editor ─────────────────────────────────────────

function QuickLinksSection({ task, onUpdate }) {
  const user = useSelector((s) => s.user.user);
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
      const res = await PatchCall("task/quick-links", { taskId: task._id, ...form }, user.token, { suppressErrorToast: true });
      if (res.status === 200) {
        addToast({ title: "✅ Links Updated", description: "Changes saved and audit-logged.", color: "success" });
        setEditing(false);
        onUpdate?.(res.data?.task);
      } else throw new Error(res.data?.message || "The server returned an unexpected response.");
    } catch (e) {
      console.error("Error saving quick links:", e);
      // `e.message` covers the manual throw above; userMessage covers a real
      // API rejection, where e.message would just be "Request failed with 400".
      toastApiError(e, "Couldn't save links", e?.message);
    } finally { setSaving(false); }
  };

  const copyPath = (path) => {
    // If it's ||DATA||, copy the JSON inside
    const cleanPath = path.startsWith("||DATA||") ? path.replace("||DATA||", "") : path;
    navigator.clipboard.writeText(cleanPath);
    addToast({ title: "Copied", description: "Path copied to clipboard", color: "success" });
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
      <div className="space-y-1">
        <label className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5" /> {label}
        </label>
        {editing ? (
          <input
            value={form[field]}
            onChange={(e) => setForm(p => ({ ...p, [field]: e.target.value }))}
            placeholder={placeholder}
            className="w-full text-sm px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        ) : form[field] ? (
          <div className="flex items-center gap-2">
            {parsed.isData ? (
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <Badge variant="outline" className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 border-blue-200 text-[10px] h-5">DATA</Badge>
                <span className="text-xs font-medium truncate text-gray-500">
                  {parsed.classification ? `Class: ${parsed.classification}` : "Structured Object"}
                </span>
              </div>
            ) : (
              <a href={form[field]} target="_blank" rel="noopener noreferrer"
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline truncate flex-1">
                {form[field]}
              </a>
            )}
            <button onClick={() => copyPath(form[field])} className="p-1 text-gray-400 hover:text-gray-600">
              <Copy className="h-3.5 w-3.5" />
            </button>
            {!parsed.isData && (
              <a href={form[field]} target="_blank" rel="noopener noreferrer" className="p-1 text-gray-400 hover:text-gray-600">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        ) : (
          <span className="text-sm text-gray-400 italic flex items-center gap-1.5">
            <Link2 className="h-3 w-3" /> Not set
          </span>
        )}
      </div>
    );
  };

  const ToggleRow = ({ icon: Icon, label, field, desc }) => (
    <div className={cn(
      "flex items-center justify-between p-3 rounded-lg border transition-all",
      form[field] ? "bg-blue-50 border-blue-200 dark:bg-blue-950/20 dark:border-blue-800" : "bg-gray-50 border-gray-200 dark:bg-gray-800/50 dark:border-gray-700"
    )}>
      <div className="flex items-center gap-2">
        <Icon className={cn("h-4 w-4", form[field] ? "text-blue-500" : "text-gray-400")} />
        <div>
          <p className="text-xs font-medium text-gray-700 dark:text-gray-300">{label}</p>
          <p className="text-[10px] text-gray-500">{desc}</p>
        </div>
      </div>
      <button
        disabled={!editing}
        onClick={() => editing && setForm(p => ({ ...p, [field]: !p[field] }))}
        className={cn(
          "relative inline-flex h-5 w-9 rounded-full transition-colors focus:outline-none",
          form[field] ? "bg-blue-500" : "bg-gray-300 dark:bg-gray-600",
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
      <div className="grid grid-cols-2 gap-2 mb-3">
        <ToggleRow icon={HelpCircle} label="Query / RFI" field="queryRfi" desc="RFI pending" />
        <ToggleRow icon={FileText} label="Project Log Sheet" field="projectLogSheet" desc="Log sheet ready" />
      </div>
      <div className="space-y-3 p-3 rounded-lg bg-white/70 dark:bg-gray-900/50 border border-blue-100 dark:border-blue-900/30">
        <LinkRow icon={FileText} label="Log Sheet" field="logSheetLink" placeholder="https://docs.google.com/..." />
        <LinkRow icon={Server} label="Network Path" field="networkSharePath" placeholder="\\\\server\\share\\..." />
      </div>
      <div className="flex items-center justify-between pt-1">
        <p className="text-[10px] text-gray-400 flex items-center gap-1">
          <History className="h-3 w-3" /> All changes are audit-logged
        </p>
        <div className="flex gap-2">
          {editing ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={save} disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white">
                {saving ? "Saving…" : <><Save className="h-3.5 w-3.5 mr-1" />Save</>}
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5 mr-1" /> Edit Links
            </Button>
          )}
        </div>
      </div>
    </Section>
  );
}

// ── Main Drawer ───────────────────────────────────────────────────────

export default function TaskDetailDrawer({ task: initialTask, isOpen, onClose, currentUser }) {
  const [task, setTask] = useState(initialTask);

  useEffect(() => { setTask(initialTask); }, [initialTask]);

  const [nudgingMap, setNudgingMap] = useState({});

  const handleNudgeEmployee = async (employeeId, employeeName) => {
    setNudgingMap(prev => ({ ...prev, [employeeId]: true }));
    try {
      const res = await PostCall(`task/${task._id}/lifecycle/nudge/${employeeId}`, {}, currentUser.token, { suppressErrorToast: true });
      if (res.status === 200 || res.data?.success) {
        addToast({
          title: "Reminder Sent! 🔔",
          description: `Successfully nudged ${employeeName}.`,
          color: "success"
        });
      } else {
        addToast({
          title: "Rate Limited",
          description: res.data?.message || "Please wait before nudging again.",
          color: "warning"
        });
      }
    } catch (e) {
      console.error("Error sending reminder:", e);
      toastApiError(e, "Couldn't send reminder");
    } finally {
      setNudgingMap(prev => ({ ...prev, [employeeId]: false }));
    }
  };

  // ── WebSocket Live Updates ──
  useEffect(() => {
    const handleLiveUpdate = (event) => {
      const { data, triggeredBy } = event.detail;
      const taskId = initialTask?._id?.toString() || initialTask?._id;
      
      if ((data._id?.toString() || data._id) === taskId) {
        // Show toast if triggered by someone else
        if (triggeredBy && triggeredBy !== currentUser?._id) {
          addToast({ 
            title: "Live Update", 
            description: "Task data synchronized from server.", 
            color: "primary" 
          });
        }
        setTask(prev => ({ ...prev, ...data }));
      }
    };

    window.addEventListener('task-live-update', handleLiveUpdate);
    return () => window.removeEventListener('task-live-update', handleLiveUpdate);
  }, [initialTask?._id, currentUser?._id]);

  // A Super user opening a task auto-added from QuickBase clears its "NEW · QB" highlight for everyone.
  const qbRid = task?.qb?.rid;
  const qbUnseen = !!task?.qb && task.qb.source === "auto" && !task.qb.seenAt;
  useEffect(() => {
    if (!isOpen || !qbUnseen || !task?._id || !currentUser?.token) return;
    if (!["Super", "Super Developer"].includes(currentUser?.userRole)) return;
    PostCall(`quickbase/link/${task._id}/seen`, {}, currentUser.token, { suppressErrorToast: true })
      .then(() => setTask((prev) => (prev ? { ...prev, qb: { ...prev.qb, seenAt: new Date().toISOString() } } : prev)))
      .catch(() => undefined);
  }, [isOpen, qbUnseen, task?._id, currentUser?.token, currentUser?.userRole]);

  if (!task) return null;

  const project = task.project || {};
  const totalHours = (task.draftingHours || 0) + (task.qcHours || 0);
  const teamSize = task.employee?.length || task.totalTeamMembers || 0;
  const completion = task.completionPercentage || 0;
  const isOverdue = task.isOverdue || ((task.revisedDueDate || task.dueDateByClient) && new Date((task.revisedDueDate || task.dueDateByClient)) < new Date() && task.draftingStatus !== "Completed");
  const daysLeft = (task.revisedDueDate || task.dueDateByClient)
    ? Math.ceil((new Date((task.revisedDueDate || task.dueDateByClient)) - new Date()) / 86400000)
    : null;

  const pColor = priorityColor[task.priority] || priorityColor.Normal;
  const sColor = statusColor[task.draftingStatus] || statusColor["Not Started"];

  // System Admin (IT) tasks live in the IT task list: no lifecycle timeline or comments endpoints.
  const isITTask = task.domain !== "it" && (task.isITTask === true
    || task.project?.projectType === "it"
    || task.projectType === "it"
    || String(task.project?.projectNumber || "").startsWith("IT-"));

  const difficultyColor = { Easy: "success", Moderate: "warning", Complex: "danger" };
  const qualityColor = { Excellent: "success", Good: "primary", Fair: "warning", Poor: "danger" };

  return (
    <Sheet open={isOpen} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl p-0 flex flex-col bg-gray-50 dark:bg-gray-950 overflow-hidden [&>button]:hidden"
      >
        {/* ── Header ── */}
        <SheetHeader className="px-5 pt-5 pb-4 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <SheetDescription className="sr-only">
            Detailed information for task {project.projectName}
          </SheetDescription>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <SheetTitle className="text-lg font-bold text-gray-900 dark:text-white leading-tight truncate">
                {project.projectName}
              </SheetTitle>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                {project.projectNumber}{project.clientName ? ` • ${project.clientName}` : ""}
              </p>
              {isITTask && (
                <div className="mt-1.5 space-y-1">
                  {task.taskName && <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{task.taskName}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      System Admin{task.category ? ` · ${task.category}` : ""}
                    </span>
                    {task.subCategory && (
                      <span className="inline-flex items-center rounded-full border border-gray-200 bg-white px-2 py-0.5 text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">{task.subCategory}</span>
                    )}
                    <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300" title="Who this work is for">
                      For: {task.itFor || "Office"}
                    </span>
                    {task.version ? (
                      <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 font-semibold text-violet-700 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-300" title="Version of a tracked Feedback & Ideas post">
                        v{task.version}
                      </span>
                    ) : null}
                    {(() => {
                      const { done, total, pct } = subTaskProgress(task.subTasks);
                      return total ? (
                        <span className="inline-flex items-center gap-1.5 text-gray-500" title="Sub-tasks done">
                          <span className="h-1.5 w-16 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden inline-block">
                            <span className="block h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                          </span>
                          {done}/{total}
                        </span>
                      ) : null;
                    })()}
                  </div>
                </div>
              )}
              {qbRid ? (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs">
                  <a
                    href={`https://smarthub.quickbase.com/db/bhu4x55h6?a=dr&rid=${qbRid}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                    title="Open this task in QuickBase (needs a QuickBase login)"
                  >
                    QuickBase #{qbRid}{task.qb.cycle ? ` · round ${task.qb.cycle + 1}` : ""} <ExternalLink className="h-3 w-3" />
                  </a>
                  {task.qb.coordinator && (() => {
                    const cleanName = stripCoordinatorEmail(task.coordinatorName || task.qb.coordinator);
                    const isMissing = !task.coordinatorId && !task.coordinatorName;
                    return cleanName ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                          isMissing
                            ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                            : "border-gray-200 bg-white text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                        )}
                        title={
                          isMissing
                            ? `${cleanName} is not added in ProSync yet — please add this coordinator in Client → Coordinator`
                            : "Coordinator"
                        }
                      >
                        {isMissing ? <AlertTriangle className="h-3 w-3 text-amber-600" /> : <User className="h-3 w-3" />}
                        {cleanName}
                        {isMissing && (
                          <a
                            href="/super-admin/coordinator"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-1 font-semibold underline"
                          >
                            Add in ProSync
                          </a>
                        )}
                      </span>
                    ) : null;
                  })()}
                  {task.qb.status && (
                    <span className="inline-flex items-center rounded-full border border-gray-200 bg-white px-2 py-0.5 text-gray-500 dark:border-gray-700 dark:bg-gray-900" title="Status in QuickBase">
                      QB: {task.qb.status}
                    </span>
                  )}
                  {task.qb.source === "auto" && !task.qb.seenAt && (
                    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-black tracking-wide text-white", task.qb.cycle > 0 ? "bg-amber-500" : "bg-blue-600")}>{task.qb.cycle > 0 ? "REV · QB" : "NEW · QB"}</span>
                  )}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1", pColor)}>
                  <Flag className="h-3 w-3" />{task.priority || "Normal"} Priority
                </span>
                <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-semibold border", sColor)}>
                  {task.draftingStatus || "N/A"}
                </span>
                {isOverdue && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-500 text-white">
                    Overdue
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {task.logSheetLink && (
                <a href={task.logSheetLink} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm" className="text-blue-600 border-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950/30">
                    <ExternalLink className="h-3.5 w-3.5 mr-1" />Log Sheet
                  </Button>
                </a>
              )}
            </div>
          </div>
        </SheetHeader>

        {/* ── Scrollable Body ── */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

          {/* QuickBase mini view (Thermal / linked tasks) — collapsed; summary, history and comments load on open */}
          {showQuickBasePanel(task) && (
            <QuickBasePanel
              task={task}
              token={currentUser?.token}
              userRole={currentUser?.userRole}
              onLinked={(t) => setTask((prev) => (prev ? { ...prev, qb: t?.qb } : prev))}
            />
          )}

          {/* 1. Progress Overview */}
          <Section title="Progress Overview" icon={BarChart3}>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>Task Completion</span>
                <span className="font-semibold text-gray-700 dark:text-gray-300">{completion}%</span>
              </div>
              <Progress
                value={completion}
                className="h-2"
                aria-label="Task completion progress"
                indicatorClassName={
                  completion === 100 ? "bg-green-500"
                  : completion >= 70 ? "bg-blue-500"
                  : completion >= 30 ? "bg-amber-500"
                  : "bg-red-500"
                }
              />
            </div>
            <div className="grid grid-cols-3 gap-3 mt-1">
              {[
                { label: "Total Hours", value: totalHours, color: "text-green-600 dark:text-green-400", bg: "bg-green-50 dark:bg-green-950/30" },
                { label: "Team Size", value: teamSize, color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-50 dark:bg-purple-950/30" },
                { label: "Errors", value: task.totalErrorCount || 0, color: task.totalErrorCount > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400", bg: task.totalErrorCount > 0 ? "bg-red-50 dark:bg-red-950/30" : "bg-gray-50 dark:bg-gray-800" },
              ].map(({ label, value, color, bg }) => (
                <div key={label} className={cn("text-center p-3 rounded-lg", bg)}>
                  <div className={cn("text-2xl font-bold", color)}>{value}</div>
                  <div className="text-[11px] text-gray-500 mt-0.5">{label}</div>
                </div>
              ))}
            </div>
          </Section>

          {/* 2. Task Acknowledgment — only for standard tasks */}
          {!isITTask && (
            <EmployeeTaskAcknowledgment
              task={task}
              onAcknowledged={() => { }}
            />
          )}

          {/* 3. Resource Team Section */}
          <Section title="Resource Team & Efficiency" icon={Users}>
             <div className="space-y-3">
                {task.employee?.map((emp, i) => {
                  const logs = emp.workLogs || [];
                  const totalEmpHours = logs.reduce((acc, log) => acc + (parseFloat(log.hours) || 0), 0);
                  const totalEmpQCHours = logs.reduce((acc, log) => acc + (parseFloat(log.qcHours) || 0), 0);
                  const errors = emp.employeeErrors || [];

                  return (
                    <Accordion type="single" collapsible key={i} className="border rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800">
                      <AccordionItem value={`item-${i}`} className="border-none">
                        <div className="flex items-center justify-between p-3 group">
                          <div className="flex items-center gap-3">
                             <div className="relative">
                                <PersonAvatar person={emp} size={40} className="shadow-sm" />
                                {errors.length > 0 && (
                                  <div className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center border-2 border-white dark:border-gray-950">
                                    {errors.length}
                                  </div>
                                )}
                             </div>
                             <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-bold text-gray-800 dark:text-gray-200">{emp.name}</p>
                                  <Badge variant="outline" className="text-[8px] h-3.5 px-1 font-black bg-blue-50 text-blue-600 dark:bg-blue-900/20 border-blue-200">
                                    {emp.workType || "Resource"}
                                  </Badge>
                                </div>
                                <p className="text-[10px] text-gray-400">{emp.designation || "Team Member"}</p>
                             </div>
                          </div>

                          <div className="flex items-center gap-4">
                             <div className="text-right">
                                <p className="text-[9px] uppercase font-bold text-gray-400">Hours</p>
                                <p className="text-xs font-black text-gray-700 dark:text-gray-300">{totalEmpHours + totalEmpQCHours}h</p>
                             </div>
                             
                             {/* Acknowledgment Status & Nudge */}
                             <div className="flex items-center gap-2 border-l pl-3 ml-1 border-gray-100 dark:border-gray-800">
                                {(() => {
                                  const currentStage = task.taskLifecycleStage?.stage || 1;
                                  const empId = (emp._id || emp.employeeId)?.toString();
                                  const ack = (task.acknowledgments || []).find(a => a.employeeId?.toString() === empId && a.stage === currentStage);
                                  const isAcked = !!ack;
                                  const isAssignedToMe = task.employee?.some(e => (e._id || e.employeeId)?.toString() === currentUser?._id?.toString());
                                  const isAdmin = ["Super", "admin", "Super Developer"].includes(currentUser?.userRole);
                                  const canNudge = (isAdmin || isAssignedToMe) && !isAcked && empId !== currentUser?._id?.toString();

                                  if (isAcked) {
                                    return (
                                      <Tooltip content={`Acknowledged on ${fmt(ack.acknowledgedAt)}`}>
                                        <div className="p-1.5 rounded-full bg-green-50 dark:bg-green-950/30 text-green-600 dark:text-green-400">
                                          <CheckCircle className="h-4 w-4" />
                                        </div>
                                      </Tooltip>
                                    );
                                  }

                                  return (
                                    <div className="flex items-center gap-1.5">
                                      <Tooltip content="Awaiting Acknowledgment">
                                        <div className="p-1.5 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400">
                                          <Clock className="h-4 w-4" />
                                        </div>
                                      </Tooltip>
                                      {canNudge && (
                                        <Tooltip content={`Send reminder to ${emp.name}`}>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 rounded-full hover:bg-blue-50 dark:hover:bg-blue-950/30 text-blue-600 dark:text-blue-400"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleNudgeEmployee(empId, emp.name);
                                            }}
                                            disabled={nudgingMap[empId]}
                                          >
                                            {nudgingMap[empId] ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <Bell className="h-3.5 w-3.5" />
                                            )}
                                          </Button>
                                        </Tooltip>
                                      )}
                                    </div>
                                  );
                                })()}
                             </div>

                             <AccordionTrigger className="hover:no-underline py-0" />
                          </div>
                        </div>

                        <AccordionContent className="px-3 pb-3 pt-1 border-t border-gray-50 dark:border-gray-800 bg-gray-50/30 dark:bg-gray-950/20">
                           <div className="space-y-4 pt-2">
                              {/* Daily Breakdown (Drawer Style) */}
                              <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                  <Calendar className="h-3 w-3 text-primary" />
                                  <span className="text-[10px] font-bold uppercase text-gray-500">Daily Breakdown</span>
                                </div>
                                <ScrollArea className="w-full whitespace-nowrap rounded-lg border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-2">
                                  <div className="flex gap-3">
                                    {logs.length > 0 ? logs.map((log, idx) => (
                                      <div key={idx} className="flex flex-col items-center min-w-[50px]">
                                        <span className="text-[8px] font-bold text-gray-400">{new Date(log.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                        <div className="text-[10px] font-bold text-gray-700 dark:text-gray-300">
                                          {parseFloat(log.hours) + parseFloat(log.qcHours)}h
                                        </div>
                                      </div>
                                    )) : (
                                      <span className="text-[10px] text-gray-400 italic">No logs.</span>
                                    )}
                                  </div>
                                  <ScrollBar orientation="horizontal" />
                                </ScrollArea>
                              </div>

                              {/* Errors (Drawer Style) */}
                              <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                  <AlertOctagon className="h-3 w-3 text-red-500" />
                                  <span className="text-[10px] font-bold uppercase text-gray-500">QC Flags ({errors.length})</span>
                                </div>
                                <div className="space-y-1.5">
                                  {errors.length > 0 ? errors.map((err, idx) => (
                                    <div key={idx} className="flex items-center gap-2 p-2 rounded-lg border border-red-100 dark:border-red-900/20 bg-white dark:bg-gray-900">
                                      <div className="h-6 w-6 rounded bg-red-100 dark:bg-red-900/40 flex items-center justify-center shrink-0">
                                        <span className="text-[8px] font-black text-red-600 dark:text-red-400">{err.errorTypeId || "ERR"}</span>
                                      </div>
                                      <p className="text-[10px] font-medium text-gray-700 dark:text-gray-300 truncate flex-1">{err.errorName || "Error"}</p>
                                    </div>
                                  )) : (
                                    <div className="flex items-center gap-2 py-2 px-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-100 dark:border-green-900/20">
                                      <CheckSquare className="h-3 w-3 text-green-500" />
                                      <span className="text-[10px] font-bold text-green-700 dark:text-green-400">Perfect Quality</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                           </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  );
                })}
                {(!task.employee || task.employee.length === 0) && (
                   <p className="text-xs text-muted-foreground italic text-center py-4">No employees assigned yet.</p>
                )}
             </div>
          </Section>

          {/* 4. Project Information */}
          <Section title="Project Information" icon={Building}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {[
                { icon: FileText, label: "Project Number", value: project.projectNumber },
                { icon: Target, label: "Project Type", value: project.projectType },
                { icon: Building, label: "Client", value: project.clientName },
                { icon: User, label: "Task Owner", value: project.taskOwnerName },
                { icon: MapPin, label: "Department", value: project.clientDepartment },
                { icon: Calendar, label: "Project Date", value: fmt(project.projectDate) },
              ].map(({ icon: Icon, label, value }) => value ? (
                <div key={label} className="flex items-start gap-2">
                  <Icon className="h-3.5 w-3.5 text-gray-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
                    <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{value}</p>
                  </div>
                </div>
              ) : null)}
            </div>
          </Section>

          {/* 4. Quick Links & Actions (editable inline) */}
          <QuickLinksSection task={task} onUpdate={(updated) => updated && setTask(t => ({ ...t, ...updated }))} />

          {/* 5. Task Details */}
          <Section title="Task Details" icon={Target}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "Task Type", value: task.taskType, color: "primary" },
                { label: "Schedule Type", value: task.scheduleType, color: "secondary" },
                { label: "Difficulty", value: task.difficultyLevel, color: difficultyColor[task.difficultyLevel] || "default" },
                { label: "QC Status", value: task.qCStatus, color: "default" },
                { label: "Quality Score", value: task.qualityScore, color: qualityColor[task.qualityScore] || "default" },
                { label: "Workflow Stage", value: task.workflowStage, color: "secondary" },
              ].filter(x => x.value).map(({ label, value, color }) => (
                <div key={label}>
                  <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1">{label}</p>
                  <Chip color={color}>{value}</Chip>
                </div>
              ))}
            </div>
            {task.orderType?.length > 0 && (
              <div>
                <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1.5">Order Types</p>
                <div className="flex flex-wrap gap-1.5">
                  {(Array.isArray(task.orderType) ? task.orderType : [task.orderType]).map((o, i) => (
                    <Chip key={i} color="default" icon={Package}>{o}</Chip>
                  ))}
                </div>
              </div>
            )}
          </Section>

          {/* 6. Timeline & Important Dates */}
          <Section title="Timeline & Important Dates" icon={Clock}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Assigned Date", value: fmt(task.assignedDate), icon: Calendar, accent: "blue" },
                {
                  label: "Due Date", value: fmt((task.revisedDueDate || task.dueDateByClient)), icon: AlertCircle,
                  accent: isOverdue ? "red" : daysLeft !== null && daysLeft <= 3 ? "orange" : "green",
                  sub: isOverdue ? `${Math.abs(daysLeft)} days overdue` : daysLeft !== null && daysLeft <= 3 ? "Due soon!" : null
                },
                { label: "Delivery Date", value: fmt(task.taskDeliveryDate), icon: Target, accent: "purple" },
                { label: "Task Age", value: task.taskAge ? `${task.taskAge} days` : "N/A", icon: Timer, accent: "indigo" },
              ].map(({ label, value, icon: Icon, accent, sub }) => {
                const accentMap = {
                  blue: "bg-blue-50 dark:bg-blue-950/30", red: "bg-red-50 dark:bg-red-950/30",
                  orange: "bg-orange-50 dark:bg-orange-950/30", green: "bg-green-50 dark:bg-green-950/30",
                  purple: "bg-purple-50 dark:bg-purple-950/30", indigo: "bg-indigo-50 dark:bg-indigo-950/30",
                };
                const iconMap = {
                  blue: "text-blue-500", red: "text-red-500", orange: "text-orange-500",
                  green: "text-green-500", purple: "text-purple-500", indigo: "text-indigo-500",
                };
                return (
                  <div key={label} className={cn("text-center p-3 rounded-lg", accentMap[accent])}>
                    <Icon className={cn("h-4 w-4 mx-auto mb-1.5", iconMap[accent])} />
                    <p className="text-[10px] text-gray-500 mb-1">{label}</p>
                    <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">{value}</p>
                    {sub && <p className={cn("text-[10px] mt-0.5 font-medium", accent === "red" ? "text-red-600" : "text-orange-600")}>{sub}</p>}
                  </div>
                );
              })}
            </div>
          </Section>

          {/* 7. QC Analysis */}
          {(task.totalErrorCount > 0 || task.qcWorkflow?.history?.length > 0) && (
            <Section title="QC Analysis" icon={Shield}>
              <div className="grid grid-cols-2 gap-3">
                <div className="text-center p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg">
                  <div className="text-2xl font-bold text-orange-600">{task.totalErrorCount || 0}</div>
                  <div className="text-[11px] text-gray-500">Total Errors</div>
                </div>
                <div className="text-center p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
                  <div className="text-2xl font-bold text-green-600">{task.qualityScore || "N/A"}</div>
                  <div className="text-[11px] text-gray-500">Quality Score</div>
                </div>
              </div>
              {task.qcWorkflow?.history?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-gray-500">QC History</p>
                  {task.qcWorkflow.history.slice(0, 3).map((h, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2">
                      <Shield className="h-3 w-3 mt-0.5 text-gray-400 shrink-0" />
                      <div>
                        <span className="font-medium">{h.reviewer || "QC"}</span>
                        {h.comments && <span className="text-gray-500"> — {h.comments}</span>}
                        {h.reviewedAt && <span className="text-gray-400 block">{fmt(h.reviewedAt)}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          )}

          {/* System Admin sub-tasks (read-only here; edit them in the task editor) */}
          {isITTask && task.description && (
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-3">
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Description</p>
              <p className="whitespace-pre-wrap break-words text-xs text-gray-600 dark:text-gray-300">{task.description}</p>
            </div>
          )}

          {isITTask && Array.isArray(task.subTasks) && task.subTasks.length > 0 && (
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">Sub-tasks</p>
              {task.subTasks.map((st, i) => (
                <div key={st._id || i} className="flex items-center gap-2 text-xs">
                  <span className={`h-2 w-2 rounded-full shrink-0 ${st.status === "Done" ? "bg-emerald-500" : st.status === "In Progress" ? "bg-blue-500" : "bg-gray-300"}`} />
                  <span className={`flex-1 truncate ${st.status === "Done" ? "line-through text-gray-400" : "text-gray-700 dark:text-gray-300"}`} title={st.title}>{st.title}</span>
                  {st.subCategory && <span className="text-gray-400">{st.subCategory}</span>}
                  {st.assigneeName && <span className="text-gray-500">{st.assigneeName}</span>}
                  {st.due && <span className="text-gray-400">{String(st.due).slice(0, 10)}</span>}
                </div>
              ))}
            </div>
          )}

          {/* 8. Comments — only for standard tasks */}
          {!isITTask && (
            <Section title="Comments" icon={MessageCircle}>
              <TaskComments taskId={task._id} />
            </Section>
          )}

        </div>
      </SheetContent>
    </Sheet>
  );
}
