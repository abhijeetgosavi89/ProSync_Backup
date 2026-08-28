# 🚀 PROSync Release Notes - Build August 28, 2026

We are pleased to announce the latest updates for **PROSync**, focusing on enhanced employee and colleague directory access, categorized error management, task editor productivity improvements, streamlined calendar navigation, and polished task schedule styling.

---

## ✨ Highlights

1. **👥 Colleague Directory & Dual View for Employees & Admins**
   - **View Switcher:** Switch seamlessly between **Compact Cards** and **Dense Details List** to see all employees on one screen.
   - **Read-Only Access:** Employees and Admins now have view-only access to browse fellow team members under the **"Colleague"** tab, while confidential fields, editing, and deletion controls are protected.
   - **Role-Based Tab Visibility:** Cleaned up "All Status" / "Inactive" and "Log Sheet" tabs for employees while keeping full Log Sheet management for Super Admins.

2. **⚠️ Read-Only Error Directory for Employees & Admins**
   - **Categorized Tabs:** Browse error codes by category tabs (e.g. *Estimation*, *Panel Department*, *Drafting*, etc.) with matching accent dots and live counters, with **"All Errors"** conveniently at the end.
   - **Smart Description Rendering:** Error descriptions only appear if added/non-empty.
   - **Copy & Search:** 1-click **Copy Error Code** and instant real-time search across codes, categories, and descriptions.
   - **Page Integration:** Direct tab switcher between **Error List** and personal **Error Synopsis** on `/employee/error` and `/super-admin/error`.

3. **🛡️ Role-Based Navigation Restrictions for Employees**
   - **Hidden Projects Page:** Hidden the **Projects** menu from sidebar navigation for standard Employees.
   - **Hidden Task Schedule:** Hidden the **Task Schedule** menu from sidebar navigation for standard Employees while preserving access for Admins and Super Admins.

4. **🎨 Task Schedule V2 Table & Legend Polish**
   - **Opaque Gradient Client Ribbons:** When grouped "Per Client", client ribbons now render with a full opaque theme gradient so text underneath never shows through when scrolling.
   - **Color Legend Refinements:** Removed "Extended" from the table legend and renamed "Pending" to "Not Started".

5. **📌 Sticky/Frozen Employee Column in Multi-Day Task Editor**
   - In the **Unified Task Editor** (`UnifiedTaskEditor.jsx`), the first columns (Delete icon, Employee Avatar, Name, Role selector) and the **Total** row header stay **frozen (sticky)** on the left edge with an opaque background, solid borders, and subtle drop shadow when scrolling horizontally across multi-day dates.

6. **📅 Interactive Date Picker in Employee Task History**
   - In `/employee/taskHistory` Calendar View, the date heading is now an interactive button that opens a **Popover Date Picker** with a visual month calendar, quick "Today" / "Yesterday" presets, and direct date input.
   - Added a **"Choose Day"** button directly to the Day View card for instant 1-click date picking.

7. **🏷️ `@material` Tagging in Task Comments & Instant Material Search**
   - **Interactive Comment Box:** Type `@material <name>` (e.g. `@material AP300`, `@Material Phenolic`) with smart autocomplete helper, quick presets (`+AP300`, `+Phenolic`, `+ACM`, etc.), and a 1-click **`@material`** button in the comment toolbar.
   - **Rich Visual Material Badges:** `@material <name>` comments render as distinct, bold emerald **Material Badges** with tag icons for crystal-clear readability.
   - **Smart Task Schedule Search:** The **"Search tasks..."** box in the Task Schedule table matches material tags (e.g. searching `ap300`, `phenolic`, `@material AP300`), full comment history, and displays tagged material pills directly under the Project column, while keeping all existing searches (Project Name, Number, Linked Projects, Client, Type, Teams, Coordinators) working flawlessly.
   - **Backend Extraction & Indexing:** Backend automatically extracts and indexes `@material` tags directly into MongoDB `Task.materials` for lightning-fast queries.

8. **📊 Task Schedule V2 Employee Overview**
   - Introduced `EmployeeTaskView.jsx` supporting single-day and date-range views, approved leave status correlation, and workload capacity tracking.

---

## 📁 Key File Changes

- **[NEW]** `app/employee/components/ReadOnlyErrorList.jsx`: Read-only categorized Error Codes directory component.
- **[NEW]** `app/super-admin/taskScheduleV2/components/EmployeeTaskView.jsx`: Single date / date range employee task overview component.
- **[MODIFIED]** `app/components/TaskComments.jsx`: `@material` autocomplete, quick insertion button, and rich badge rendering in task comments.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/TaskDataTable.jsx`: Material tags table badges, comment/material search matching in `globalFilterFn`, opaque client ribbons, and updated color legend.
- **[MODIFIED]** `src/models/taskModel/task.model.ts` (Backend): `materials` indexing on `Task` and `IComment`.
- **[MODIFIED]** `src/services/taskServices.ts` (Backend): Automatic extraction of `@material` tags and `$addToSet` persistence on task comments.
- **[MODIFIED]** `app/employee/error/page.jsx`: Error List and Error Synopsis tab switcher.
- **[MODIFIED]** `app/super-admin/error/page.jsx`: Admin/SuperAdmin Error List and Synopsis tabs.
- **[MODIFIED]** `app/employee/taskHistory/page.jsx`: Interactive Popover Date Picker in Calendar Navigation & Day View.
- **[MODIFIED]** `app/super-admin/employee/components/Employee.jsx`: Card/List dual view, compact card redesign, employee view-only permissions.
- **[MODIFIED]** `app/super-admin/components/SideBar.jsx`: Colleague tab display, Projects & Task Schedule role hiding.
- **[MODIFIED]** `app/super-admin/components/NavBar.jsx`: Dynamic role breadcrumb navigation.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/UnifiedTaskEditor.jsx`: Sticky/frozen employee and total columns for horizontal scrolling.
- **[MODIFIED]** `step-track-main/Build`: Comprehensive build notes.
