/**
 * 360° Survey — pure logic (no DB): answer validation and progress, template
 * sanitising, pair checks and all insight maths. Unit-tested directly.
 */

export const LOW_SAMPLE = 3;
export type Answers = Record<string, { value?: number | string; text?: string }>;

export const questionsOf = (tpl: any): any[] => (tpl?.sections || []).flatMap((s: any) => (s.questions || []).map((q: any) => ({ ...q, sectionKey: s.key, sectionTitle: s.title })));
export const ratingQuestions = (tpl: any) => questionsOf(tpl).filter((q) => q.type === "rating");

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

/** Keep only answers that match the form; returns the clean map. */
export function cleanAnswers(tpl: any, input: any): Answers {
    const out: Answers = {};
    const scaleMax = (tpl?.ratingScale || []).length || 5;
    for (const q of questionsOf(tpl)) {
        const a = input?.[q.key];
        if (!a || typeof a !== "object") continue;
        if (q.type === "rating") {
            const n = Number(a.value);
            if (Number.isInteger(n) && n >= 1 && n <= scaleMax) out[q.key] = { value: n };
        } else if (q.type === "single_choice") {
            const v = clip(a.value, 100);
            if (v === "__other") {
                if (q.allowOther) out[q.key] = { value: "__other", text: clip(a.text, 200) };
            } else if ((q.options || []).includes(v)) out[q.key] = { value: v };
        } else if (q.type === "text") {
            const t = clip(a.text ?? a.value, q.maxLength || 1000);
            if (t) out[q.key] = { text: t };
        }
    }
    return out;
}

const isAnswered = (q: any, a: any) => {
    if (!a) return false;
    if (q.type === "rating") return Number.isInteger(a.value);
    if (q.type === "single_choice") return a.value === "__other" ? String(a.text || "").trim().length >= 2 : !!a.value;
    return String(a.text || "").trim().length > 0;
};

/** Progress = answered required questions / required questions (optional text doesn't count). */
export function progressOf(tpl: any, answers: Answers) {
    const req = questionsOf(tpl).filter((q) => q.required);
    const done = req.filter((q) => isAnswered(q, answers[q.key])).length;
    return { answered: done, total: req.length, percent: req.length ? Math.round((done / req.length) * 100) : 100 };
}

/** Errors keyed by question key for a final submit. */
export function validateSubmission(tpl: any, answers: Answers) {
    const errors: Record<string, string> = {};
    for (const q of questionsOf(tpl)) {
        const a = answers[q.key];
        if (q.type === "single_choice" && a?.value === "__other" && String(a.text || "").trim().length < 2) {
            errors[q.key] = "Describe “Other”.";
            continue;
        }
        if (q.required && !isAnswered(q, a)) errors[q.key] = q.type === "rating" ? "Choose a rating." : q.type === "single_choice" ? "Choose an option." : "This answer is required.";
    }
    return { ok: Object.keys(errors).length === 0, errors };
}

const slug = (s: string, i: number) => `${String(s || "q").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "q"}_${i}`;

