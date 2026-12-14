/**
 * System Admin — Feedback post → IT project with versions (database side). Rules: ./systemAdmin.ts.
 *   trackPostAsProject  "Track as project": create / link an IT project and its v1 task
 *   addVersion          "+ New version": v2, v3… (old-system IT tasks with version + sourcePostId)
 *   syncPostFromVersions / onITTaskChanged   the post's status follows its versions
 *   postProject / projectTimeline            version timeline + history for the post page and the project
 */
import mongoose from "mongoose";
import ITTask from "../../models/taskModel/it.task.model";
import ITProject from "../../models/projectModel/it.project.model";
import ForumPost from "../../models/forumModel/forumPost.model";
import { effectiveStatus } from "../forum/feedback";
import { FeedbackError, setStatus } from "../forum/feedbackService";
import { itCategoryFor, nextVersion, postStatusFromVersions, sanitizeITExtras, versionLabel, releaseStats } from "./systemAdmin";

const isId = (v: any) => /^[a-f0-9]{24}$/i.test(String(v ?? ""));
const oid = (v: any) => new mongoose.Types.ObjectId(String(v));
const nameOf = (u: any) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.name || u?.email || "Someone";

async function topPost(id: string) {
    if (!isId(id)) throw new FeedbackError(400, "Invalid post id");
    const p: any = await ForumPost.findById(id).lean();
    if (!p || p.parentId) throw new FeedbackError(404, "Post not found");
    return p;
}

async function assigneeRow(assigneeId?: string) {
    if (!assigneeId || !isId(assigneeId)) return [];
    const Employee = (await import("../../models/employeeModel/employee.model")).default as any;
    const e: any = await Employee.findById(assigneeId).select("firstName lastName color").lean();
    if (!e) return [];
    return [{
        _id: e._id,
        name: nameOf(e),
        firstName: e.firstName || "",
        lastName: e.lastName || "",
        initial: (((e.firstName || "")[0] || "") + ((e.lastName || "")[0] || "")).toUpperCase() || "E",
        color: e.color || "#6B7280",
        workType: "Developer",
        workLogs: [],
    }];
}

interface VersionInput {
    title?: string;
    description?: string;
    assigneeId?: string;
    due?: string;
    priority?: string;
    linkedTo?: any;
    subTasks?: any[];
}

async function createVersion(project: any, post: any, input: VersionInput, user: any) {
    const existing: any[] = await ITTask.find({ sourcePostId: post._id }).select("version").lean();
    const version = nextVersion(existing.map((t) => t.version));
    const title = String(input.title || post.title || "Feedback").trim();
    const extras = sanitizeITExtras({
        category: project.category,
        description: input.description ?? String(post.content || ""),
        priority: input.priority || (post.impact === "High" ? "High" : "Normal"),
        dueDate: input.due || null,
        linkedTo: input.linkedTo || { kind: "office" },
        subTasks: input.subTasks || [],
        version,
        sourcePostId: String(post._id),
    });
    const { createITTask } = await import("../it.task.service");
    const res: any = await createITTask(
        {
            projectId: project._id,
            projectName: project.projectName,
            taskName: versionLabel(version, title),
            assignedDate: new Date(),
            taskStatus: "Not Started",
            employee: await assigneeRow(input.assigneeId),
            draftingHours: 0,
            recordOwnerId: user?._id,
            recordOwnerName: nameOf(user),
            modifiedBy: nameOf(user),
            ...extras,
        },
        user?._id
    );
    if (!res || typeof res === "string") throw new FeedbackError(400, res || "The task could not be created");
    return { taskId: String(res), version };
}

