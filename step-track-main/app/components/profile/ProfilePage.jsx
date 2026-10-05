"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useDispatch, useSelector } from "react-redux";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
    UserRound, Lock, Briefcase, Sparkles, Calendar, Package, FolderLock, DoorOpen, History, ChevronLeft, ArrowRight,
    AlertTriangle, RefreshCw, Bell, CalendarPlus, Pencil, ClipboardList, Rocket,
} from "lucide-react";
import { toast } from "sonner";
import { GetCall, PatchCall, PostCall } from "@/app/assets/apicall";
import { updateUser } from "@/app/redux/userSlice";
import { useTheme } from "@/app/components/ThemeProvider";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import HrEditSheet from "./HrEditSheet";
import { DocumentsTab, ExitTab, useMyExit } from "./CoreHrTabs";
import IdentityCard from "./IdentityCard";
import { OverviewTab } from "./tabs/OverviewTab";
import { PersonalTab } from "./tabs/PersonalTab";
import { JobTab } from "./tabs/JobTab";
import { SkillsTab } from "./tabs/SkillsTab";
import { AttendanceTab } from "./tabs/AttendanceTab";
import { AssetsTab } from "./tabs/AssetsTab";
import { ActivityTab } from "./tabs/ActivityTab";
import { PreferencesDialog, ChangeRequestDialog } from "./dialogs";
import { SectionBoundary } from "./ui";
import InitiateOnboardingDialog from "@/app/hr/components/InitiateOnboardingDialog";

/**
 * Unified employee profile. Used for "my profile" (both roles) and for HR /
 * Super Developer viewing anyone (/hr/employee/[id]).
 *
 * Layout: sticky identity card (left) + sticky tab bar and full-width content (right).
 *
 * What's shown depends on what the viewer may load:
 *   public          GET user/:id                       — everyone
 *   private         GET hr/employees/:id/private       — self, HR Access, Super Developer
 *   shift           GET hr/employees/:id/shifts        — same
 *   attendance      GET attendance/employee/:id        — self, admins, HR, approvers
 *   assets          inventory/my | inventory/employees — self | Super Developer
 */

const TABS = [
    { key: "overview", label: "Overview", icon: UserRound },
    { key: "personal", label: "Personal", icon: Lock, needs: "private" },
    { key: "job", label: "Job & Shift", icon: Briefcase },
    { key: "skills", label: "Experience & Skills", icon: Sparkles, needs: "private" },
    { key: "attendance", label: "Attendance", icon: Calendar, needs: "attendance" },
    { key: "assets", label: "Assets", icon: Package, needs: "assets" },
    { key: "documents", label: "Documents", icon: FolderLock, needs: "documents" },
    { key: "exit", label: "Exit", icon: DoorOpen, needs: "exit" },
    { key: "activity", label: "Activity", icon: History, needs: "hr" },
];

