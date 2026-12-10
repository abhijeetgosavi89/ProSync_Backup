/**
 * Task Review Form rules — reviewer eligibility for Admin, Super Admin, QC / Task Leader, and employees.
 * Run: npx ts-node --transpile-only src/scripts/tests/taskReviewRules.test.ts
 */
import assert from "assert";
import { reviewerRole, isAdmin, isSuperAdmin } from "../../services/taskReview/rules";

let passed = 0;
const t = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log("ok -", name);
};

const sampleTask = (clientName: string, employees: any[]) => ({
    project: { clientName, projectName: "Test Project", projectNumber: "P-100" },
    employee: employees,
});

t("Admin role is recognized case-insensitively", () => {
    assert.strictEqual(isAdmin({ userRole: "Admin" }), true);
    assert.strictEqual(isAdmin({ userRole: "admin" }), true);
    assert.strictEqual(isAdmin({ role: "Admin" }), true);
    assert.strictEqual(isAdmin({ userRole: "employee" }), false);
    assert.strictEqual(isAdmin({ userRole: "Super" }), false);
});

t("Super Admin role is recognized case-insensitively", () => {
    assert.strictEqual(isSuperAdmin({ userRole: "Super" }), true);
    assert.strictEqual(isSuperAdmin({ userRole: "Super Developer" }), true);
    assert.strictEqual(isSuperAdmin({ userRole: "Super Admin" }), true);
    assert.strictEqual(isSuperAdmin({ userRole: "Admin" }), false);
});

t("Admin can fill QC review form when not listed on the task", () => {
    const admin = { _id: "u1", userRole: "Admin", assignedClients: ["CQ Structural", "SHA"] };
    const task = sampleTask("CQ Structural", [{ _id: "u2", workType: "Designer" }]);
    assert.deepStrictEqual(reviewerRole(admin, task), { ok: true, role: "Admin" });
});

t("Admin can fill QC review form regardless of assignedClients", () => {
    const admin = { _id: "u1", userRole: "Admin", assignedClients: ["CQ Structural", "SHA", "Modern Design"] };
    const otherClientTask = sampleTask("Unassigned Client Corp", [{ _id: "u1", workType: "Designer" }]);
    assert.deepStrictEqual(reviewerRole(admin, otherClientTask), { ok: true, role: "Admin" });

    const noAssignedClientsAdmin = { _id: "u1", userRole: "admin", assignedClients: [] };
    assert.deepStrictEqual(reviewerRole(noAssignedClientsAdmin, otherClientTask), { ok: true, role: "Admin" });
});

t("Admin assigned as Designer or Record Owner can fill QC review form", () => {
    const admin = { _id: "u1", userRole: "Admin" };
    assert.deepStrictEqual(
        reviewerRole(admin, sampleTask("SHA", [{ _id: "u1", workType: "Designer" }])),
        { ok: true, role: "Admin" }
    );
    assert.deepStrictEqual(
        reviewerRole(admin, sampleTask("SHA", [{ _id: "u1", workType: "Record Owner" }])),
        { ok: true, role: "Admin" }
    );
});

t("Admin assigned as QC / Task Leader keeps their task workType role", () => {
    const admin = { _id: "u1", userRole: "Admin" };
    assert.deepStrictEqual(
        reviewerRole(admin, sampleTask("SHA", [{ _id: "u1", workType: "QC+Record Owner" }])),
        { ok: true, role: "QC+Record Owner" }
    );
});

t("Super Admin can fill QC review form on any task", () => {
    const superUser = { _id: "u9", userRole: "Super" };
    assert.deepStrictEqual(
        reviewerRole(superUser, sampleTask("Any Client", [{ _id: "u2", workType: "Designer" }])),
        { ok: true, role: "Super Admin" }
    );
});

t("Regular employee can only fill QC review form when assigned as QC or Task Leader", () => {
    const emp = { _id: "u2", userRole: "employee" };
    assert.deepStrictEqual(
        reviewerRole(emp, sampleTask("SHA", [{ _id: "u2", workType: "Designer" }])),
        { ok: false, role: null }
    );
    assert.deepStrictEqual(
        reviewerRole(emp, sampleTask("SHA", [{ _id: "u3", workType: "Designer" }])),
        { ok: false, role: null }
    );
    assert.deepStrictEqual(
        reviewerRole(emp, sampleTask("SHA", [{ _id: "u2", workType: "QC Member" }])),
        { ok: true, role: "QC Member" }
    );
    assert.deepStrictEqual(
        reviewerRole(emp, sampleTask("SHA", [{ _id: "u2", workType: "Record Owner+Task Leader" }])),
        { ok: true, role: "Record Owner+Task Leader" }
    );
});

console.log(`${passed} passed`);