/** "Track as project" (Super / Admin): links or creates the IT project and creates v1. */
export async function trackPostAsProject(
    postId: string,
    input: VersionInput & { projectId?: string; projectName?: string },
    user: any
) {
    const p = await topPost(postId);
    if (p.linkedProjectId) throw new FeedbackError(409, "This post is already tracked as a project — add a new version instead");
    let project: any;
    if (input.projectId) {
        if (!isId(input.projectId)) throw new FeedbackError(400, "Invalid project");
        project = await ITProject.findOne({ _id: input.projectId, isDeleted: { $ne: true } }).lean();
        if (!project) throw new FeedbackError(404, "System Admin project not found");
    } else {
        const projectName = String(input.projectName || p.title || "").trim().slice(0, 200);
        if (projectName.length < 2) throw new FeedbackError(400, "Give the project a name");
        const created = await ITProject.create({
            projectName,
            description: String(p.content || "").slice(0, 500),
            category: itCategoryFor(p.topic || p.area || p.category, `${projectName} ${p.area || ""}`).slice(0, 50),
            createdBy: user?._id,
            updatedBy: user?._id,
            sourcePostId: p._id,
            projectKind: "development", // forum suggestions are development work
        });
        project = created.toObject();
    }
    await ForumPost.updateOne({ _id: p._id }, { $set: { linkedProjectId: project._id, linkedProjectName: project.projectName } });
    const v = await createVersion(project, p, input, user);
    await syncPostFromVersions(String(p._id), `Tracked as System Admin project "${project.projectName}" (v1 created)`, user);
    return { projectId: String(project._id), projectName: project.projectName, ...v };
}

/** "+ New version" on a tracked post: v2, v3… in the same project. */
export async function addVersion(postId: string, input: VersionInput, user: any) {
    const p = await topPost(postId);
    if (!p.linkedProjectId) throw new FeedbackError(400, "Track this post as a project first");
    const project: any = await ITProject.findById(p.linkedProjectId).lean();
    if (!project) throw new FeedbackError(404, "The linked System Admin project no longer exists");
    if (!String(input.title || "").trim()) throw new FeedbackError(400, "Describe what this version adds");
    const v = await createVersion(project, p, input, user);
    await syncPostFromVersions(String(p._id), `v${v.version} added: ${String(input.title).slice(0, 120)}`, user);
    return { projectId: String(project._id), ...v };
}

/** Moves the post to the status its versions imply. Declined posts and merged posts are left alone. */
export async function syncPostFromVersions(postId: string, note?: string, user?: any) {
    try {
        if (!isId(postId)) return;
        const p: any = await ForumPost.findById(postId).select("_id status isResolved mergedInto parentId").lean();
        if (!p || p.parentId || p.mergedInto) return;
        const current = effectiveStatus(p);
        if (current === "Declined") return;
        const versions: any[] = await ITTask.find({ sourcePostId: oid(postId) }).select("taskStatus version").lean();
        const to = postStatusFromVersions(versions);
        if (!to || (to === current && !note)) return;
        const auto =
            to === "Done" ? "All versions are complete" : to === "In progress" ? "Work has started on a version" : "Planned as a System Admin project";
        await setStatus(postId, to, note || auto, user || null, { system: !user });
    } catch (e) {
        console.error("[system-admin] post status sync failed:", (e as any)?.message || e);
    }
}

export async function onITTaskChanged(taskId: string) {
    if (!isId(taskId)) return;
    const t: any = await ITTask.findById(taskId).select("sourcePostId").lean();
    if (t?.sourcePostId) await syncPostFromVersions(String(t.sourcePostId));
}

const hoursOf = (t: any) => {
    let h = 0;
    for (const e of t.employee || []) for (const l of e.workLogs || []) h += Number(l.hours) || 0;
    return Math.round(h * 10) / 10;
};

function versionRow(t: any) {
    return {
        _id: String(t._id),
        version: t.version ?? null,
        taskName: t.taskName,
        taskStatus: t.taskStatus,
        priority: t.priority || "",
        category: t.category || "",
        assignedDate: t.assignedDate,
        dueDate: t.dueDate || null,
        completedAt: t.completedAt || null,
        createdAt: t.createdAt,
        people: (t.employee || []).map((e: any) => e.name || `${e.firstName || ""} ${e.lastName || ""}`.trim()).filter(Boolean),
        hours: hoursOf(t),
        subTasks: { total: (t.subTasks || []).length, done: (t.subTasks || []).filter((s: any) => s.status === "Done").length },
        sourcePostId: t.sourcePostId ? String(t.sourcePostId) : null,
    };
}

