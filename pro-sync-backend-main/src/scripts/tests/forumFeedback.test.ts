/**
 * Feedback & Ideas hub — pure rules.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/forumFeedback.test.ts
 */
import assert from "assert";
import {
    effectiveStatus, canManageFeedback, trendingScore, sortStage, presentPost, keywords, unionIds,
    itSubCategoryFor, notifiesVoters, isFeedbackStatus, escapeRx, truthyFlag, topicOf, needsResponseCutoff, TYPE_LABELS, FORUM_CATEGORIES,
} from "../../services/forum/feedback";

let passed = 0;
const t = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log("ok -", name);
};

t("old post without status: derived from isResolved", () => {
    assert.strictEqual(effectiveStatus({ isResolved: true }), "Done");
    assert.strictEqual(effectiveStatus({ isResolved: false }), "New");
    assert.strictEqual(effectiveStatus({}), "New");
    assert.strictEqual(effectiveStatus(null), "New");
});

t("explicit status wins; unknown status falls back", () => {
    assert.strictEqual(effectiveStatus({ status: "Planned", isResolved: true }), "Planned");
    assert.strictEqual(effectiveStatus({ status: "Bogus", isResolved: true }), "Done");
    assert.ok(isFeedbackStatus("In progress"));
    assert.ok(!isFeedbackStatus("Resolved"));
});

t("only Admin / Super manage feedback", () => {
    assert.ok(canManageFeedback("Super"));
    assert.ok(canManageFeedback("Super Developer"));
    assert.ok(canManageFeedback("Admin"));
    assert.ok(!canManageFeedback("employee"));
    assert.ok(!canManageFeedback(undefined));
});

t("trending: more votes rank higher; newer ranks higher at equal votes", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    const day = new Date("2026-12-03T12:00:00Z");
    const week = new Date("2026-11-27T12:00:00Z");
    assert.ok(trendingScore(10, 0, day, now) > trendingScore(2, 0, day, now));
    assert.ok(trendingScore(5, 0, day, now) > trendingScore(5, 0, week, now));
    assert.ok(trendingScore(0, 0, now, now) > 0);
});

t("sort stages keep pinned first", () => {
    for (const s of ["top", "trending", "latest", "mostReplied", "mostReacted", undefined]) {
        assert.strictEqual(Object.keys(sortStage(s))[0], "isPinned");
    }
    assert.ok("voteCount" in sortStage("top"));
    assert.ok("_score" in sortStage("trending"));
});

const me = "64b000000000000000000001";
const other = "64b000000000000000000002";

t("presentPost: viewer flags, arrays removed", () => {
    const p = presentPost({ _id: "x", authorId: me, votes: [me, other], followers: [other], voteCount: 2, isResolved: false }, me);
    assert.strictEqual(p.hasVoted, true);
    assert.strictEqual(p.isFollowing, false);
    assert.strictEqual(p.followerCount, 1);
    assert.strictEqual(p.voteCount, 2);
    assert.strictEqual(p.isMine, true);
    assert.strictEqual(p.votes, undefined);
    assert.strictEqual(p.followers, undefined);
    assert.strictEqual(p.effectiveStatus, "New");
});

t("presentPost: voteCount falls back to votes length (old posts)", () => {
    assert.strictEqual(presentPost({ votes: [me] }, other).voteCount, 1);
    assert.strictEqual(presentPost({}, other).voteCount, 0);
});

t("anonymous post hides the author from everyone, but the author still knows it's theirs", () => {
    const raw = { authorId: me, authorName: "Real Name", authorInitial: "R", authorRole: "employee", isAnonymous: true };
    const forOther = presentPost(raw, other);
    assert.strictEqual(forOther.authorName, "Anonymous");
    assert.strictEqual(forOther.authorId, null);
    assert.strictEqual(forOther.isMine, false);
    const forMe = presentPost(raw, me);
    assert.strictEqual(forMe.authorName, "Anonymous");
    assert.strictEqual(forMe.isMine, true);
});

t("replies by the anonymous author are anonymous; others' replies are not", () => {
    const byAuthor = presentPost({ authorId: me, authorName: "Real Name" }, other, { anonymousAuthorId: me });
    assert.strictEqual(byAuthor.authorName, "Anonymous");
    const byOther = presentPost({ authorId: other, authorName: "Admin A" }, other, { anonymousAuthorId: me });
    assert.strictEqual(byOther.authorName, "Admin A");
});

t("keywords: lower-case, long words, no stop words, de-duplicated", () => {
    assert.deepStrictEqual(keywords("Add Excel export to the Gantt page please, Excel!"), ["excel", "export", "gantt"]);
    assert.deepStrictEqual(keywords(""), []);
});

t("escapeRx makes user text safe in a regex", () => {
    const rx = new RegExp(escapeRx("a+b (c)?"));
    assert.ok(rx.test("a+b (c)?"));
});

t("merge: union of ids without duplicates, order kept", () => {
    assert.deepStrictEqual(unionIds([me], [other, me]).map(String), [me, other]);
    assert.deepStrictEqual(unionIds(undefined as any, [me]).map(String), [me]);
});

t("IT sub-category from post type", () => {
    assert.strictEqual(itSubCategoryFor("Bug Report"), "Bug");
    assert.strictEqual(itSubCategoryFor("Suggestion"), "Feature");
    assert.strictEqual(itSubCategoryFor("Feedback"), "Improvement");
});

t("voters are told about Planned and Done only", () => {
    assert.ok(notifiesVoters("Done"));
    assert.ok(notifiesVoters("Planned"));
    assert.ok(!notifiesVoters("Under review"));
});

t("form flags", () => {
    assert.ok(truthyFlag("true") && truthyFlag("1") && truthyFlag(true));
    assert.ok(!truthyFlag("false") && !truthyFlag(undefined) && !truthyFlag("0"));
});

t("topics: explicit, old ProSync area, or Other; presented on the post", () => {
    assert.deepStrictEqual(topicOf({ topic: "Office & Facilities", subTopic: "Pantry" } as any), { topic: "Office & Facilities", subTopic: "Pantry" });
    assert.deepStrictEqual(topicOf({ area: "Reports" }), { topic: "ProSync", subTopic: "Reports" });
    assert.deepStrictEqual(topicOf({}), { topic: "Other", subTopic: "" });
    assert.strictEqual(presentPost({ area: "Leave", votes: [], followers: [] }, null).topic, "ProSync");
});

t("needs response: 2 working days back, Sunday skipped", () => {
    // Tue 08-Dec-2026 10:00 UTC -> Sat 05-Dec (Mon, Sun skipped... Tue-1=Mon, Mon-1=Sun skipped, Sun-1=Sat)
    assert.strictEqual(needsResponseCutoff(new Date("2026-12-08T10:00:00Z")).toISOString().slice(0, 10), "2026-12-05");
    assert.strictEqual(needsResponseCutoff(new Date("2026-12-10T10:00:00Z")).toISOString().slice(0, 10), "2026-12-08");
});

t("every stored type has a label (Tool / Purchase request is new)", () => {
    for (const c of FORUM_CATEGORIES) assert.ok(TYPE_LABELS[c], c);
    assert.strictEqual(TYPE_LABELS.Suggestion, "Idea");
});

console.log(`${passed} passed`);