/** Validate + normalise a template coming from the form builder. */
export function sanitizeTemplate(input: any) {
    const errors: string[] = [];
    const name = clip(input?.name, 150);
    if (!name) errors.push("Form name is required.");
    const scale = (Array.isArray(input?.ratingScale) && input.ratingScale.length >= 2 ? input.ratingScale : [])
        .slice(0, 10)
        .map((s: any, i: number) => ({ value: i + 1, label: clip(s.label, 40) || `Level ${i + 1}`, short: clip(s.short, 6), guide: clip(s.guide, 200) }));
    if (scale.length < 2) errors.push("The rating scale needs at least 2 levels.");
    const usedKeys = new Set<string>();
    const sections = (Array.isArray(input?.sections) ? input.sections : []).slice(0, 30).map((s: any, si: number) => {
        const questions = (Array.isArray(s.questions) ? s.questions : []).slice(0, 60).map((q: any, qi: number) => {
            const type = ["rating", "single_choice", "text"].includes(q.type) ? q.type : "rating";
            let key = clip(q.key, 40).replace(/[^\w]/g, "") || slug(q.title, qi);
            while (usedKeys.has(key)) key = `${key}_${qi}`;
            usedKeys.add(key);
            const options = type === "single_choice" ? [...new Set((q.options || []).map((o: any) => clip(o, 100)).filter(Boolean))].slice(0, 30) : [];
            const title = clip(q.title, 200);
            if (!title) errors.push(`Section ${si + 1}, question ${qi + 1}: title is required.`);
            if (type === "single_choice" && options.length < 2) errors.push(`“${title || `Question ${qi + 1}`}”: add at least 2 options.`);
            return { key, title, prompt: clip(q.prompt, 600), type, required: q.required !== false, options, allowOther: type === "single_choice" && !!q.allowOther, maxLength: type === "text" ? Math.min(3000, Math.max(50, Number(q.maxLength) || 1000)) : undefined };
        });
        return { key: clip(s.key, 40).replace(/[^\w]/g, "") || `s${si + 1}`, title: clip(s.title, 120) || `Section ${si + 1}`, description: clip(s.description, 400), questions };
    }).filter((s: any) => s.questions.length);
    if (!sections.length) errors.push("Add at least one question.");
    if (!sections.some((s: any) => s.questions.some((q: any) => q.type === "rating"))) errors.push("Add at least one rating question.");
    return {
        ok: errors.length === 0,
        errors,
        clean: {
            name,
            description: clip(input?.description, 600),
            raterLabel: clip(input?.raterLabel, 60) || "Reviewer",
            subjectLabel: clip(input?.subjectLabel, 60) || "Employee",
            includeOverall: input?.includeOverall !== false,
            ratingScale: scale,
            sections,
        },
    };
}

/** Pairs: no self-rating, no duplicates; returns clean unique pairs and the rejects. */
export function checkPairs(pairs: { raterId: string; subjectId: string }[]) {
    const seen = new Set<string>();
    const clean: { raterId: string; subjectId: string }[] = [];
    const rejected: { raterId: string; subjectId: string; reason: string }[] = [];
    for (const p of pairs || []) {
        const r = String(p?.raterId || ""), s = String(p?.subjectId || "");
        if (!r || !s) { rejected.push({ raterId: r, subjectId: s, reason: "missing" }); continue; }
        if (r === s) { rejected.push({ raterId: r, subjectId: s, reason: "self" }); continue; }
        const k = `${r}|${s}`;
        if (seen.has(k)) { rejected.push({ raterId: r, subjectId: s, reason: "duplicate" }); continue; }
        seen.add(k);
        clean.push({ raterId: r, subjectId: s });
    }
    return { clean, rejected };
}

