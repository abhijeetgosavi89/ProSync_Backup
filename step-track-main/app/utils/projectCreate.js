import moment from "moment";
import { GetCall, PostCall } from "@/app/assets/apicall";

/**
 * Create a project of any kind and return the full project object in the same shape the
 * project picker (SelectProjectModal) uses, so Add Task can carry on with it straight away.
 *
 *   kind: "live" | "training" | "management" | "it"
 *
 * Uses the same endpoints and payloads as the Projects page forms
 * (AddProject / AddTrainingProject / AddManagementProject / AddITProject).
 * Returns { project } on success or { error, status, existing? } on failure.
 */
export async function createProject(kind, data, user) {
    const token = user?.token;
    try {
        if (kind === "live") {
            const payload = {
                projectDate: data.projectDate || moment().format("YYYY-MM-DD"),
                projectName: data.projectName.trim(),
                projectNumber: data.projectNumber.trim(),
                clientName: data.client?.name || "",
                clientId: data.client?._id || "",
                clientDepartment: data.department || "",
                projectType: data.orderType || "",
                description: data.description || "",
                createdBy: user?._id,
                isDeleted: false,
            };
            const res = await PostCall("project", payload, token, { suppressErrorToast: true });
            if (res?.status === 409) return { error: "A project with this number already exists", status: 409 };
            if (res?.status !== 201) return { error: res?.data?.message || "Could not create the project", status: res?.status };
            const id = res.data?.projectId;
            const full = await GetCall(`project/${id}`, "", token, { suppressErrorToast: true });
            const project = full?.status === 200 && full.data?._id ? full.data : { _id: id, ...payload };
            return { project: { ...project, isTrainingProject: false, isManagementProject: false, isITProject: false } };
        }

        if (kind === "training") {
            const payload = {
                projectName: data.projectName.trim(),
                clientName: data.client?.name,
                clientId: data.client?._id,
                createdBy: user?._id,
            };
            const res = await PostCall("training-project", payload, token, { suppressErrorToast: true });
            if (res?.status === 409) return { error: `A training project named “${payload.projectName}” already exists for this client`, status: 409 };
            if (res?.status !== 201) return { error: res?.data?.message || "Could not create the training project", status: res?.status };
            const id = res.data?.projectId;
            const full = await GetCall(`training-project/${id}`, "", token, { suppressErrorToast: true });
            const p = full?.status === 200 && full.data?._id ? full.data : { _id: id, ...payload };
            return {
                project: {
                    ...p, isTrainingProject: true, isManagementProject: false, isITProject: false,
                    projectNumber: p.projectNumber || `TRAIN-${String(p._id || "").slice(-6).toUpperCase() || "XXX"}`,
                },
            };
        }

        if (kind === "management" || kind === "it" || kind === "dev") {
            const isItLike = kind === "it" || kind === "dev";
            const payload = { projectName: data.projectName.trim(), description: (data.description || "").trim(), category: data.category || (isItLike ? "Software" : "General") };
            if (kind === "dev") payload.projectKind = "development";
            const res = await PostCall(isItLike ? "it-project/create" : "management-project/create", payload, token, { suppressErrorToast: true });
            if (res?.status !== 200 && res?.status !== 201) return { error: res?.data?.message || "Could not create the project", status: res?.status };
            const p = res.data?.project || { ...payload, _id: res.data?._id };
            const prefix = isItLike ? "IT" : "MGMT";
            return {
                project: {
                    ...p,
                    isTrainingProject: false,
                    isManagementProject: kind === "management",
                    isITProject: isItLike,
                    ...(isItLike ? { projectKind: kind === "dev" ? "development" : "support" } : {}),
                    projectNumber: `${prefix}-${String(p._id || "").slice(-6).toUpperCase() || "XXX"}`,
                    clientName: p.category || (kind === "dev" ? "Development" : kind === "it" ? "IT Support" : "Management"),
                },
            };
        }
        return { error: "Unknown project type" };
    } catch (e) {
        return { error: e?.response?.data?.message || e?.message || "Could not create the project", status: e?.response?.status };
    }
}

/** Live projects with this number (case-insensitive), for the duplicate check. */
export async function findProjectsByNumber(number, user) {
    const n = String(number || "").trim();
    if (!n) return [];
    try {
        const res = await GetCall(`project/check?number=${encodeURIComponent(n)}`, "", user?.token, { suppressErrorToast: true });
        return res?.status === 200 && Array.isArray(res.data?.projects) ? res.data.projects : [];
    } catch {
        return [];
    }
}