export default function ProfilePage({ employeeId, backHref }) {
    const viewer = useSelector((s) => s.user?.user);
    const dispatch = useDispatch();
    const router = useRouter();
    const params = useSearchParams();
    const reduceMotion = useReducedMotion();
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const accentSoft = `hsl(${currentColors?.primary || "217 91% 60%"} / 0.12)`;

    const targetId = employeeId || viewer?._id;
    const isSelf = String(targetId) === String(viewer?._id);
    const isHr = !!viewer?.isHrAccess || String(viewer?.userRole || "").toLowerCase() === "super developer";
    const isSuperDev = String(viewer?.userRole || "").toLowerCase() === "super developer";

    const [emp, setEmp] = useState(null);
    const [priv, setPriv] = useState(undefined); // undefined = loading, null = not allowed
    const [canEdit, setCanEdit] = useState(false);
    const [shift, setShift] = useState(null);
    const [assets, setAssets] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null); // { status, message } when the public record fails
    const [tab, setTab] = useState(params?.get("tab") || "overview");
    const [dialog, setDialog] = useState(null); // "prefs" | "change" | "hrEdit" | "hrEdit:<section>"
    const tabRefs = useRef({});

    const load = useCallback(async () => {
        if (!viewer?.token || !targetId) return;
        setLoading(true);
        const opt = { suppressErrorToast: true, silent: true };
        const [pub, pr, sh, as] = await Promise.allSettled([
            GetCall(`user/${targetId}`, {}, viewer.token, opt),
            GetCall(`hr/employees/${targetId}/private`, null, viewer.token, opt),
            GetCall(`hr/employees/${targetId}/shifts`, null, viewer.token, opt),
            isSelf ? GetCall("inventory/my", {}, viewer.token, opt)
                : isSuperDev ? GetCall(`inventory/employees/${targetId}`, null, viewer.token, opt) : Promise.reject(),
        ]);
        const pubData = pub.status === "fulfilled" ? pub.value?.data?.data : null;
        // getUser can answer 200 with a string ("User not found") on old servers — treat non-objects as missing.
        const pubOk = pubData && typeof pubData === "object" && pubData._id;
        setEmp(pubOk ? pubData : null);
        setLoadError(pubOk ? null : {
            status: pub.status === "rejected" ? pub.reason?.response?.status : 404,
            message: pub.status === "rejected" ? pub.reason?.response?.data?.message : typeof pubData === "string" ? pubData : null,
        });
        if (pr.status === "fulfilled") { setPriv(pr.value?.data?.profile || null); setCanEdit(!!pr.value?.data?.canEdit); }
        else setPriv(null);
        setShift(sh.status === "fulfilled" ? sh.value?.data : null);
        setAssets(as.status === "fulfilled" ? { assets: as.value?.data?.assets || [], licenses: as.value?.data?.licenses || [] } : null);
        setLoading(false);
    }, [viewer?.token, targetId, isSelf, isSuperDev]);

    useEffect(() => { load(); }, [load]);
    const [myExit, reloadExit] = useMyExit(isSelf);

    const canSeeAttendance = isSelf || isHr || ["admin", "super", "super developer"].includes(String(viewer?.userRole || "").toLowerCase());
    const available = useMemo(() => ({
        private: !!priv,
        attendance: canSeeAttendance,
        assets: !!assets,
        hr: canEdit && !isSelf,
        documents: isSelf || isHr,
        exit: isSelf && !!myExit,
    }), [priv, canSeeAttendance, isSelf, isHr, assets, canEdit, myExit]);
    const tabs = TABS.filter((t) => !t.needs || available[t.needs]);
    // Only fall back once everything has loaded — otherwise a deep link like ?tab=personal is lost mid-load.
    useEffect(() => { if (!loading && !tabs.some((t) => t.key === tab)) setTab("overview"); }, [loading, tabs, tab]);

    const setTabUrl = useCallback((k) => {
        setTab(k);
        const q = new URLSearchParams(params?.toString() || "");
        q.set("tab", k);
        router.replace(`?${q.toString()}`, { scroll: false });
    }, [params, router]);

    // ←/→ move between tabs when the tab bar has focus.
    const onTabKey = (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const i = tabs.findIndex((t) => t.key === tab);
        const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        setTabUrl(next.key);
        tabRefs.current[next.key]?.focus();
        e.preventDefault();
    };

    if (loading && !emp) return <ProfileSkeleton />;
    if (!emp) return <ProfileLoadError error={loadError} backHref={backHref} accent={accent} onRetry={load} />;

    const completion = priv?.completion?.percent;
    const onboardingStatus = priv?.onboarding?.status;
    const exempt = !!(priv?.employee?.onboardingExempt ?? emp.onboardingExempt);
    const initiated = !!priv?.onboarding?.initiated;
    const onboardingOpen = !!priv && !exempt && onboardingStatus !== "submitted";
    const showInitiate = dialog === "initiate";
    const setShowInitiateState = (v) => setDialog(v ? "initiate" : null);
    const hrSection = dialog?.startsWith("hrEdit") ? dialog.split(":")[1] || "job" : null;

    return (
        <div className="w-full px-1 py-3 md:px-3 xl:px-5 space-y-4">
            {backHref && (
                <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                    <ChevronLeft className="h-4 w-4" /> Back
                </Link>
            )}

            <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)] items-start">
                <SectionBoundary name="Profile card" resetKey={targetId}>
                    <IdentityCard
                        emp={emp} priv={priv} shift={shift} accent={accent}
                        completion={completion} onboardingStatus={exempt ? "submitted" : !initiated && onboardingStatus === "not_started" ? "not_initiated" : onboardingStatus}
                        isSelf={isSelf} isHr={isHr} canEdit={canEdit}
                        onDialog={setDialog} onTab={setTabUrl} onOnboarding={() => router.push("/onboarding")}
                    />
                </SectionBoundary>

                <div className="min-w-0 space-y-4">
                    {isSelf && onboardingOpen && initiated && (
                        <ResumeOnboardingBanner onboarding={priv?.onboarding} percent={completion || 0} accent={accent} onResume={() => router.push("/onboarding")} />
                    )}
                    {!isSelf && canEdit && onboardingOpen && (
                        <HrOnboardingPanel
                            employeeId={targetId} name={emp.firstName || "this employee"} onboarding={priv?.onboarding}
                            percent={completion || 0} missing={priv?.completion?.missing || []} viewer={viewer} accent={accent}
                            initiated={initiated} onInitiate={() => setShowInitiateState(true)}
                            onEdit={() => setDialog("hrEdit:personal")} onChanged={load}
                        />
                    )}

                    {/* Sticky tab bar with a sliding indicator */}
                    <nav
                        role="tablist"
                        aria-label="Profile sections"
                        onKeyDown={onTabKey}
                        className="sticky top-0 z-20 flex gap-1 overflow-x-auto rounded-2xl border border-border bg-card/90 p-1.5 backdrop-blur supports-[backdrop-filter]:bg-card/75 [scrollbar-width:none]"
                    >
                        {tabs.map((t) => {
                            const active = t.key === tab;
                            return (
                                <button
                                    key={t.key}
                                    ref={(el) => { tabRefs.current[t.key] = el; }}
                                    role="tab"
                                    aria-selected={active}
                                    tabIndex={active ? 0 : -1}
                                    onClick={() => setTabUrl(t.key)}
                                    className={`relative flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 ${active ? "" : "text-muted-foreground hover:text-foreground hover:bg-muted/60"}`}
                                    style={active ? { color: accent, "--tw-ring-color": accent } : { "--tw-ring-color": accent }}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="profile-tab-pill"
                                            className="absolute inset-0 rounded-xl"
                                            style={{ background: accentSoft }}
                                            transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }}
                                        />
                                    )}
                                    <t.icon className="relative h-4 w-4" />
                                    <span className="relative">{t.label}</span>
                                </button>
                            );
                        })}
                    </nav>

                    <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                            key={tab}
                            role="tabpanel"
                            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.15 }}
                        >
                            <SectionBoundary name={tabs.find((t) => t.key === tab)?.label || "This tab"} resetKey={`${targetId}:${tab}`}>
                            {tab === "overview" && (
                                <OverviewTab
                                    emp={emp} priv={priv} shift={shift} assets={assets} accent={accent} accentSoft={accentSoft}
                                    isSelf={isSelf} isHr={isHr} viewer={viewer} employeeId={targetId}
                                    showAttendance={canSeeAttendance} showProbation={isSelf || isHr} completion={completion} onTab={setTabUrl}
                                />
                            )}
                            {tab === "personal" && priv && <PersonalTab priv={priv} employeeId={targetId} viewer={viewer} accent={accent} />}
                            {tab === "job" && <JobTab emp={emp} shift={shift} accent={accent} employeeId={targetId} showProbation={isSelf || isHr} canEditManager={isHr && !isSelf} onChanged={load} />}
                            {tab === "skills" && priv && <SkillsTab priv={priv} accent={accent} />}
                            {tab === "attendance" && <AttendanceTab employeeId={targetId} viewer={viewer} accent={accent} />}
                            {tab === "assets" && assets && <AssetsTab data={assets} />}
                            {tab === "documents" && <DocumentsTab employeeId={targetId} isHr={isHr} isSelf={isSelf} accent={accent} />}
                            {tab === "exit" && myExit && <ExitTab exit={myExit} accent={accent} onSubmitted={reloadExit} />}
                            {tab === "activity" && priv && <ActivityTab priv={priv} employeeId={targetId} viewer={viewer} onChanged={load} emp={emp} />}
                            </SectionBoundary>
                        </motion.div>
                    </AnimatePresence>
                </div>
            </div>

            {dialog === "prefs" && <PreferencesDialog emp={emp} viewer={viewer} onClose={() => setDialog(null)} onSaved={(patch) => { dispatch(updateUser(patch)); load(); }} />}
            {dialog === "change" && <ChangeRequestDialog viewer={viewer} onClose={() => setDialog(null)} />}
            {canEdit && !isSelf && (
                <InitiateOnboardingDialog
                    open={showInitiate}
                    people={[{ employee: emp, onboardingStatus: exempt ? "exempt" : onboardingStatus === "submitted" ? "submitted" : initiated ? onboardingStatus : "not_initiated" }]}
                    onClose={() => setShowInitiateState(false)} onDone={load}
                />
            )}
            {hrSection && canEdit && <HrEditSheet employeeId={targetId} emp={emp} profile={priv} viewer={viewer} initialSection={hrSection} onClose={() => setDialog(null)} onSaved={load} />}
        </div>
    );
}