// ── Insights ───────────────────────────────────────────────────────────
const round = (n: number, d = 2) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sd = (xs: number[]) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)); };
function shuffle<T>(arr: T[]): T[] { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export const labelFor = (tpl: any, v: number | null) => {
    if (v === null || !Number.isFinite(v)) return "—";
    const s = tpl?.ratingScale || [];
    return s[Math.min(s.length - 1, Math.max(0, Math.round(v) - 1))]?.label || String(v);
};

/** Score of one response: the Overall question if the form has one, else the mean of all ratings. */
export function responseScore(tpl: any, answers: Answers): number | null {
    if (tpl?.includeOverall && Number.isInteger(answers.overall?.value)) return answers.overall!.value as number;
    const vals = ratingQuestions(tpl).filter((q) => q.key !== "overall").map((q) => answers[q.key]?.value).filter((v): v is number => Number.isInteger(v));
    return vals.length ? mean(vals) : null;
}

/**
 * responses: [{ subjectId, answers }] ; subjects: Map(id → { name, designation, ... })
 */
export function computeInsights(tpl: any, responses: { subjectId: string; answers: Answers }[], subjects: Map<string, any> = new Map()) {
    const rq = ratingQuestions(tpl).filter((q) => q.key !== "overall");
    const scaleLen = (tpl?.ratingScale || []).length || 5;
    const sectionsWithRatings: any[] = (tpl?.sections || []).filter((s: any) => (s.questions || []).some((q: any) => q.type === "rating" && q.key !== "overall"));
    const choiceQs = questionsOf(tpl).filter((q) => q.type === "single_choice");
    const textQs = questionsOf(tpl).filter((q) => q.type === "text");

    const questionStats = (list: { answers: Answers }[]) => rq.map((q) => {
        const vals = list.map((r) => r.answers[q.key]?.value).filter((v): v is number => Number.isInteger(v));
        const dist = Array.from({ length: scaleLen }, (_, i) => vals.filter((v) => v === i + 1).length);
        const good = vals.filter((v) => v >= Math.min(3, scaleLen)).length;
        return { key: q.key, title: q.title, prompt: q.prompt, section: q.sectionTitle, n: vals.length, avg: round(mean(vals)), sd: round(sd(vals)), dist, pctGoodOrBetter: vals.length ? Math.round((good / vals.length) * 100) : null };
    });
    type SectionAvg = { key: string; title: string; avg: number | null };
    const sectionAverages = (list: { answers: Answers }[]): SectionAvg[] => sectionsWithRatings.map((s: any) => {
        const vals = list.flatMap((r) => s.questions.filter((q: any) => q.type === "rating" && q.key !== "overall").map((q: any) => r.answers[q.key]?.value)).filter((v: any): v is number => Number.isInteger(v));
        return { key: s.key, title: s.title, avg: round(mean(vals)) };
    });
    const choiceCounts = (list: { answers: Answers }[]) => choiceQs.map((q) => {
        const counts: Record<string, number> = {};
        const others: string[] = [];
        for (const r of list) {
            const a = r.answers[q.key];
            if (!a?.value) continue;
            if (a.value === "__other") { counts.Other = (counts.Other || 0) + 1; if (a.text) others.push(String(a.text)); } else counts[String(a.value)] = (counts[String(a.value)] || 0) + 1;
        }
        const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
        return { key: q.key, title: q.title, counts: sorted.map(([option, count]) => ({ option, count })), top: sorted[0]?.[0] || null, otherTexts: shuffle(others) };
    });
    const commentsOf = (list: { answers: Answers }[]) => textQs.map((q) => ({ key: q.key, title: q.title, prompt: q.prompt, answers: shuffle(list.map((r) => r.answers[q.key]?.text).filter((t): t is string => !!t)) }));

    // Per person
    const bySubject = new Map<string, { answers: Answers }[]>();
    for (const r of responses) {
        const k = String(r.subjectId);
        if (!bySubject.has(k)) bySubject.set(k, []);
        bySubject.get(k)!.push(r);
    }
    const scores = responses.map((r) => responseScore(tpl, r.answers)).filter((v): v is number => v !== null);
    const companyAvg = round(mean(scores));

    const people = [...bySubject.entries()].map(([subjectId, list]) => {
        const qs = questionStats(list);
        const ranked = qs.filter((q) => q.avg !== null).sort((a, b) => (b.avg as number) - (a.avg as number));
        const personScores = list.map((r) => responseScore(tpl, r.answers)).filter((v): v is number => v !== null);
        const overall = round(mean(personScores));
        const allVals = list.flatMap((r) => rq.map((q) => r.answers[q.key]?.value)).filter((v): v is number => Number.isInteger(v));
        return {
            subjectId,
            subject: subjects.get(subjectId) || null,
            responses: list.length,
            lowSample: list.length < LOW_SAMPLE,
            overall,
            overallLabel: labelFor(tpl, overall),
            vsCompany: overall !== null && companyAvg !== null ? round(overall - companyAvg) : null,
            distribution: Array.from({ length: scaleLen }, (_, i) => allVals.filter((v) => v === i + 1).length),
            sections: sectionAverages(list),
            top: ranked.slice(0, 3),
            bottom: ranked.slice(-3).reverse(),
            questions: qs,
            choices: choiceCounts(list),
            comments: commentsOf(list),
        };
    }).sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1));

    const questions = questionStats(responses);
    const rankedQ = questions.filter((q) => q.avg !== null).sort((a, b) => (b.avg as number) - (a.avg as number));
    const allVals = responses.flatMap((r) => rq.map((q) => r.answers[q.key]?.value)).filter((v): v is number => Number.isInteger(v));
    return {
        responses: responses.length,
        companyAvg,
        companyLabel: labelFor(tpl, companyAvg),
        distribution: Array.from({ length: scaleLen }, (_, i) => allVals.filter((v) => v === i + 1).length),
        sections: sectionAverages(responses),
        questions,
        topQuestions: rankedQ.slice(0, 5),
        bottomQuestions: rankedQ.slice(-5).reverse(),
        choices: choiceCounts(responses),
        people,
    };
}
