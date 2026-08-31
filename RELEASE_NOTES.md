# 🚀 PROSync Release Notes - Build August 31, 2026

We are pleased to announce the latest updates for **PROSync**, focusing on enhanced material tagging with dynamic suggestions, alphanumeric search accuracy, authorized comment deletion, colleague directory access, categorized error management, and task schedule productivity improvements.

---

## ✨ Highlights

1. **🏷️ Dynamic Existing Materials Dropdown on `@material`**
   - **Unified Material Directory:** When typing `@material` in the comment box (or clicking the `@material` button), an autocomplete dropdown instantly displays all existing material names across the database (e.g. `AP300`, `Phenolic`, `ACM`, `Single Skin`, `Perforated`, `Terracotta`, `Plate`, `Zinc`, `Insulated`, `T&G`).
   - **Consistent Naming & Typo Prevention:** Users can select standard material names with 1-click or Enter/Tab key navigation, preventing fragmented duplicate entries.
   - **Custom Material Creation:** Typing a new/unique material name provides a 1-click `+ Add new material: "<name>"` option that automatically persists across the system.

2. **🔍 Alphanumeric & Material Search Fix (`AP300`)**
   - **Backend Search Integration:** Updated MongoDB queries in `getAllTasks` and `getCompletedTask` to search `materials`, `comments.text`, and `comments.materials` in addition to project, client, employee, and task type fields.
   - **Flawless Alphanumeric Matching:** Cleanly matches queries like `AP300`, `Phenolic`, `@material AP300`, and alphanumeric codes across both server-paginated and client-side tables.

3. **🗑️ Authorized Task Comment Deletion**
   - **Permissions:** Enabled comment deletion capability exclusively for **Super Developer** (role `Super Developer`) and **Nitin Chalke** (`nitin.chalke@stepron.com`).
   - **UI Confirmation:** Sleek inline confirmation prevents accidental deletions.
   - **Backend Recalculation & Audit Log:** Deleting a comment removes the entry, recalculates remaining material tags on the task, creates an immutable audit trail, and broadcasts live WebSocket updates across all connected sessions.

4. **👥 Colleague Directory & Dual View for Employees & Admins**
   - **View Switcher:** Switch seamlessly between **Compact Cards** and **Dense Details List** to see all employees on one screen.
   - **Read-Only Access:** Employees and Admins now have view-only access to browse fellow team members under the **"Colleague"** tab, while confidential fields, editing, and deletion controls are protected.
   - **Role-Based Tab Visibility:** Cleaned up "All Status" / "Inactive" and "Log Sheet" tabs for employees while keeping full Log Sheet management for Super Admins.

5. **⚠️ Read-Only Error Directory for Employees & Admins**
   - **Categorized Tabs:** Browse error codes by category tabs (e.g. *Estimation*, *Panel Department*, *Drafting*, etc.) with matching accent dots and live counters, with **"All Errors"** conveniently at the end.
   - **Smart Description Rendering:** Error descriptions only appear if added/non-empty.
   - **Copy & Search:** 1-click **Copy Error Code** and instant real-time search across codes, categories, and descriptions.

6. **🛡️ Role-Based Navigation Restrictions for Employees**
   - **Hidden Projects Page:** Hidden the **Projects** menu from sidebar navigation for standard Employees.
   - **Hidden Task Schedule:** Hidden the **Task Schedule** menu from sidebar navigation for standard Employees while preserving access for Admins and Super Admins.

7. **🎨 Task Schedule V2 Table & Legend Polish**
   - **Opaque Gradient Client Ribbons:** When grouped "Per Client", client ribbons now render with a full opaque theme gradient so text underneath never shows through when scrolling.
   - **Color Legend Refinements:** Removed "Extended" from the table legend and renamed "Pending" to "Not Started".

8. **📌 Sticky/Frozen Employee Column in Multi-Day Task Editor**
   - In the **Unified Task Editor** (`UnifiedTaskEditor.jsx`), the first columns (Delete icon, Employee Avatar, Name, Role selector) and the **Total** row header stay **frozen (sticky)** on the left edge with an opaque background, solid borders, and subtle drop shadow when scrolling horizontally across multi-day dates.

9. **📅 Interactive Date Picker in Employee Task History**
   - In `/employee/taskHistory` Calendar View, the date heading is now an interactive button that opens a **Popover Date Picker** with a visual month calendar, quick "Today" / "Yesterday" presets, and direct date input.
   - Added a **"Choose Day"** button directly to the Day View card for instant 1-click date picking.

---

## 📁 Key File Changes

- **[NEW]** `app/employee/components/ReadOnlyErrorList.jsx`: Read-only categorized Error Codes directory component.
- **[NEW]** `app/super-admin/taskScheduleV2/components/EmployeeTaskView.jsx`: Single date / date range employee task overview component.
- **[MODIFIED]** `app/components/TaskComments.jsx`: Dynamic `@material` suggestion popup, keyboard selection, custom material support, and authorized comment deletion for Super Developer and Nitin Chalke.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/TaskDataTable.jsx`: Material tags table badges, comment/material search matching in `globalFilterFn`, opaque client ribbons, and updated color legend.
- **[MODIFIED]** `src/models/taskModel/task.model.ts` (Backend): `materials` indexing on `Task` and `IComment`.
- **[MODIFIED]** `src/services/taskServices.ts` (Backend): Alphanumeric search matching on materials/comments in `getAllTasks` and `getCompletedTask`, `getDistinctMaterials`, and `deleteTaskComment` with material tag recalculation and audit logging.
- **[MODIFIED]** `src/controller/task.controller.ts` (Backend): `getDistinctMaterialsController` and `deleteTaskCommentController`.
- **[MODIFIED]** `src/router/task.routes.ts` (Backend): `GET /task/materials/distinct` and `DELETE /task/:taskId/comment/:commentId` routes.
- **[MODIFIED]** `app/employee/error/page.jsx`: Error List and Error Synopsis tab switcher.
- **[MODIFIED]** `app/super-admin/error/page.jsx`: Admin/SuperAdmin Error List and Synopsis tabs.
- **[MODIFIED]** `app/employee/taskHistory/page.jsx`: Interactive Popover Date Picker in Calendar Navigation & Day View.
- **[MODIFIED]** `app/super-admin/employee/components/Employee.jsx`: Card/List dual view, compact card redesign, employee view-only permissions.
- **[MODIFIED]** `app/super-admin/components/SideBar.jsx`: Colleague tab display, Projects & Task Schedule role hiding.
- **[MODIFIED]** `app/super-admin/components/NavBar.jsx`: Dynamic role breadcrumb navigation.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/UnifiedTaskEditor.jsx`: Sticky/frozen employee and total columns for horizontal scrolling.
- **[MODIFIED]** `step-track-main/Build`: Comprehensive build notes.