/** Slim "Resume onboarding — 45% done" banner with the deadline (red once overdue). */
function ResumeOnboardingBanner({ onboarding, percent, accent, onResume }) {
    const deadline = onboarding?.deadlineAt ? new Date(onboarding.deadlineAt) : null;
    const daysLeft = deadline ? Math.ceil((deadline.getTime() - Date.now()) / 86400000) : null;
    const overdue = daysLeft != null && daysLeft <= 0;
    const tone = overdue ? "#ef4444" : accent;
    return (
        <div
            className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 ${overdue ? "border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-500/10" : "border-border bg-card"}`}
            style={overdue ? undefined : { backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accent} 10%, transparent), transparent 70%)` }}
        >
            <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                    {onboarding?.status === "draft" ? "Resume onboarding" : "Start your onboarding"} — {percent}% done
                </p>
                <p className={`text-xs mt-0.5 ${overdue ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>
                    {deadline
                        ? overdue
                            ? `Overdue since ${deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} — please complete it now.`
                            : `Finish by ${deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} (${daysLeft} day${daysLeft === 1 ? "" : "s"} left). You'll pick up where you left off.`
                        : "About 10 minutes. Your progress saves automatically."}
                </p>
                <div className="mt-2 h-1.5 max-w-md rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, background: tone }} />
                </div>
            </div>
            <Button size="sm" onClick={onResume} className="text-white shrink-0" style={{ background: tone }}>
                {onboarding?.status === "draft" ? "Resume" : "Start"} <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
        </div>
    );
}

