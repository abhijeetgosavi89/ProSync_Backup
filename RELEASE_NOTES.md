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

7. **📊 Task Schedule V2 Employee Overview**
   - Introduced `EmployeeTaskView.jsx` supporting single-day and date-range views, approved leave status correlation, and workload capacity tracking.

---

## 📁 Key File Changes

- **[NEW]** `app/employee/components/ReadOnlyErrorList.jsx`: Read-only categorized Error Codes directory component.
- **[NEW]** `app/super-admin/taskScheduleV2/components/EmployeeTaskView.jsx`: Single date / date range employee task overview component.
- **[MODIFIED]** `app/employee/error/page.jsx`: Error List and Error Synopsis tab switcher.
- **[MODIFIED]** `app/super-admin/error/page.jsx`: Admin/SuperAdmin Error List and Synopsis tabs.
- **[MODIFIED]** `app/employee/taskHistory/page.jsx`: Interactive Popover Date Picker in Calendar Navigation & Day View.
- **[MODIFIED]** `app/super-admin/employee/components/Employee.jsx`: Card/List dual view, compact card redesign, employee view-only permissions.
- **[MODIFIED]** `app/super-admin/components/SideBar.jsx`: Colleague tab display, Projects & Task Schedule role hiding.
- **[MODIFIED]** `app/super-admin/components/NavBar.jsx`: Dynamic role breadcrumb navigation.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/TaskDataTable.jsx`: Opaque client ribbons & updated color legend (Removed Extended, Pending -> Not Started).
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/UnifiedTaskEditor.jsx`: Sticky/frozen employee and total columns for horizontal scrolling.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/AddEmpModel.jsx`: Team member selection and search enhancements.
- **[MODIFIED]** `app/super-admin/taskScheduleV2/components/EnhancedModernTaskView.jsx`: Modern task view improvements.
- **[MODIFIED]** `step-track-main/Build`: Comprehensive build notes.
