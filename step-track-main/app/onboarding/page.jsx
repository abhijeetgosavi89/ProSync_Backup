"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { AnimatePresence, motion } from "framer-motion";
import {
    Hand, Phone, MapPin, Siren, Fingerprint, Briefcase, Sparkles, Mountain, Smile, ClipboardCheck,
    ArrowLeft, ArrowRight, Check, Cloud, CloudOff, Loader2, LogOut, PartyPopper, MessageSquarePlus, UserRound, Clock,
} from "lucide-react";
import { GetCall, PutCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { updateUser } from "@/app/redux/userSlice";
import useClearSession from "@/components/hooksandhoc/useClearSession";
import { ConfettiCelebration } from "@/app/components/profile/ProfileEnhancements";
import { AccentButton, useAccent, TextArea } from "./components/ui";
import { WelcomeStep, ContactStep, validateContact, AddressStep, validateAddress, EmergencyStep, validateEmergency } from "./steps/BasicSteps";
import { IdentityStep, validateIdentity } from "./steps/IdentityStep";
import { ExperienceStep, ExpertiseStep, ChallengesStep } from "./steps/CareerSteps";
import { AboutStep, ReviewStep } from "./steps/PersonalSteps";
import { isValidAadhaar, isValidPan, isValidAccount } from "@/lib/validations/indianIds";

/**
 * Onboarding wizard — required for every employee until submitted.
 * Autosaves (debounced) to PUT /hr/me/private and resumes at the last step.
 */

const STEPS = [
    { key: "welcome", title: "Welcome", subtitle: "Let's get you set up", icon: Hand, Component: WelcomeStep },
    { key: "contact", title: "Contact details", subtitle: "How we can reach you", icon: Phone, Component: ContactStep, validate: validateContact, required: true },
    { key: "address", title: "Address", subtitle: "Where you live", icon: MapPin, Component: AddressStep, validate: validateAddress, required: true },
    { key: "emergency", title: "Emergency contacts", subtitle: "Who we call if something happens", icon: Siren, Component: EmergencyStep, validate: validateEmergency, required: true },
    { key: "identity", title: "Identity & bank", subtitle: "For payroll and compliance", icon: Fingerprint, Component: IdentityStep, validate: validateIdentity, required: true },
    { key: "experience", title: "Experience", subtitle: "Where you've worked and studied", icon: Briefcase, Component: ExperienceStep },
    { key: "expertise", title: "Expertise", subtitle: "What you're great at", icon: Sparkles, Component: ExpertiseStep },
    { key: "challenges", title: "Challenges & growth", subtitle: "Where you want to go", icon: Mountain, Component: ChallengesStep },
    { key: "about", title: "About you", subtitle: "The human behind the work", icon: Smile, Component: AboutStep },
    { key: "review", title: "Review & submit", subtitle: "Check everything once", icon: ClipboardCheck, Component: ReviewStep },
];

const SERVER_FIELD_STEP = { phone: 1, personalEmail: 1, dateOfBirth: 1, address: 2, emergency: 3, aadhaar: 4, pan: 4, bank: 4, bankAccount: 4 };
const SECRET_KEYS = ["aadhaar", "pan", "bankAccount"];

/** Server record → editable form state (secrets start empty; masked values live in `profile.identity`). */
function toForm(p) {
    return {
        officialEmail: p.officialEmail || p.employee?.email || "",
        personalEmail: p.personalEmail || "",
        phone: p.phone || "",
        altPhone: p.altPhone || "",
        employee: {
            dateOfBirth: p.employee?.dateOfBirth || "",
            gender: p.employee?.gender || "",
            color: p.employee?.color || "",
        },
        bloodGroup: p.bloodGroup || "",
        maritalStatus: p.maritalStatus || "",
        addresses: p.addresses || { current: {}, permanent: {}, sameAsCurrent: false },
        emergencyContacts: p.emergencyContacts || [],
        bank: p.bank || {},
        aadhaar: "", pan: "", bankAccount: "", bankAccountConfirm: "",
        experience: p.experience || { previousCompanies: [] },
        education: p.education || [],
        expertise: p.expertise || [],
        tools: p.tools || [],
        certifications: p.certifications || [],
        languages: p.languages || [],
        challenges: p.challenges || {},
        growth: p.growth || { learningInterests: [] },
        workStyle: p.workStyle || {},
        about: p.about || { hobbies: [], interests: [] },
        advancedPersonal: p.advancedPersonal || {},
    };
}

export default function OnboardingPage() {
    const user = useSelector((s) => s.user?.user);
    const dispatch = useDispatch();
    const router = useRouter();
    const clearSession = useClearSession();
    const a = useAccent();

    const [profile, setProfile] = useState(null);
    const [data, setData] = useState(null);
    const [step, setStep] = useState(0);
    const [dir, setDir] = useState(1);
    const [errors, setErrors] = useState({});
    const [skipped, setSkipped] = useState([]);
    const [consent, setConsent] = useState(false);
    const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [deferring, setDeferring] = useState(false);

    const dirty = useRef(new Set());
    const timer = useRef(null);
    const dataRef = useRef(null);
    const stepRef = useRef(0);
    const skippedRef = useRef([]);
    dataRef.current = data;
    stepRef.current = step;
    skippedRef.current = skipped;

    const dashboard = ["super", "admin", "super developer"].includes(String(user?.userRole || "").toLowerCase()) ? "/super-admin" : "/employee";

    // ─── Load ────────────────────────────────────────────────────────
    useEffect(() => {
        if (!user?.token) return;
        GetCall("hr/me/private", null, user.token, { suppressErrorToast: true })
            .then((res) => {
                const p = res?.data?.profile;
                setProfile(p);
                setData(toForm(p));
                setStep(Math.min(p?.onboarding?.currentStep || 0, STEPS.length - 1));
                setSkipped(p?.onboarding?.skippedSteps || []);
            })
            .catch(() => setLoadError(true));
    }, [user?.token]);

    // ─── Autosave ────────────────────────────────────────────────────
    const flush = useCallback(async (extra = {}) => {
        clearTimeout(timer.current);
        const d = dataRef.current;
        if (!d || !user?.token) return true;
        const payload = { currentStep: stepRef.current, skippedSteps: skippedRef.current, ...extra };
        dirty.current.forEach((k) => { payload[k] = d[k]; });
        const sent = new Set(dirty.current);
        dirty.current.clear();
        setSaveState("saving");
        try {
            const res = await PutCall("hr/me/private", payload, user.token, { suppressErrorToast: true });
            if (res?.data?.profile) setProfile(res.data.profile);
            setSaveState("saved");
            return true;
        } catch (err) {
            sent.forEach((k) => { if (!SECRET_KEYS.includes(k)) dirty.current.add(k); });
            setSaveState("error");
            const field = err?.response?.data?.field;
            if (field) setErrors((e) => ({ ...e, [field]: err.userMessage || err?.response?.data?.message }));
            else toastApiError(err, "Couldn't save");
            return false;
        }
    }, [user?.token]);

    const schedule = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => flush(), 1500);
    }, [flush]);

    useEffect(() => () => clearTimeout(timer.current), []);
    useEffect(() => {
        const beforeUnload = (e) => { if (dirty.current.size) { flush(); e.preventDefault(); } };
        window.addEventListener("beforeunload", beforeUnload);
        return () => window.removeEventListener("beforeunload", beforeUnload);
    }, [flush]);

    const set = useCallback((key, value) => {
        setData((d) => {
            const next = { ...d, [key]: value };
            // Secrets are only sent once they're valid, so half-typed numbers never hit the server.
            if (key === "aadhaar") { if (isValidAadhaar(value)) dirty.current.add("aadhaar"); }
            else if (key === "pan") { if (isValidPan(value)) dirty.current.add("pan"); }
            else if (key === "bankAccount" || key === "bankAccountConfirm") {
                if (isValidAccount(next.bankAccount) && next.bankAccount === next.bankAccountConfirm) dirty.current.add("bankAccount");
                else dirty.current.delete("bankAccount");
            } else dirty.current.add(key);
            return next;
        });
        setErrors((e) => (Object.keys(e).length ? {} : e));
        schedule();
    }, [schedule]);

    const setEmployee = useCallback((patch) => set("employee", { ...(dataRef.current?.employee || {}), ...patch }), [set]);

    // ─── Navigation ──────────────────────────────────────────────────
    const stepStatus = useMemo(() => {
        if (!data) return {};
        return Object.fromEntries(STEPS.map((s, i) => {
            if (s.validate) return [i, Object.keys(s.validate(data, profile)).length === 0];
            return [i, i < step && !skipped.includes(i)];
        }));
    }, [data, profile, step, skipped]);

    const go = async (target) => {
        if (target === step) return;
        setDir(target > step ? 1 : -1);
        setErrors({});
        setStep(target);
        stepRef.current = target;
        window.scrollTo({ top: 0, behavior: "smooth" });
        await flush();
    };

    const next = async () => {
        const s = STEPS[step];
        const errs = s.validate ? s.validate(data, profile) : {};
        if (Object.keys(errs).length) {
            setErrors(errs);
            return;
        }
        if (skipped.includes(step)) setSkipped((x) => x.filter((n) => n !== step));
        await go(Math.min(step + 1, STEPS.length - 1));
    };

    const skip = async () => {
        setSkipped((x) => [...new Set([...x, step])]);
        skippedRef.current = [...new Set([...skippedRef.current, step])];
        await go(step + 1);
    };

    const deadline = profile?.onboarding?.deadlineAt ? new Date(profile.onboarding.deadlineAt) : null;
    const pastDeadline = !!deadline && deadline <= new Date();
    const deadlineLabel = deadline ? deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : null;

    /** Save & finish later: keeps progress, lets them use the app until the deadline. */
    const finishLater = async () => {
        setDeferring(true);
        const saved = await flush();
        if (!saved) { setDeferring(false); return; }
        try {
            const res = await PostCall("hr/me/private/defer", {}, user.token, { suppressErrorToast: true });
            const f = res?.data?.flags || {};
            dispatch(updateUser({
                onboardingRequired: false,
                onboardingPending: true,
                onboardingDeadline: f.onboardingDeadline || res?.data?.deadline,
                onboardingProgress: f.onboardingProgress,
            }));
            const { addToast } = await import("@heroui/toast");
            addToast({ title: "Progress saved", description: deadlineLabel ? `Finish your profile by ${deadlineLabel}. Resume anytime from your profile.` : "Resume anytime from your profile.", color: "success" });
            router.replace(dashboard);
        } catch (err) {
            toastApiError(err, "Couldn't save for later");
        } finally {
            setDeferring(false);
        }
    };

    const submit = async () => {
        const firstBad = STEPS.findIndex((s) => s.validate && Object.keys(s.validate(data, profile)).length);
        if (firstBad >= 0) {
            await go(firstBad);
            setErrors(STEPS[firstBad].validate(data, profile));
            return;
        }
        setSubmitting(true);
        const saved = await flush();
        if (!saved) { setSubmitting(false); return; }
        try {
            const res = await PostCall("hr/me/private/submit", { consent: true }, user.token, { suppressErrorToast: true });
            setProfile(res?.data?.profile);
            dispatch(updateUser({ onboardingRequired: false, onboardingStatus: "submitted" }));
            setDone(true);
        } catch (err) {
            const missing = err?.response?.data?.missing;
            if (missing?.length) {
                const target = Math.min(...missing.map((m) => SERVER_FIELD_STEP[m.key] ?? 9));
                await go(target);
            }
            toastApiError(err, "Couldn't submit yet");
        } finally {
            setSubmitting(false);
        }
    };

    // Enter = Next (except in textareas / inputs that handle Enter themselves).
    const onKeyDown = (e) => {
        if (e.key !== "Enter" || e.defaultPrevented || e.target.tagName === "TEXTAREA" || e.target.tagName === "BUTTON") return;
        if (step < STEPS.length - 1) { e.preventDefault(); next(); }
    };

    // ─── Screens ─────────────────────────────────────────────────────
    if (loadError) {
        return <CenterCard><p className="text-foreground font-semibold">We couldn&apos;t load your profile.</p><p className="text-sm text-muted-foreground mt-1">Check your connection and refresh the page.</p></CenterCard>;
    }
    if (!data) {
        return <CenterCard><Loader2 className="h-8 w-8 animate-spin mx-auto" style={{ color: a.solid }} /><p className="text-sm text-muted-foreground mt-3">Preparing your onboarding…</p></CenterCard>;
    }
    if (done) return <DoneScreen user={user} onContinue={() => router.replace(dashboard)} />;
    if (profile?.onboarding?.status === "submitted") return <AlreadySubmitted user={user} dashboard={dashboard} router={router} />;

    const S = STEPS[step];
    const progress = Math.round((step / (STEPS.length - 1)) * 100);

    return (
        <div className="min-h-screen flex bg-background" onKeyDown={onKeyDown}>
            {/* ── Left rail (desktop) ─────────────────────────────── */}
            <aside className="hidden lg:flex w-80 shrink-0 flex-col border-r border-border bg-card/60">
                <div className={`bg-gradient-to-br ${a.gradient} p-6 text-white`}>
                    <p className="text-xs font-semibold uppercase tracking-widest opacity-80">ProSync</p>
                    <p className="text-xl font-bold mt-1">Your onboarding</p>
                    <div className="mt-4 h-2 rounded-full bg-white/25 overflow-hidden">
                        <motion.div className="h-full bg-white rounded-full" animate={{ width: `${progress}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                    </div>
                    <p className="text-xs mt-2 opacity-90">{progress}% · step {step + 1} of {STEPS.length}</p>
                </div>
                <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                    {STEPS.map((s, i) => {
                        const active = i === step;
                        const complete = stepStatus[i] && i !== step;
                        const isSkipped = skipped.includes(i);
                        return (
                            <button
                                key={s.key}
                                onClick={() => (i < step || stepStatus[i - 1] || i === 0 ? go(i) : null)}
                                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${active ? "" : "hover:bg-muted"}`}
                                style={active ? { background: a.soft } : undefined}
                            >
                                <span
                                    className={`h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold border ${complete ? "border-transparent bg-emerald-500 text-white" : active ? "border-transparent text-white" : "border-border text-muted-foreground"}`}
                                    style={active && !complete ? { background: a.solid } : undefined}
                                >
                                    {complete ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                                </span>
                                <span className="min-w-0">
                                    <span className={`block text-sm truncate ${active ? "font-semibold text-foreground" : "text-foreground/80"}`}>{s.title}</span>
                                    <span className="block text-[11px] text-muted-foreground">
                                        {s.required ? "Required" : "Optional"}{isSkipped ? " · skipped" : ""}
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </nav>
                <div className="m-3 space-y-1">
                    {!pastDeadline && (
                        <button onClick={finishLater} disabled={deferring} className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50">
                            <Clock className="h-4 w-4" /> Save & finish later
                            {deadlineLabel && <span className="ml-auto text-[11px] text-muted-foreground">by {deadlineLabel}</span>}
                        </button>
                    )}
                    <button onClick={async () => { await flush(); await clearSession(); window.location.href = "/"; }} className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                        <LogOut className="h-4 w-4" /> Save & sign out
                    </button>
                </div>
            </aside>

            {/* ── Main ─────────────────────────────────────────────── */}
            <main className="flex-1 flex flex-col min-w-0">
                {/* Mobile progress */}
                <div className="lg:hidden h-1.5 bg-muted">
                    <motion.div className="h-full" style={{ background: a.solid }} animate={{ width: `${progress}%` }} />
                </div>

                <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background/85 backdrop-blur px-5 sm:px-8 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: a.soft, color: a.solid }}><S.icon className="h-5 w-5" /></span>
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Step {step + 1} of {STEPS.length}</p>
                            <h1 className="text-lg font-bold text-foreground truncate">{S.title}</h1>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <SavePill state={saveState} />
                        {!pastDeadline && (
                            <button onClick={finishLater} disabled={deferring} className="lg:hidden inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50">
                                <Clock className="h-3.5 w-3.5" /> Later
                            </button>
                        )}
                    </div>
                </header>
                {pastDeadline && (
                    <div className="border-b border-amber-200 bg-amber-50 px-5 sm:px-8 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        Your onboarding deadline ({deadlineLabel}) has passed — please complete it now. Need more time? Ask HR to extend it.
                    </div>
                )}

                <div className="flex-1 px-5 sm:px-8 py-8">
                    <div className="max-w-2xl mx-auto">
                        <p className="text-sm text-muted-foreground mb-6">{S.subtitle}</p>
                        <AnimatePresence mode="wait" custom={dir}>
                            <motion.div
                                key={S.key}
                                custom={dir}
                                initial={{ opacity: 0, x: dir * 40 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: dir * -40 }}
                                transition={{ duration: 0.25, ease: "easeOut" }}
                            >
                                <S.Component
                                    data={data}
                                    set={set}
                                    setEmployee={setEmployee}
                                    errors={errors}
                                    profile={profile}
                                    user={user}
                                    goTo={go}
                                    consent={consent}
                                    setConsent={setConsent}
                                    stepStatus={stepStatus}
                                />
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>

                <footer className="sticky bottom-0 border-t border-border bg-background/90 backdrop-blur px-5 sm:px-8 py-3">
                    <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <AccentButton variant="outline" onClick={() => go(step - 1)} disabled={step === 0}>
                                <ArrowLeft className="h-4 w-4" /> Back
                            </AccentButton>
                            {!pastDeadline && (
                                <button onClick={finishLater} disabled={deferring} className="hidden sm:inline-flex items-center gap-1.5 px-3 h-11 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50" title={deadlineLabel ? `You can finish until ${deadlineLabel}` : undefined}>
                                    {deferring ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />} Save & finish later
                                </button>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            {!S.required && S.key !== "welcome" && S.key !== "review" && (
                                <button onClick={skip} className="px-3 h-11 text-sm text-muted-foreground hover:text-foreground">Skip for now</button>
                            )}
                            {S.key === "review" ? (
                                <AccentButton onClick={submit} disabled={!consent || submitting}>
                                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Submit profile
                                </AccentButton>
                            ) : (
                                <AccentButton onClick={next}>
                                    {step === 0 ? "Let's start" : "Continue"} <ArrowRight className="h-4 w-4" />
                                </AccentButton>
                            )}
                        </div>
                    </div>
                </footer>
            </main>
        </div>
    );
}

function SavePill({ state }) {
    const map = {
        idle: null,
        saving: { icon: Loader2, text: "Saving…", cls: "text-muted-foreground", spin: true },
        saved: { icon: Cloud, text: "All changes saved", cls: "text-emerald-600 dark:text-emerald-400" },
        error: { icon: CloudOff, text: "Not saved — retrying on next change", cls: "text-red-600 dark:text-red-400" },
    };
    const s = map[state];
    if (!s) return null;
    return (
        <span className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs ${s.cls}`}>
            <s.icon className={`h-3.5 w-3.5 ${s.spin ? "animate-spin" : ""}`} /> {s.text}
        </span>
    );
}

function CenterCard({ children }) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
            <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-xl">{children}</div>
        </div>
    );
}

function DoneScreen({ user, onContinue }) {
    const a = useAccent();
    useEffect(() => {
        const t = setTimeout(onContinue, 6000);
        return () => clearTimeout(t);
    }, [onContinue]);
    return (
        <CenterCard>
            <ConfettiCelebration trigger duration={4000} />
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14 }}>
                <span className="mx-auto h-20 w-20 rounded-3xl flex items-center justify-center text-white shadow-lg" style={{ background: a.solid }}>
                    <PartyPopper className="h-10 w-10" />
                </span>
            </motion.div>
            <h1 className="text-2xl font-bold text-foreground mt-5">You&apos;re all set, {user?.firstName}! 🎉</h1>
            <p className="text-sm text-muted-foreground mt-2">Your profile is saved and shared securely with HR. Welcome aboard.</p>
            <AccentButton className="mt-6 w-full" onClick={onContinue}>Go to my dashboard <ArrowRight className="h-4 w-4" /></AccentButton>
        </CenterCard>
    );
}

function AlreadySubmitted({ user, dashboard, router }) {
    const [asking, setAsking] = useState(false);
    const [message, setMessage] = useState("");
    const [sending, setSending] = useState(false);
    const a = useAccent();
    const send = async () => {
        setSending(true);
        try {
            await PostCall("hr/me/private/change-request", { message }, user.token, { suppressErrorToast: true });
            const { addToast } = await import("@heroui/toast");
            addToast({ title: "Request sent", description: "HR will update your details.", color: "success" });
            setAsking(false);
            setMessage("");
        } catch (err) {
            toastApiError(err, "Couldn't send");
        } finally {
            setSending(false);
        }
    };
    return (
        <CenterCard>
            <span className="mx-auto h-16 w-16 rounded-2xl flex items-center justify-center" style={{ background: a.soft, color: a.solid }}><Check className="h-8 w-8" /></span>
            <h1 className="text-xl font-bold text-foreground mt-4">Your onboarding is complete</h1>
            <p className="text-sm text-muted-foreground mt-1">Your details are locked. HR can update them — just tell them what changed.</p>
            {asking ? (
                <div className="mt-5 text-left space-y-3">
                    <TextArea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. I moved house — new address is…" />
                    <div className="flex gap-2">
                        <AccentButton variant="outline" className="flex-1" onClick={() => setAsking(false)}>Cancel</AccentButton>
                        <AccentButton className="flex-1" disabled={!message.trim() || sending} onClick={send}>Send to HR</AccentButton>
                    </div>
                </div>
            ) : (
                <div className="mt-6 grid gap-2">
                    <AccentButton onClick={() => router.push(`${dashboard}/profile`)}><UserRound className="h-4 w-4" /> View my profile</AccentButton>
                    <AccentButton variant="outline" onClick={() => setAsking(true)}><MessageSquarePlus className="h-4 w-4" /> Request a change</AccentButton>
                    <button onClick={() => router.push(dashboard)} className="text-sm text-muted-foreground hover:text-foreground mt-1">Back to dashboard</button>
                </div>
            )}
        </CenterCard>
    );
}