/** Friendly full-page state when the employee record itself can't be loaded. */
function ProfileLoadError({ error, backHref, accent, onRetry }) {
    const [retrying, setRetrying] = useState(false);
    const notFound = error?.status === 404 || error?.status === 400;
    const forbidden = error?.status === 403;
    const title = notFound ? "We couldn't find this employee" : forbidden ? "You don't have access to this profile" : "This profile didn't load";
    const body = notFound
        ? "The account may have been removed or the link is out of date."
        : forbidden
            ? "Ask HR if you think you should be able to see it."
            : "This is usually a network hiccup. Try again — if it keeps happening, let IT know.";
    return (
        <div className="w-full px-1 py-10 md:px-3">
            <div className="mx-auto max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
                <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}>
                    <AlertTriangle className="h-7 w-7" />
                </span>
                <h2 className="text-lg font-semibold text-foreground">{title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
                {error?.message && !notFound && <p className="mt-2 text-xs text-muted-foreground/80">{error.message}</p>}
                <div className="mt-6 flex justify-center gap-2">
                    {backHref && <Button variant="outline" asChild><Link href={backHref}><ChevronLeft className="h-4 w-4 mr-1" /> Back</Link></Button>}
                    {!notFound && !forbidden && (
                        <Button
                            className="text-white" style={{ background: accent }} disabled={retrying}
                            onClick={async () => { setRetrying(true); try { await onRetry(); } finally { setRetrying(false); } }}
                        >
                            <RefreshCw className={`h-4 w-4 mr-1.5 ${retrying ? "animate-spin" : ""}`} /> Try again
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

/** HR's view of someone else's unfinished onboarding — status plus quick actions. */
function HrOnboardingPanel({ employeeId, name, onboarding, percent, missing, viewer, accent, initiated, onInitiate, onEdit, onChanged }) {
    const [busy, setBusy] = useState(null);
    const deadline = onboarding?.deadlineAt ? new Date(onboarding.deadlineAt) : null;
    const daysLeft = deadline ? Math.ceil((deadline.getTime() - Date.now()) / 86400000) : null;
    const overdue = daysLeft != null && daysLeft <= 0;
    const status = onboarding?.status === "draft" ? "In progress" : "Not started";

    if (!initiated) {
        return (
            <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2"><ClipboardList className="h-4 w-4 text-muted-foreground" /> Onboarding not initiated</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{name} isn&apos;t being asked to complete their profile yet. Initiate to invite them with a deadline — or fill it in for them.</p>
                </div>
                <div className="flex gap-2 shrink-0">
                    <Button size="sm" variant="outline" onClick={onEdit}><Pencil className="h-3.5 w-3.5 mr-1.5" /> Fill in</Button>
                    <Button size="sm" className="text-white" style={{ background: accent }} onClick={onInitiate}><Rocket className="h-3.5 w-3.5 mr-1.5" /> Initiate onboarding</Button>
                </div>
            </div>
        );
    }

    const run = async (key, fn, ok) => {
        setBusy(key);
        try {
            const r = await fn();
            toast.success(r?.data?.message || ok);
            onChanged?.();
        } catch (err) {
            toast.error(err?.response?.data?.message || "Something went wrong");
        } finally {
            setBusy(null);
        }
    };
    const extend = () => {
        const base = deadline && !overdue ? new Date(deadline) : new Date();
        base.setDate(base.getDate() + 7);
        const iso = base.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        return run("extend", () => PatchCall(`hr/employees/${employeeId}/onboarding-deadline`, { deadline: iso }, viewer.token, { suppressErrorToast: true }), "Deadline extended");
    };

    return (
        <div
            className={`rounded-2xl border px-4 py-3 ${overdue ? "border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-500/10" : "border-border bg-card"}`}
            style={overdue ? undefined : { backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accent} 10%, transparent), transparent 70%)` }}
        >
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <ClipboardList className="h-4 w-4" style={{ color: overdue ? "#ef4444" : accent }} />
                        Onboarding {status.toLowerCase()} — {percent}% complete
                    </p>
                    <p className={`text-xs mt-0.5 ${overdue ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>
                        {deadline
                            ? overdue
                                ? `Overdue since ${deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.`
                                : `Due ${deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} (${daysLeft} day${daysLeft === 1 ? "" : "s"} left).`
                            : "No deadline set."}
                        {missing.length > 0 && ` Missing: ${missing.slice(0, 4).map((m) => m.label).join(", ")}${missing.length > 4 ? ` +${missing.length - 4} more` : ""}.`}
                    </p>
                    <div className="mt-2 h-1.5 max-w-md rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, background: overdue ? "#ef4444" : accent }} />
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                    <Button size="sm" variant="outline" disabled={!!busy}
                        onClick={() => run("nudge", () => PostCall("hr/nudge", { employeeIds: [employeeId] }, viewer.token, { suppressErrorToast: true }), `Reminder sent to ${name}`)}>
                        <Bell className="h-3.5 w-3.5 mr-1.5" /> {busy === "nudge" ? "Sending…" : "Remind"}
                    </Button>
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={extend}>
                        <CalendarPlus className="h-3.5 w-3.5 mr-1.5" /> {busy === "extend" ? "Saving…" : "+7 days"}
                    </Button>
                    <Button size="sm" className="text-white" style={{ background: accent }} disabled={!!busy} onClick={onEdit}>
                        <Pencil className="h-3.5 w-3.5 mr-1.5" /> Fill in for them
                    </Button>
                </div>
            </div>
        </div>
    );
}

function ProfileSkeleton() {
    return (
        <div className="w-full px-1 py-3 md:px-3 xl:px-5">
            <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)]">
                <Skeleton className="h-[560px] rounded-3xl" />
                <div className="space-y-4">
                    <Skeleton className="h-12 rounded-2xl" />
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
                    <div className="grid gap-5 xl:grid-cols-12">
                        <Skeleton className="h-44 rounded-2xl xl:col-span-8" />
                        <Skeleton className="h-44 rounded-2xl xl:col-span-4" />
                        <Skeleton className="h-56 rounded-2xl xl:col-span-4" />
                        <Skeleton className="h-56 rounded-2xl xl:col-span-4" />
                        <Skeleton className="h-56 rounded-2xl xl:col-span-4" />
                    </div>
                </div>
            </div>
        </div>
    );
}
