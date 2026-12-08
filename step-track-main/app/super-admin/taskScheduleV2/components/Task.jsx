"use client";
import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from "react";
import { toast } from "sonner";
import { useSelector } from "react-redux";
import { ClipboardList } from "lucide-react";
import { getPermissions } from "@/app/utilities/permissions";
import { useTasks, useCompletedTasks, useTaskMutations, useITTasks, useCompletedITTasks } from "@/app/hooks/useTaskData";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { useTheme } from "@/app/components/ThemeProvider";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

// Lazy-load heavy components — saves ~500–700ms from the initial page render
// These are large files (UnifiedTaskEditor: 180KB, EnhancedModernTaskView: 85KB)
// They are only needed after the user lands on the page, so we can defer their download.
const UnifiedTaskEditor = lazy(() => import("./UnifiedTaskEditor"));
const QuickCloneDialog = lazy(() => import("./QuickCloneDialog"));
const EnhancedModernTaskView = lazy(() => import("./EnhancedModernTaskView"));


/**
 * Task Schedule V2 - Simplified Live Tasks View with Glass Effect
 * Modern UI with theme integration and professional glass styling
 */
function Task() {
  const user = useSelector((state) => state.user.user);
  const TASK_SCHEDULE_PAGE_LIMIT = 100; // Reduced from 300 — virtualizer makes 300 pointless; cuts backend load by 3x
  const COMPLETED_TASK_FETCH_LIMIT = 100;
  // UI State - defined first so we can use them in useTasks
  const [addEmployeeModal, setAddEmployeeModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [completeModal, setCompleteModal] = useState(false);
  const [quickCloneModal, setQuickCloneModal] = useState(false);
  const [cloneTaskItem, setCloneTaskItem] = useState(null);

  const [tasksPage, setTasksPage] = useState(1);
  const [tasksLimit, setTasksLimit] = useState(100);
  const [completedPage, setCompletedPage] = useState(1);
  const [completedLimit, setCompletedLimit] = useState(100);

  // Search & Filters state
  // The "committed" search term actually sent to the API (debounced from user input)
  const [searchTerm, setSearchTerm] = useState("");
  const [inputSearch, setInputSearch] = useState(""); // raw, instant UI value
  const debounceRef = useRef(null);
  // Deep link: /taskScheduleV2?search=@material AP300 (e.g. from the Material Library) opens pre-searched.
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("search");
    if (s) { setInputSearch(s); setSearchTerm(s); }
  }, []);

  const [quickFilter, setQuickFilter] = useState("all");
  /** ISO yyyy-MM-dd range for completed-task API (null = all time). Set by Task Schedule date picker. */
  const [completedApiRange, setCompletedApiRange] = useState(null);

  // React Query hooks for data fetching
  // Pause auto-refresh when any modal is open to prevent losing unsaved changes
  const isAnyModalOpen = addEmployeeModal || deleteModal || completeModal || quickCloneModal;
  const isSuperUser = user?.userRole === 'Super' || user?.userRole === 'Super Developer';

  const { data: tasksResponse, isLoading: tasksLoading, refetch: refetchTasks } = useTasks({
    page: tasksPage,
    limit: Math.min(tasksLimit, TASK_SCHEDULE_PAGE_LIMIT),
    search: searchTerm,
    quickFilter: quickFilter, // ✅ Pass quickFilter to fetch corresponding server-filtered tasks
  });
  const { data: completedResponse, isLoading: completedTasksLoading } = useCompletedTasks({
    page: completedPage,
    limit: completedLimit,
    startDate: completedApiRange?.startDate,
    endDate: completedApiRange?.endDate,
    search: searchTerm,
  });

  const { data: itTasksResponse, isLoading: itTasksLoading, refetch: refetchITTasks } = useITTasks({
    page: tasksPage,
    limit: Math.min(tasksLimit, TASK_SCHEDULE_PAGE_LIMIT),
    search: searchTerm,
    quickFilter: quickFilter,
    enabled: isSuperUser,
  });

  const { data: completedITResponse, isLoading: completedITTasksLoading } = useCompletedITTasks({
    page: completedPage,
    limit: completedLimit,
    startDate: completedApiRange?.startDate,
    endDate: completedApiRange?.endDate,
    search: searchTerm,
    enabled: isSuperUser,
  });

  // Reset active tasks page to 1 when quickFilter changes to prevent out-of-bounds page views
  useEffect(() => {
    setTasksPage(1);
  }, [quickFilter]);

  // Reset page to 1 whenever any filter/search changes
  useEffect(() => {
    setTasksPage(1);
    setCompletedPage(1);
  }, [searchTerm]);

  useEffect(() => {
    setCompletedPage(1);
  }, [completedApiRange?.startDate, completedApiRange?.endDate]);

  // Debounced search handler: update UI immediately, commit to API after 400ms idle
  const handleSearchChange = useCallback((val) => {
    setInputSearch(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSearchTerm(val);
    }, 400);
  }, []);

  const handleCompletedApiRangeChange = useCallback((range) => {
    setCompletedApiRange(range);
  }, []);
  const { completeTask, deleteTask } = useTaskMutations();

  // Theme integration
  const { theme, currentColors } = useTheme();
  const isDark = theme === "dark";

  // Theme-derived colors
  const primaryColor = currentColors?.primary
    ? `hsl(${currentColors.primary})`
    : "#3B82F6";
  const secondaryColor = currentColors?.secondary
    ? `hsl(${currentColors.secondary})`
    : "#06B6D4";

  // Glass effect style
  const glassStyle = {
    background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)",
    boxShadow: isDark ? "0 8px 32px rgba(0, 0, 0, 0.3)" : "0 8px 32px rgba(0, 0, 0, 0.1)"
  };

  // UI State
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  // addEmployeeModal already defined above for pauseRefresh
  const [realTimeUserData, setRealTimeUserData] = useState([]);
  const [forPurpose, setForPurpose] = useState("add");

  // Delete/Complete modals - already defined above for pauseRefresh
  const [deleteTaskItem, setDeleteTaskItem] = useState(null);
  const [completeTaskItem, setCompleteTaskItem] = useState(null);

  // Get permissions for live tasks
  const liveTaskPermissions = getPermissions(user, "live-tasks");

  // Handle task completion with confirmation
  const handleCompleteTask = (task) => {
    if (!liveTaskPermissions.canEdit) {
      toast.error("Access Denied", {
        description: "You don't have permission to complete tasks",
      });
      return;
    }

    if (task.draftingStatus === "Completed") {
      toast.warning("Already Completed", {
        description: "This task is already marked as completed",
      });
      return;
    }

    setCompleteTaskItem(task);
    setCompleteModal(true);
  };

  // Confirm and execute task completion
  const confirmCompleteTask = () => {
    if (completeTaskItem) {
      completeTask.mutate(completeTaskItem);
      setCompleteModal(false);
      setCompleteTaskItem(null);
    }
  };

  // Handle task deletion
  const handleDelete = async (taskItem) => {
    if (!liveTaskPermissions.canDelete) {
      toast.error("Access Denied", {
        description: "You don't have permission to delete tasks",
      });
      return;
    }

    if (!taskItem) return;

    const taskId = taskItem._id?.toString?.() || taskItem._id;
    if (!taskId) {
      toast.error("Cannot delete task", { description: "Task id is missing" });
      return;
    }

    // Only tasks from the old it_tasks collection use the it-task endpoint; IT tasks on the main engine (domain "it") don't.
    const isIT = taskItem.domain !== "it" && (
      taskItem.isITTask === true
      || taskItem.project?.isITProject === true
      || taskItem.project?.projectType?.toLowerCase?.() === "it"
      || taskItem.scheduleType?.toLowerCase?.() === "it");

    deleteTask.mutate({ id: taskId, isIT }, {
      onSuccess: () => {
        setDeleteModal(false);
        setDeleteTaskItem(null);
        refetchTasks();
        if (isSuperUser) refetchITTasks();
      }
    });
  };

  // Handle edit task
  const handleModernEdit = (task) => {
    if (!liveTaskPermissions.canEdit) {
      toast.error("Access Denied", {
        description: "You don't have permission to edit tasks",
      });
      return;
    }

    setSelectedEmployee(task);
    setForPurpose("edit");
    setAddEmployeeModal(true);
  };

  // Handle add task
  const handleAddTask = () => {
    if (!liveTaskPermissions.canAdd) {
      toast.error("Access Denied", {
        description: "You don't have permission to add tasks",
      });
      return;
    }

    setForPurpose("add");
    setAddEmployeeModal(true);
  };

  // Handle quick clone
  const handleQuickClone = (task) => {
    if (!liveTaskPermissions.canAdd) {
      toast.error("Access Denied", {
        description: "You don't have permission to clone tasks",
      });
      return;
    }

    setCloneTaskItem(task);
    setQuickCloneModal(true);
  };

  // Prepare data for rendering
  const liveTasks = useMemo(() => {
    const standard = tasksResponse?.tasks || [];
    if (isSuperUser && itTasksResponse?.tasks) {
      return [...standard, ...itTasksResponse.tasks];
    }
    return standard;
  }, [tasksResponse, itTasksResponse, isSuperUser]);

  const completedTasks = useMemo(() => {
    const standard = completedResponse?.tasks || [];
    if (isSuperUser && completedITResponse?.tasks) {
      return [...standard, ...completedITResponse.tasks];
    }
    return standard;
  }, [completedResponse, completedITResponse, isSuperUser]);

  // Memoized stats — prevent recomputation on every modal/theme re-render
  const flatTasks = useMemo(() => liveTasks.flatMap(dept => dept.tasks || []), [liveTasks]);
  const flatCompleted = useMemo(() => completedTasks.flatMap(dept => dept.tasks || []), [completedTasks]);
  const stats = useMemo(() => ({
    total: flatTasks.length + flatCompleted.length,
    active: flatTasks.filter(t => t.draftingStatus !== "Completed").length,
    inProgress: flatTasks.filter(t => t.draftingStatus === "In Progress").length,
    completed: flatCompleted.length,
  }), [flatTasks, flatCompleted]);

  // Check permission
  if (!liveTaskPermissions.canView) {
    return (
      <div
        className="flex flex-col items-center justify-center py-20 rounded-2xl m-4"
        style={glassStyle}
      >
        <ClipboardList className={`w-16 h-16 ${isDark ? 'text-gray-500' : 'text-gray-400'} mb-4`} />
        <p className={`text-lg font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>Access Denied</p>
        <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
          You don't have permission to view this section
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 p-1 h-full w-full relative overflow-hidden flex-1 min-h-0">
      {/* Background gradient decoration */}
      <div
        className="absolute bottom-0 left-0 right-0 h-64 pointer-events-none"
        style={{
          background: `linear-gradient(180deg, transparent 0%, ${primaryColor}15 50%, ${secondaryColor}25 100%)`,
          borderRadius: "50% 50% 0 0",
          transform: "scaleX(1.5)"
        }}
      />


      {/* Enhanced Modern Task View */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col h-full overflow-hidden">
        <Suspense fallback={
          <div className="flex items-center justify-center h-64 rounded-xl bg-gray-100 dark:bg-gray-800/50 animate-pulse">
            <div className="text-gray-400 text-sm">Loading task view…</div>
          </div>
        }>
          <EnhancedModernTaskView
            tasks={liveTasks}
            completedTasks={completedTasks}
            loading={tasksLoading || completedTasksLoading || (isSuperUser && (itTasksLoading || completedITTasksLoading))}
            reLoad={() => {
              refetchTasks();
              if (isSuperUser) refetchITTasks();
            }}
            realTimeUserData={realTimeUserData}
            setRealTimeUserData={setRealTimeUserData}
            onEdit={handleModernEdit}
            onDelete={(task) => {
              setDeleteModal(true);
              setDeleteTaskItem(task);
            }}
            onComplete={handleCompleteTask}
            onAddTask={handleAddTask}
            onQuickClone={handleQuickClone}
            canAdd={liveTaskPermissions.canAdd}
            currentUser={user}
            permissions={liveTaskPermissions}
            searchTerm={inputSearch}
            onSearchChange={handleSearchChange}
            quickFilter={quickFilter}
            onQuickFilterChange={setQuickFilter}
            // Pagination props
            activePage={tasksPage}
            onActivePageChange={setTasksPage}
            activeLimit={tasksLimit}
            onActiveLimitChange={setTasksLimit}
            activeTotalCount={tasksResponse?.totalCount || 0}
            
            completedPage={completedPage}
            onCompletedPageChange={setCompletedPage}
            completedLimit={completedLimit}
            onCompletedLimitChange={setCompletedLimit}
            completedTotalCount={(completedResponse?.totalCount || 0) + (completedITResponse?.noOfRecord || 0)}
            onCompletedApiRangeChange={handleCompletedApiRangeChange}

            glassStyle={glassStyle}
            isDark={isDark}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
          />
        </Suspense>
      </div>

      {/* Add/Edit Task Modal */}
      {liveTaskPermissions.canAdd && addEmployeeModal && (
        <Suspense fallback={null}>
          <UnifiedTaskEditor
            For={forPurpose}
            employee={selectedEmployee}
            isOpen={addEmployeeModal}
            setSelectedEmployee={setSelectedEmployee}
            onClose={() => {
              setAddEmployeeModal(false);
              setSelectedEmployee(null);
            }}
            reLoad={() => {
              refetchTasks();
              if (isSuperUser) refetchITTasks();
            }}
            realTimeUserData={realTimeUserData}
            wsRef={""}
            globalDateRange={completedApiRange}
          />
        </Suspense>
      )}

      {/* Delete Confirmation Modal */}
      {liveTaskPermissions.canDelete && (
        <DeleteConfirm
          isOpen={deleteModal}
          onClose={() => setDeleteModal(false)}
          handelDelete={() => handleDelete(deleteTaskItem)}
          deleteLoading={deleteTask.isPending}
        />
      )}

      {/* Complete Task Confirmation Modal */}
      <ConfirmDialog
        isOpen={completeModal}
        onClose={() => {
          setCompleteModal(false);
          setCompleteTaskItem(null);
        }}
        onConfirm={confirmCompleteTask}
        title="Mark Task as Complete?"
        description={`Are you sure you want to mark "${completeTaskItem?.project?.projectName || 'this task'}" as completed? This action cannot be undone.`}
        confirmText="Yes, Complete"
        cancelText="Cancel"
        variant="success"
      />

      {/* Quick Clone Dialog */}
      {liveTaskPermissions.canAdd && (
        <Suspense fallback={null}>
          <QuickCloneDialog
            isOpen={quickCloneModal}
            onClose={() => {
              setQuickCloneModal(false);
              setCloneTaskItem(null);
            }}
            originalTask={cloneTaskItem}
            reLoad={() => {
              refetchTasks();
              if (isSuperUser) refetchITTasks();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
export default isAuth(Task, ["admin", "super", "super developer", "employee"]);