/** History: project created, versions created / completed, post status changes — newest first. */
function history(project: any, versions: any[], posts: any[]) {
    const ev: { at: any; kind: string; text: string; postId?: string; taskId?: string }[] = [];
    if (project?.createdAt) ev.push({ at: project.createdAt, kind: "project", text: `Project "${project.projectName}" created` });
    for (const v of versions) {
        ev.push({ at: v.createdAt, kind: "version", text: `${v.version ? `v${v.version}` : "Task"} created — ${v.taskName}`, taskId: v._id });
        if (v.completedAt) ev.push({ at: v.completedAt, kind: "done", text: `${v.version ? `v${v.version}` : "Task"} completed`, taskId: v._id });
    }
    for (const p of posts) {
        for (const h of p.statusHistory || []) {
            ev.push({ at: h.at, kind: "status", text: `${p.postNumber || "Post"}: ${h.from || "New"} → ${h.to}${h.note ? ` (${String(h.note).slice(0, 120)})` : ""}`, postId: String(p._id) });
        }
    }
    return ev.filter((e) => e.at).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 200);
}

const POST_FIELDS = "_id postNumber title status isResolved category area topic statusHistory voteCount createdAt authorName isAnonymous";

export async function projectTimeline(projectId: string) {
    if (!isId(projectId)) throw new FeedbackError(400, "Invalid project");
    const project: any = await ITProject.findById(projectId).lean();
    if (!project) throw new FeedbackError(404, "Project not found");
    const [tasks, posts] = await Promise.all([
        ITTask.find({ projectId: project._id }).sort({ version: 1, createdAt: 1 }).lean(),
        ForumPost.find({ linkedProjectId: project._id, parentId: null }).select(POST_FIELDS).lean(),
    ]);
    const versions = (tasks as any[]).map(versionRow);
    return {
        project: { _id: String(project._id), projectName: project.projectName, category: project.category, description: project.description, createdAt: project.createdAt, sourcePostId: project.sourcePostId ? String(project.sourcePostId) : null },
        versions,
        posts: (posts as any[]).map((p) => ({ _id: String(p._id), postNumber: p.postNumber, title: p.title, status: effectiveStatus(p), voteCount: p.voteCount || 0, author: p.isAnonymous ? "Anonymous" : p.authorName })),
        history: history(project, versions, posts as any[]),
    };
}

/** The project panel on a Feedback post (null when not tracked). */
export async function postProject(postId: string) {
    const p = await topPost(postId);
    if (!p.linkedProjectId) return null;
    return projectTimeline(String(p.linkedProjectId)).catch(() => null);
}

/** Release log: every version built from Feedback posts (newest first) with hours, people and revision counts. */
export async function releaseLog(months = 12) {
    const since = new Date();
    since.setMonth(since.getMonth() - Math.min(Math.max(Number(months) || 12, 1), 36));
    const tasks: any[] = await ITTask.find({ sourcePostId: { $ne: null } }).sort({ createdAt: -1 }).limit(500).lean();
    const postIds = [...new Set(tasks.map((t) => String(t.sourcePostId)))].filter(isId).map(oid);
    const projIds = [...new Set(tasks.map((t) => String(t.projectId || "")))].filter(isId).map(oid);
    const [posts, projects]: any[] = await Promise.all([
        ForumPost.find({ _id: { $in: postIds } }).select("title postNumber").lean(),
        ITProject.find({ _id: { $in: projIds } }).select("projectName").lean(),
    ]);
    const postBy = new Map<string, any>(posts.map((p: any) => [String(p._id), p]));
    const projBy = new Map<string, any>(projects.map((p: any) => [String(p._id), p]));
    const rows = tasks.map((t) => {
        const v = versionRow(t);
        return {
            ...v,
            version: v.version || 1,
            projectId: String(t.projectId || ""),
            projectName: projBy.get(String(t.projectId))?.projectName || "",
            postTitle: postBy.get(String(t.sourcePostId))?.title || "",
            postNumber: postBy.get(String(t.sourcePostId))?.postNumber || null,
            description: String(t.description || "").slice(0, 400),
        };
    });
    const inRange = rows.filter((r) => !r.completedAt || new Date(r.completedAt) >= since);
    return { stats: releaseStats(rows), releases: inRange.filter((r) => r.completedAt), inFlight: rows.filter((r) => !r.completedAt) };
}
