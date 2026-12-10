/* eslint-disable react-hooks/exhaustive-deps */
"use client";
import { Button } from "@heroui/button";
import {
  addToast,
  Autocomplete,
  AutocompleteItem,
  Checkbox,
  Chip,
  DatePicker,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  useDisclosure,
} from "@heroui/react";
import { format } from "date-fns";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { parseDate } from "@internationalized/date";
import { GetCall, PostCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { CgClose } from "react-icons/cg";
import { IoChevronBack, IoChevronForward } from "react-icons/io5";
import { IoMdAdd } from "react-icons/io";
import AddEmpModel from "./AddEmpModel";
import SelectProjectModal from "./SelectProjectModal";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import { types } from "../../projects/components/AddProject";
import { MdAnalytics, MdPerson } from "react-icons/md";
import LiveEmpHours from "./LiveEmpHours";
import WorkLogs from "./WorkLogs";
import { getPermissions } from "@/app/utilities/permissions";
import debounce from "./debounce";
import { isErrorSelectable } from "./errorSelectable";
import TaskReviewFormDialog from "@/app/components/taskReview/TaskReviewFormDialog";

const PRIORITY = ["High", "Normal", "Low"];
const DIFFICULTY = ["Easy", "Moderate", "Complex"];
const TASK_TYPE = ["RWK by Co.", "RWK by Designer", "RWK by Client", "New"];
const DRAFTING_STATUS = ["Not Started", "In Progress", "Completed", "On Hold"];
const LEADING_BY = [
  "Designer",
  "Record Owner",
  "Task Leader",
  "QC Member",
  "QC+Task Leader",
  "QC+Record Owner",
  "Record Owner+Task Leader",
];

const AddTaskModal = ({
  isOpen,
  onClose,
  For,
  employee,
  setSelectedEmployee,
  reLoad,
  realTimeUserData,
  wsRef,
}) => {
  const user = useSelector((state) => state.user.user);

  // Get permissions
  const taskPermissions = getPermissions(user?.userRole, "live-tasks");

  // State management
  const [loading, setLoading] = useState(false);
  const [employeeList, setEmployee] = useState([]);
  const [errorList, setErrorList] = useState([]);
  const [selectProjectModal, setSelectProjectModal] = useState(false);
  const [empIsOpen, setEmpIsOpen] = useState(false);
  const [realTimeUserDataModel, setRealTimeUserDataModel] = useState(false);

  // Multi-step modal state (for edit mode)
  const [currentStep, setCurrentStep] = useState("schedule");
  const [savedTask, setSavedTask] = useState(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // ✅ Ref to access WorkLogs save function
  const workLogsSaveRef = useRef(null);

  // 📋 Task Review Form: shown when Status changes to "Completed".
  const initialStatusRef = useRef(null); // status the task had when the modal opened
  const [review, setReview] = useState({ open: false, kind: null, required: false });
  const [reviewErrors, setReviewErrors] = useState(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const reviewSubmittedRef = useRef(false);
  const saveFnsRef = useRef({}); // latest save handlers (avoid stale taskData in the dialog callback)

  const [taskData, setTaskData] = useState({
    assignDate: parseDate(format(new Date(), "yyyy-MM-dd")),
    taskType: "New",
    taskFor: "live",
    priority: "High",
    orderType: ["Takeoff"],
    draftingStatus: "In Progress",
    qCStatus: "Pending",
    dueDateByClient: null,
    taskDeliveryDate: null,
    isTaskDelivered: false,
    queryRfi: false,
    projectLogSheet: false,
    difficultyLevel: "Moderate",
    scheduleType: "live",
    employee: [],
    draftingHours: 0,
    qcHours: 0,
    logSheetLink: "",
    coordinatorId: null,
  });

  const [coordinatorList, setCoordinatorList] = useState([]);
  const [coordinatorLoading, setCoordinatorLoading] = useState(false);
  const [coordinatorSearch, setCoordinatorSearch] = useState("");

  // Determine modal behavior based on For prop and task state
  const shouldUseStepModal = useMemo(() => {
    return (
      For === "edit" &&
      employee &&
      employee.employee &&
      employee.employee.length > 0
    );
  }, [For, employee]);

  // ✅ Fetch all errors (errors are now global, not client-specific)
  const fetchErrorList = async () => {
    try {
      console.log("Fetching global error list");
      // Use POST to error/get-all-errors-v2 endpoint
      const res = await PostCall("error/get-all-errors-v2", { page: 1, limit: 1000, filter: 'active' }, user.token);
      console.log("Error API Response:", res);

      if (res?.status === 200) {
        // Backend returns 'errors' array in the response
        const errors = res.data?.errors || [];
        setErrorList(errors);
        console.log("Set error list:", errors);
      } else {
        console.warn("Error fetching errors:", res);
        setErrorList([]);
      }
    } catch (error) {
      console.error("Error fetching error list:", error);
      setErrorList([]);
    }
  };

  // Track changes for unsaved state (only for multi-step mode)
  const handleTaskDataChange = useCallback(
    (updates) => {
      setTaskData((prev) => ({ ...prev, ...updates }));
      if (shouldUseStepModal && currentStep === "schedule" && savedTask) {
        setHasUnsavedChanges(true);
      }
    },
    [shouldUseStepModal, currentStep, savedTask],
  );

  useEffect(() => {
    if (isOpen) {
      console.log("AddTaskModal OPEN. For:", For);
      console.log("Employee/Task Prop:", employee);
      console.log("Project Data:", employee?.project);
      console.log("ClientID:", employee?.project?.clientId);

      if (For === "add" || !shouldUseStepModal) {
        // Use table-based interface (your original file's approach)
        setCurrentStep("table");
        setSavedTask(null);
        setHasUnsavedChanges(false);

        if (For === "edit" && employee) {
          setupTaskForEditing(employee);
          // Fetch global error list (errors are no longer client-specific)
          fetchErrorList();
        }
      } else if (shouldUseStepModal) {
        // Use step-based interface for editing with employees
        setupTaskForStepEditing(employee);
        // Fetch global error list (errors are no longer client-specific)
        fetchErrorList();

        setCurrentStep("employees"); // Start with employees step for existing tasks
      }

      getEmployee();
      getCoordinators();
    }
  }, [isOpen, For, employee, shouldUseStepModal]);

  const getCoordinators = useCallback(
    async (search = "") => {
      setCoordinatorLoading(true);
      try {
        const requestBody = {
          page: 1,
          limit: 50,
          search: search,
        };

        const res = await PostCall("coordinator/list", requestBody, user.token, { suppressErrorToast: true });

        if (res.status === 200) {
          setCoordinatorList(res.data.data || []);
        }
      } catch (error) {
        console.error("Error fetching coordinators:", error);
        toastApiError(error, "Couldn't load coordinators");
      } finally {
        setCoordinatorLoading(false);
      }
    },
    [user.token],
  );

  const debouncedSearch = useCallback(
    debounce((text) => {
      getCoordinators(text);
    }, 300),
    [],
  );

  const setupTaskForEditing = (taskFromApi) => {
    initialStatusRef.current = taskFromApi?.draftingStatus || null;
    // Your existing setupTaskForEditing logic from the table-based modal
    const preparedEmployees = taskFromApi.employee?.map((emp) => {
      const fullEmployeeData =
        employeeList.find((e) => e._id === emp._id) || {};
      const errorList = emp.employeeErrors?.map((error) => ({
        _id: error?._id,
        errorTypeId: error?.errorTypeId,
        textColor: error?.errorColor,
      }));
      const workLog = emp.workLogs && emp.workLogs[0];

      return {
        _id: emp._id,
        firstName: emp.firstName || fullEmployeeData.firstName || "",
        lastName: emp.lastName || fullEmployeeData.lastName || "",
        name:
          emp.name ||
          `${emp.firstName || fullEmployeeData.firstName || ""} ${emp.lastName || fullEmployeeData.lastName || ""}`.trim(),
        initials: emp.initial,
        color: emp.color,
        taskHours: workLog ? workLog.hours : 0,
        qcHours: workLog ? workLog.qcHours : 0,
        leadingBy: emp.workType || "Designer",
        errorList: errorList,
        errorListKeys: errorList?.map((error) => error._id),
      };
    });

    const orderTypeSet = [...new Set(taskFromApi.orderType)];

    setTaskData({
      id: taskFromApi._id,
      assignDate: parseDate(
        format(new Date(taskFromApi?.assignedDate), "yyyy-MM-dd"),
      ),
      project: taskFromApi.project,
      taskType: taskFromApi.taskType,
      taskFor: "live",
      priority: taskFromApi.priority,
      orderType: orderTypeSet,
      draftingStatus: taskFromApi.draftingStatus,
      qCStatus: taskFromApi.qCStatus,
      dueDateByClient:
        taskFromApi.dueDateByClient === null
          ? null
          : parseDate(format(new Date(taskFromApi.dueDateByClient), "yyyy-MM-dd")),
      taskDeliveryDate:
        taskFromApi.taskDeliveryDate === null
          ? null
          : parseDate(
            format(new Date(taskFromApi.taskDeliveryDate), "yyyy-MM-dd"),
          ),
      isTaskDelivered: taskFromApi.isTaskDelivered,
      queryRfi: taskFromApi.queryRfi,
      projectLogSheet: taskFromApi.projectLogSheet,
      difficultyLevel: taskFromApi.difficultyLevel,
      scheduleType: taskFromApi.scheduleType,
      employee: preparedEmployees,
      draftingHours: taskFromApi.draftingHours,
      qcHours: taskFromApi.qcHours,
      logSheetLink: taskFromApi?.logSheetLink,
      coordinatorId: taskFromApi.coordinatorId || null,
    });
  };

  const setupTaskForStepEditing = (taskFromApi) => {
    initialStatusRef.current = taskFromApi?.draftingStatus || null;
    // Setup for step-based editing (WorkLogs interface)
    const orderTypeSet = [...new Set(taskFromApi.orderType)];

    const editedTaskData = {
      id: taskFromApi._id,
      assignDate: parseDate(
        format(new Date(taskFromApi?.assignedDate), "yyyy-MM-dd"),
      ),
      project: taskFromApi.project,
      taskType: taskFromApi.taskType,
      taskFor: "live",
      priority: taskFromApi.priority,
      orderType: orderTypeSet,
      draftingStatus: taskFromApi.draftingStatus,
      qCStatus: taskFromApi.qCStatus,
      dueDateByClient:
        taskFromApi.dueDateByClient === null
          ? null
          : parseDate(format(new Date(taskFromApi.dueDateByClient), "yyyy-MM-dd")),
      taskDeliveryDate:
        taskFromApi.taskDeliveryDate === null
          ? null
          : parseDate(
            format(new Date(taskFromApi.taskDeliveryDate), "yyyy-MM-dd"),
          ),
      isTaskDelivered: taskFromApi.isTaskDelivered,
      queryRfi: taskFromApi.queryRfi,
      projectLogSheet: taskFromApi.projectLogSheet,
      difficultyLevel: taskFromApi.difficultyLevel,
      scheduleType: taskFromApi.scheduleType,
      draftingHours: taskFromApi.draftingHours || 0,
      qcHours: taskFromApi.qcHours || 0,
      logSheetLink: taskFromApi?.logSheetLink,
      coordinatorId: taskFromApi.coordinatorId || null,
    };

    setTaskData(editedTaskData);
    setSavedTask(taskFromApi);
    setHasUnsavedChanges(false);
  };

  // Calculate total count for table-based interface
  const totalCount = useMemo(() => {
    if (shouldUseStepModal) return { taskHours: 0, qcHours: 0, errorCount: 0 };

    let qc = 0;
    let task = 0;
    let error = 0;

    taskData?.employee?.forEach((item) => {
      qc += Number(item.qcHours) || 0;
      task += Number(item.taskHours) || 0;
      error += item.errorListKeys?.length || 0;
    });

    return { taskHours: task, qcHours: qc, errorCount: error };
  }, [taskData.employee, shouldUseStepModal]);

  // Your existing API functions
  const getEmployee = useCallback(async () => {
    setLoading(true);
    try {
      const res = await GetCall("user/all/0", "", user.token, { suppressErrorToast: true });
      if (res.status === 200 || res.status === 304) {
        setEmployee(res.data.data.users);
      }
    } catch (error) {
      setEmployee([])
      console.error("Error fetching employees:", error);
      toastApiError(error, "Couldn't load employees");
    } finally {
      setLoading(false);
    }
  }, [user.token]);

  const getErrorList = useCallback(async () => {
    setLoading(true);
    try {
      // Backend returns 'errors' array in the response
      const res = await PostCall("error/get-all-errors-v2", { page: 1, limit: 1000, filter: 'active' }, user.token, { suppressErrorToast: true });
      if (res.status === 200) {
        setErrorList(res.data?.errors || []);
      }
    } catch (error) {
      console.error("Error fetching error list:", error);
      toastApiError(error, "Couldn't load the error list");
    } finally {
      setLoading(false);
    }
  }, [user.token]);

  // Multi-step modal functions
  const handleScheduleTask = async (type) => {
    if (!taskPermissions.canAdd && !taskPermissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to schedule tasks",
        color: "danger",
      });
      return;
    }

    try {
      setLoading(true);
      const selectedOrder = Array.from(taskData.orderType);
      const taskType = type === "clone" ? type : taskData.taskType;

      const payload = {
        id: taskData.id,
        assignedDate: heroUiDateFormatter(taskData.assignDate, "save"),
        project: {
          _id: taskData.project?._id,
          projectDate: taskData.project?.projectDate,
          projectName: taskData.project?.projectName,
          projectNumber: taskData.project?.projectNumber,
          clientName: taskData.project?.clientName,
          clientDepartment: taskData.project?.clientDepartment,
          clientId: taskData.project?.clientId,
          projectType: taskData.project?.projectType,
          taskOwnerId: taskData.project?.taskOwnerId,
          taskOwnerName: taskData.project?.taskOwnerName,
        },
        totalErrorCount: savedTask?.totalErrorCount || 0,
        taskType: taskType,
        taskFor: taskData.taskFor,
        priority: taskData.priority,
        logSheetLink: taskData?.logSheetLink,
        orderType: selectedOrder,
        draftingStatus: taskData.draftingStatus,
        qCStatus: taskData.qCStatus,
        dueDateByClient: heroUiDateFormatter(taskData.dueDateByClient, "save"),
        taskDeliveryDate: heroUiDateFormatter(
          taskData.taskDeliveryDate,
          "save",
        ),
        isTaskDelivered: taskData.isTaskDelivered,
        queryRfi: taskData.queryRfi,
        projectLogSheet: taskData.projectLogSheet,
        difficultyLevel: taskData.difficultyLevel,
        scheduleType: taskData.scheduleType,
        employee: savedTask?.employee || [],
        draftingHours: savedTask?.draftingHours || 0,
        qcHours: savedTask?.qcHours || 0,
        coordinatorId: taskData.coordinatorId,
      };

      // `suppressErrorToast` — we surface the server's reason ourselves below,
      // so the API layer must not also toast (that produced two toasts).
      // Note this is NOT `silent`, so an expired session still redirects to login.
      const res = await PostCall("task", payload, user.token, { suppressErrorToast: true });

      // Accept any 2xx. Previously this only matched 201, so a 200 response
      // fell through with no toast and no error — the "it just doesn't save
      // and says nothing" bug.
      if (res?.status >= 200 && res?.status < 300) {
        addToast({
          title: "Task Scheduled Successfully",
          description: payload.project.projectName,
          color: "success",
        });

        setSavedTask(res.data.task || { ...payload, _id: res.data._id });
        setHasUnsavedChanges(false);
        setCurrentStep("employees");
      } else {
        addToast({
          title: "Task wasn't saved",
          description: `The server returned an unexpected response (${res?.status ?? "no status"}). Please try again.`,
          color: "danger",
          timeout: 8000,
        });
      }
    } catch (error) {
      console.error("Error scheduling task:", error);
      // Show the ACTUAL reason (e.g. "only has 3 hours available, short by 2")
      // instead of a hardcoded string that discarded it.
      addToast({
        title: "Couldn't schedule task",
        description:
          error?.userMessage ||
          "The task could not be saved. Please check the fields and try again.",
        color: "danger",
        timeout: 8000,
      });
    } finally {
      setLoading(false);
    }
  };

  const doUpdateTask = async (reviewForm = null) => {
    if (!taskPermissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to update tasks",
        color: "danger",
      });
      return;
    }

    try {
      setLoading(true);
      const selectedOrder = Array.from(taskData.orderType);

      const payload = {
        _id: taskData.id,
        assignedDate: heroUiDateFormatter(taskData.assignDate, "save"),
        project: taskData.project,
        taskType: taskData.taskType,
        taskFor: taskData.taskFor,
        totalErrorCount: savedTask?.totalErrorCount || 0,
        logSheetLink: taskData?.logSheetLink,
        priority: taskData.priority,
        orderType: selectedOrder,
        draftingStatus: taskData.draftingStatus,
        qCStatus: taskData.qCStatus,
        dueDateByClient:
          taskData.dueDateByClient === null
            ? null
            : heroUiDateFormatter(taskData.dueDateByClient, "save"),
        taskDeliveryDate:
          taskData.taskDeliveryDate === null
            ? null
            : heroUiDateFormatter(taskData.taskDeliveryDate, "save"),
        isTaskDelivered: taskData.isTaskDelivered,
        queryRfi: taskData.queryRfi,
        projectLogSheet: taskData.projectLogSheet,
        difficultyLevel: taskData.difficultyLevel,
        scheduleType: taskData.scheduleType,
        employee: savedTask?.employee || [],
        draftingHours: savedTask?.draftingHours || 0,
        qcHours: savedTask?.qcHours || 0,
        coordinatorId: taskData.coordinatorId,
        ...(reviewForm ? { reviewForm } : {}),
      };

      const res = await PutCall("task", payload, user.token, { suppressErrorToast: true });

      if (res?.status >= 200 && res?.status < 300) {
        addToast({
          title: "Task Updated Successfully",
          description: payload.project.projectName,
          color: "success",
        });
        initialStatusRef.current = payload.draftingStatus;
        delete payload.reviewForm;

        setSavedTask({ ...savedTask, ...payload });
        setHasUnsavedChanges(false);

        if (currentStep === "schedule") {
          addToast({
            title: "Ready for Employee Assignment",
            description: "You can now assign employees to this task",
            color: "primary",
          });
        } else {
          onClose();
          if (reLoad) reLoad();
        }
      } else {
        addToast({
          title: "Task wasn't updated",
          description: `The server returned an unexpected response (${res?.status ?? "no status"}). Please try again.`,
          color: "danger",
          timeout: 8000,
        });
      }
    } catch (error) {
      console.error("Error updating task:", error);
      if (handleReviewError(error, "task")) return false;
      addToast({
        title: "Couldn't update task",
        description:
          error?.userMessage ||
          "The task could not be updated. Please check the fields and try again.",
        color: "danger",
        timeout: 8000,
      });
      return false;
    } finally {
      setLoading(false);
    }
    return true;
  };

  // Table-based modal functions
  const getList = (data) => {
    let list = [];
    data.errorListKeys?.map((emp) => {
      return errorList.find((error) => {
        if (error._id === emp) {
          list.push({
            _id: error._id,
            errorName: error.errorTypeId,
            errorTypeId: error.errorTypeId,
            errorColor: error.textColor,
          });
        }
      });
    });
    return list;
  };

  const handleAddTask = async (type) => {
    if (!taskPermissions.canAdd && For === "add") {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to add tasks",
        color: "danger",
      });
      return;
    }

    try {
      // setLoading(true);
      const selectedOrder = Array.from(taskData.orderType);
      const taskType = type === "clone" ? type : taskData.taskType;

      const payload = {
        id: taskData.id,
        assignedDate: heroUiDateFormatter(taskData.assignDate, "save"),
        project: {
          _id: taskData.project?._id,
          projectDate: taskData.project?.projectDate,
          projectName: taskData.project?.projectName,
          projectNumber: taskData.project?.projectNumber,
          clientName: taskData.project?.clientName,
          clientDepartment: taskData.project?.clientDepartment,
          clientId: taskData.project?.clientId,
          projectType: taskData.project?.projectType,
          taskOwnerId: taskData.project?.taskOwnerId,
          taskOwnerName: taskData.project?.taskOwnerName,
        },
        totalErrorCount: totalCount.errorCount,
        taskType: taskType,
        taskFor: taskData.taskFor,
        priority: taskData.priority,
        logSheetLink: taskData?.logSheetLink,
        orderType: selectedOrder,
        draftingStatus: taskData.draftingStatus,
        qCStatus: taskData.qCStatus,
        dueDateByClient:
          taskData.dueDateByClient === null
            ? null
            : heroUiDateFormatter(taskData.dueDateByClient, "save"),
        taskDeliveryDate:
          taskData.taskDeliveryDate === null
            ? null
            : heroUiDateFormatter(taskData.taskDeliveryDate, "save"),
        isTaskDelivered: taskData.isTaskDelivered,
        queryRfi: taskData.queryRfi,
        projectLogSheet: taskData.projectLogSheet,
        difficultyLevel: taskData.difficultyLevel,
        scheduleType: taskData.scheduleType,
        employee: taskData.employee?.map((data) => ({
          _id: data._id,
          firstName: `${data.firstName}`,
          name: `${data.firstName} ${data.lastName}`,
          lastName: data.lastName,
          initial: data.initials,
          color: data.color,
          hours: data.taskHours,
          workType: data.leadingBy,
          employeeErrors: getList(data),
          workLogs: [
            {
              date: heroUiDateFormatter(taskData.assignDate, "save"),
              hours: data.taskHours,
              qcHours: data.qcHours,
            },
          ],
        })),
        draftingHours: totalCount.taskHours,
        qcHours: totalCount.qcHours,
        coordinatorId: taskData.coordinatorId,
        createdBy: user._id,
      };

      const res = await PostCall("task", payload, user.token, { suppressErrorToast: true });
      if (res?.status >= 200 && res?.status < 300) {
        addToast({
          title: "Task Added Successfully",
          description: payload.project.projectName,
          color: "success",
        });
        onClose();
        if (reLoad) reLoad();
      } else {
        addToast({
          title: "Task wasn't added",
          description: `The server returned an unexpected response (${res?.status ?? "no status"}). Please try again.`,
          color: "danger",
          timeout: 8000,
        });
      }
    } catch (error) {
      console.error("Error adding task:", error);
      addToast({
        title: "Couldn't add task",
        description:
          error?.userMessage ||
          "The task could not be saved. Please check the fields and try again.",
        color: "danger",
        timeout: 8000,
      });
    } finally {
      setLoading(false);
    }
  };

  const doUpdateEmployee = async (reviewForm = null) => {
    if (!taskPermissions.canEdit) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to update tasks",
        color: "danger",
      });
      return;
    }

    try {
      setLoading(true);
      const selectedOrder = Array.from(taskData.orderType);

      const payload = {
        _id: taskData.id,
        assignedDate: heroUiDateFormatter(taskData.assignDate, "save"),
        project: taskData.project,
        taskType: taskData.taskType,
        taskFor: taskData.taskFor,
        totalErrorCount: totalCount.errorCount,
        logSheetLink: taskData?.logSheetLink,
        priority: taskData.priority,
        orderType: selectedOrder,
        draftingStatus: taskData.draftingStatus,
        qCStatus: taskData.qCStatus,
        dueDateByClient: heroUiDateFormatter(taskData.dueDateByClient, "save"),
        taskDeliveryDate: heroUiDateFormatter(
          taskData.taskDeliveryDate,
          "save",
        ),
        isTaskDelivered: taskData.isTaskDelivered,
        queryRfi: taskData.queryRfi,
        projectLogSheet: taskData.projectLogSheet,
        difficultyLevel: taskData.difficultyLevel,
        scheduleType: taskData.scheduleType,
        employee: taskData.employee?.map((data) => ({
          _id: data._id,
          firstName: data.firstName || "",
          lastName: data.lastName || "",
          name:
            `${data.firstName || ""} ${data.lastName || ""}`.trim() ||
            data.name ||
            "Unknown",
          initial: data.initials,
          color: data.color,
          hours: data.taskHours,
          workType: data.leadingBy,
          employeeErrors: getList(data),
          workLogs: [
            {
              date: heroUiDateFormatter(taskData.assignDate, "save"),
              hours: data.taskHours,
              qcHours: data.qcHours,
            },
          ],
        })),
        draftingHours: totalCount.taskHours,
        qcHours: totalCount.qcHours,
        coordinatorId: taskData.coordinatorId,
        ...(reviewForm ? { reviewForm } : {}),
      };

      const res = await PutCall("task", payload, user.token, { suppressErrorToast: true });
      if (res?.status >= 200 && res?.status < 300) {
        addToast({
          title: "Task Updated Successfully",
          description: payload.project.projectName,
          color: "success",
        });
        initialStatusRef.current = payload.draftingStatus;
        onClose();
        if (reLoad) reLoad();
      } else {
        addToast({
          title: "Task wasn't updated",
          description: `The server returned an unexpected response (${res?.status ?? "no status"}). Please try again.`,
          color: "danger",
          timeout: 8000,
        });
      }
    } catch (error) {
      console.error("Error updating task:", error);
      if (handleReviewError(error, "employee")) return false;
      addToast({
        title: "Couldn't update task",
        description:
          error?.userMessage ||
          "The task could not be updated. Please check the fields and try again.",
        color: "danger",
        timeout: 8000,
      });
      return false;
    } finally {
      setLoading(false);
    }
    return true;
  };

  // ── 📋 Task Review Form gate ─────────────────────────────────────────
  saveFnsRef.current = { task: doUpdateTask, employee: doUpdateEmployee };

  const becomingCompleted = (status = taskData.draftingStatus) =>
    For === "edit" && status === "Completed" && !!initialStatusRef.current && initialStatusRef.current !== "Completed";

  const revertStatus = () => setTaskData((prev) => ({ ...prev, draftingStatus: initialStatusRef.current || prev.draftingStatus }));

  const openReview = async (kind) => {
    const taskId = taskData.id || employee?._id;
    if (!taskId) return;
    try {
      const res = await GetCall(`task/${taskId}/review-form`, null, user.token, { suppressErrorToast: true });
      const info = res?.data || {};
      if (!info.canFill) {
        addToast({
          title: "Only QC / Task Leader, an Admin, or a Super Admin can complete this task",
          description: "Ask the task's QC member or Task Leader to mark it Completed.",
          color: "warning",
          timeout: 8000,
        });
        revertStatus();
        return;
      }
      reviewSubmittedRef.current = false;
      setReviewErrors(null);
      setReview({ open: true, kind, required: !!info.required });
    } catch (error) {
      toastApiError(error, "Couldn't open the review form");
      revertStatus();
    }
  };

  /** Server-side review gate errors → reopen the form / show field errors. */
  const handleReviewError = (error, kind) => {
    const code = error?.errorCode || error?.response?.data?.errorType;
    if (!code || !String(code).startsWith("TASK_REVIEW")) return false;
    const msg = error?.response?.data?.message || error?.userMessage;
    if (code === "TASK_REVIEW_INVALID") {
      setReviewErrors(error?.response?.data?.fields || null);
      addToast({ title: "Please complete the review form", description: msg, color: "warning" });
    } else if (code === "TASK_REVIEW_REQUIRED") {
      addToast({ title: "Review form required", description: msg, color: "warning" });
      openReview(kind);
    } else {
      addToast({ title: "Can't mark this task Completed", description: msg, color: "danger", timeout: 8000 });
      setReview((r) => ({ ...r, open: false }));
      revertStatus();
    }
    return true;
  };

  const submitReview = async (form) => {
    setReviewSubmitting(true);
    const ok = await saveFnsRef.current[review.kind]?.(form);
    setReviewSubmitting(false);
    if (ok) {
      reviewSubmittedRef.current = true;
      setReview((r) => ({ ...r, open: false }));
    }
    return ok;
  };

  const closeReview = (open) => {
    if (open) return;
    setReview((r) => ({ ...r, open: false }));
    // Closed without completing → the status goes back to what it was.
    if (!reviewSubmittedRef.current) revertStatus();
  };

  const onStatusChange = (value, kind, apply) => {
    apply(value);
    if (becomingCompleted(value)) openReview(kind);
  };

  const handleUpdateTask = () => (becomingCompleted() ? openReview("task") : doUpdateTask());
  const handleUpdateEmployee = () => (becomingCompleted() ? openReview("employee") : doUpdateEmployee());

  // Employee handlers for table-based interface
  const handleRemoveEmployee = useCallback((index) => {
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees.splice(index, 1);
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleSelectChange = useCallback((e, index) => {
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees[index] = {
        ...newEmployees[index],
        leadingBy: e.target.value,
      };
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleHoursChange = useCallback((e, index) => {
    const value = e.target.value;
    // Convert empty, '-', or invalid to 0. Clamp to >= 0.
    let safeValue = 0;
    if (value !== "" && value !== "-") {
      const numVal = parseFloat(value);
      safeValue = isNaN(numVal) ? 0 : Math.max(0, numVal);
    }
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees[index] = {
        ...newEmployees[index],
        taskHours: safeValue,
      };
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleQcHoursChange = useCallback((e, index) => {
    const value = e.target.value;
    let safeValue = 0;
    if (value !== "" && value !== "-") {
      const numVal = parseFloat(value);
      safeValue = isNaN(numVal) ? 0 : Math.max(0, numVal);
    }
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees[index] = { ...newEmployees[index], qcHours: safeValue };
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleSetErrorSelectedValues = useCallback((e, index) => {
    const errorID = Array.from(e);
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees[index] = {
        ...newEmployees[index],
        errorListKeys: errorID,
      };
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const getPreviousWorkingTeam = async (id) => {
    try {
      setLoading(true);
      const res = await GetCall(
        `project-prev-live-task-team/${id}`,
        {},
        user.token,
        { suppressErrorToast: true },
      );
      if (res.status === 200) {
        setTaskData({ ...taskData, employee: [...res?.data] });
      }
    } catch (error) {
      console.error("Error getting previous task team:", error);
      toastApiError(error, "Couldn't load the previous task team");
    } finally {
      setLoading(false);
    }
  };

  // Close handlers
  const handleOnClose = () => {
    if (shouldUseStepModal && hasUnsavedChanges) {
      const confirmClose = window.confirm(
        "You have unsaved changes. Are you sure you want to close?",
      );
      if (!confirmClose) return;
    }

    if (setSelectedEmployee) setSelectedEmployee(null);
    setCurrentStep("schedule");
    setSavedTask(null);
    setHasUnsavedChanges(false);
    onClose();
  };

  // Navigation for step-based modal
  const handleBackToSchedule = () => {
    setCurrentStep("schedule");
  };

  const handleProceedToEmployees = () => {
    if (hasUnsavedChanges) {
      addToast({
        title: "Unsaved Changes",
        description:
          "Please save your changes before proceeding to employee assignment",
        color: "warning",
      });
      return;
    }
    setCurrentStep("employees");
  };

  // Modal size determination
  const getModalSize = () => {
    if (shouldUseStepModal) {
      return currentStep === "employees" ? "full" : "4xl";
    }
    return "4xl"; // Table-based modal size
  };

  return (
    <>
      <Modal
        classNames={{
          wrapper: "z-50",
          backdrop: "z-40",
          content:
            shouldUseStepModal && currentStep === "employees"
              ? "max-w-7xl w-full mx-4 md:mx-auto"
              : "max-w-4xl w-full mx-4 md:mx-auto",
          header: "p-2 md:p-4",
          body: "p-2 md:p-3",
          footer: "p-2 md:p-3",
        }}
        backdrop="blur"
        isOpen={isOpen}
        onClose={handleOnClose}
        size={getModalSize()}
        hideCloseButton
      >
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex flex-row gap-1 justify-between items-center text-sm md:text-base">
                <div className="flex items-center gap-2">
                  {shouldUseStepModal && currentStep === "employees" && (
                    <Button
                      variant="light"
                      size="sm"
                      startContent={<IoChevronBack size={16} />}
                      onPress={handleBackToSchedule}
                      className="text-xs"
                    >
                      Back to Schedule
                    </Button>
                  )}
                  <span>
                    {shouldUseStepModal
                      ? currentStep === "schedule"
                        ? "Edit Task"
                        : "Assign Employees"
                      : For === "add"
                        ? "Add Task"
                        : "Edit Task"}
                  </span>
                </div>

                <div className="flex gap-2 items-center">
                  {shouldUseStepModal && (
                    <div className="flex items-center gap-1">
                      <Chip
                        size="sm"
                        color={
                          currentStep === "schedule" ? "primary" : "success"
                        }
                        variant={
                          currentStep === "schedule" ? "solid" : "bordered"
                        }
                        className="text-xs"
                      >
                        1. Schedule
                      </Chip>
                      <div className="w-2 h-0.5 bg-gray-300"></div>
                      <Chip
                        size="sm"
                        color={
                          currentStep === "employees" ? "secondary" : "default"
                        }
                        variant={
                          currentStep === "employees" ? "solid" : "bordered"
                        }
                        className="text-xs"
                      >
                        2. Employees
                      </Chip>
                    </div>
                  )}

                  {!shouldUseStepModal && (
                    <Chip
                      size="sm"
                      color={totalCount?.errorCount > 0 ? "danger" : "success"}
                      className="text-xs"
                    >
                      {`Errors: ${totalCount?.errorCount}`}
                    </Chip>
                  )}

                  {shouldUseStepModal && hasUnsavedChanges && (
                    <Chip size="sm" color="warning" className="text-xs">
                      Unsaved Changes
                    </Chip>
                  )}

                  <Button
                    variant="light"
                    radius="full"
                    isIconOnly
                    size="sm"
                    onPress={handleOnClose}
                  >
                    <CgClose size={14} />
                  </Button>
                </div>
              </ModalHeader>

              <ModalBody className="flex flex-col gap-2 items-center">
                {shouldUseStepModal ? (
                  // Step-based modal (for edit with employees)
                  <>
                    {currentStep === "schedule" && (
                      <div className="flex gap-2 flex-col w-full">
                        {/* Project Information Section */}
                        <div className="flex flex-col md:flex-row gap-2">
                          <DatePicker
                            onChange={(e) => {
                              handleTaskDataChange({
                                assignDate: heroUiDateFormatter(e),
                              });
                            }}
                            value={taskData?.assignDate}
                            size="sm"
                            label="Assign Date"
                            classNames={{
                              label: "text-xs md:text-sm",
                              input: "text-xs md:text-sm",
                            }}
                          />

                          <Input
                            value={taskData?.project?.projectName}
                            label="Select Project"
                            size="sm"
                            onClick={() => setSelectProjectModal(true)}
                            classNames={{
                              label: "text-xs md:text-sm",
                              input: "text-xs md:text-sm",
                            }}
                          />

                          <Input
                            isReadOnly
                            size="sm"
                            value={taskData?.project?.projectNumber}
                            label="Project Number"
                            classNames={{
                              label: "text-xs md:text-sm",
                              input: "text-xs md:text-sm",
                            }}
                          />
                        </div>

                        {/* Task Configuration Section */}
                        <div className="flex flex-col md:flex-row w-full gap-2">
                          <Select
                            label="Order Type"
                            aria-label="OrderType"
                            size="sm"
                            selectionMode="multiple"
                            selectedKeys={[...new Set([...taskData.orderType])]}
                            onSelectionChange={(e) => {
                              handleTaskDataChange({
                                orderType: e,
                              });
                            }}
                            classNames={{
                              label: "text-xs md:text-sm",
                              value: "text-xs md:text-sm",
                            }}
                          >
                            {types?.map((item) => (
                              <SelectItem
                                key={item}
                                className="text-xs md:text-sm"
                              >
                                {item}
                              </SelectItem>
                            ))}
                          </Select>

                          <Select
                            fullWidth
                            label="Priority"
                            aria-label="Priority"
                            size="sm"
                            selectedKeys={[taskData.priority]}
                            onChange={(e) => {
                              handleTaskDataChange({
                                priority: e.target.value,
                              });
                            }}
                            classNames={{
                              label: "text-xs md:text-sm",
                              value: "text-xs md:text-sm",
                            }}
                          >
                            {PRIORITY?.map((item) => (
                              <SelectItem
                                key={item}
                                className="text-xs md:text-sm"
                              >
                                {item}
                              </SelectItem>
                            ))}
                          </Select>

                          <Select
                            fullWidth
                            aria-label="Task Type"
                            label="Task Type"
                            size="sm"
                            selectedKeys={[...new Set([taskData.taskType])]}
                            onChange={(e) => {
                              handleTaskDataChange({
                                taskType: e.target.value,
                              });
                            }}
                            classNames={{
                              label: "text-xs md:text-sm",
                              value: "text-xs md:text-sm",
                            }}
                          >
                            {TASK_TYPE?.map((item) => (
                              <SelectItem
                                key={item}
                                className="text-xs md:text-sm"
                              >
                                {item}
                              </SelectItem>
                            ))}
                          </Select>
                        </div>

                        {/* Status and Dates Section */}
                        <div className="flex flex-col md:flex-row justify-between gap-2 items-center">
                          <Select
                            label="Drafting Status"
                            selectedKeys={[taskData.draftingStatus]}
                            aria-label="Drafting Status"
                            placeholder="Select Status"
                            size="sm"
                            onChange={(e) => {
                              onStatusChange(e.target.value, "task", (v) => handleTaskDataChange({ draftingStatus: v }));
                            }}
                            classNames={{
                              label: "text-xs md:text-sm",
                              value: "text-xs md:text-sm",
                            }}
                          >
                            {DRAFTING_STATUS?.map((item) => (
                              <SelectItem
                                key={item}
                                className="text-xs md:text-sm"
                              >
                                {item}
                              </SelectItem>
                            ))}
                          </Select>

                          <DatePicker
                            onChange={(e) => {
                              handleTaskDataChange({
                                dueDateByClient: heroUiDateFormatter(e),
                              });
                            }}
                            value={taskData?.dueDateByClient}
                            size="sm"
                            label="Due Date By Client"
                            classNames={{
                              label: "text-xs md:text-sm",
                              input: "text-xs md:text-sm",
                            }}
                          />

                          <DatePicker
                            onChange={(e) => {
                              handleTaskDataChange({
                                taskDeliveryDate: heroUiDateFormatter(e),
                              });
                            }}
                            size="sm"
                            value={taskData?.taskDeliveryDate}
                            label="Task Delivery Date"
                            classNames={{
                              label: "text-xs md:text-sm",
                              input: "text-xs md:text-sm",
                            }}
                          />
                        </div>

                        {/* Difficulty Section */}
                        <div className="flex flex-col md:flex-row gap-2">
                          <Select
                            size="sm"
                            label="Difficulty Level"
                            selectedKeys={[taskData.difficultyLevel]}
                            onChange={(e) => {
                              handleTaskDataChange({
                                difficultyLevel: e.target.value,
                              });
                            }}
                            classNames={{
                              label: "text-xs md:text-sm",
                              value: "text-xs md:text-sm",
                            }}
                          >
                            {DIFFICULTY?.map((item) => (
                              <SelectItem
                                key={item}
                                className="text-xs md:text-sm"
                              >
                                {item}
                              </SelectItem>
                            ))}
                          </Select>
                        </div>

                        {/* Checkboxes Section */}
                        <div className="flex flex-col md:flex-row justify-between gap-2">
                          <div className="flex flex-col gap-2">
                            <Checkbox
                              onChange={(e) => {
                                handleTaskDataChange({
                                  queryRfi: e.target.checked,
                                });
                              }}
                              size="sm"
                              isSelected={taskData.queryRfi}
                              classNames={{ label: "text-xs md:text-sm" }}
                            >
                              Query / RFI
                            </Checkbox>
                            <Checkbox
                              onChange={(e) => {
                                handleTaskDataChange({
                                  projectLogSheet: e.target.checked,
                                });
                              }}
                              size="sm"
                              isSelected={taskData.projectLogSheet}
                              classNames={{ label: "text-xs md:text-sm" }}
                            >
                              Project Log Sheet
                            </Checkbox>
                            <Checkbox
                              onChange={(e) => {
                                handleTaskDataChange({
                                  isTaskDelivered: e.target.checked,
                                });
                              }}
                              size="sm"
                              isSelected={taskData.isTaskDelivered}
                              classNames={{ label: "text-xs md:text-sm" }}
                            >
                              Task Delivered
                            </Checkbox>
                          </div>

                          <Input
                            className="max-w-full md:max-w-lg"
                            label="LogSheet URL"
                            size="sm"
                            value={taskData?.logSheetLink}
                            placeholder="example.com"
                            onChange={(e) => {
                              handleTaskDataChange({
                                logSheetLink: e?.target?.value,
                              });
                            }}
                            startContent={
                              <div className="pointer-events-none flex items-center">
                                <span className="text-default-400 text-xs">
                                  https://
                                </span>
                              </div>
                            }
                            type="url"
                            classNames={{
                              label: "text-xs md:text-sm",
                              input: "text-xs md:text-sm",
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {currentStep === "employees" && savedTask && (
                      <div className="w-full">
                        <WorkLogs
                          initialData={savedTask}
                          isOpen={true}
                          reLoad={() => {
                            if (reLoad) reLoad();
                          }}
                          totalErrorCount={savedTask.totalErrorCount || 0}
                          externalErrorList={errorList}
                          onSaveRef={workLogsSaveRef} // ✅ Pass ref to access save function
                        />
                      </div>
                    )}
                  </>
                ) : (
                  // Table-based modal (for add and edit without employees)
                  <div className="flex gap-2 flex-col w-full">
                    {/* Project Information Section */}
                    <div className="flex flex-col md:flex-row gap-2">
                      <DatePicker
                        onChange={(e) => {
                          setTaskData({
                            ...taskData,
                            assignDate: heroUiDateFormatter(e),
                          });
                        }}
                        value={taskData?.assignDate}
                        size="sm"
                        label="Assign Date"
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />

                      <Input
                        value={taskData?.project?.projectName}
                        label="Select Project"
                        size="sm"
                        onClick={() => setSelectProjectModal(true)}
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />

                      <Input
                        isReadOnly
                        size="sm"
                        value={taskData?.project?.projectNumber}
                        label="Project Number"
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />
                    </div>

                    {/* Task Configuration Section */}
                    <div className="flex flex-col md:flex-row w-full gap-2">
                      <Select
                        label="Order Type"
                        aria-label="OrderType"
                        size="sm"
                        selectionMode="multiple"
                        selectedKeys={[...new Set([...taskData.orderType])]}
                        onSelectionChange={(e) => {
                          setTaskData({
                            ...taskData,
                            orderType: e,
                          });
                        }}
                        classNames={{
                          label: "text-xs md:text-sm",
                          value: "text-xs md:text-sm",
                        }}
                      >
                        {types?.map((item) => (
                          <SelectItem key={item} className="text-xs md:text-sm">
                            {item}
                          </SelectItem>
                        ))}
                      </Select>

                      <Select
                        fullWidth
                        label="Priority"
                        aria-label="Priority"
                        size="sm"
                        selectedKeys={[taskData.priority]}
                        onChange={(e) => {
                          setTaskData({
                            ...taskData,
                            priority: e.target.value,
                          });
                        }}
                        classNames={{
                          label: "text-xs md:text-sm",
                          value: "text-xs md:text-sm",
                        }}
                      >
                        {PRIORITY?.map((item) => (
                          <SelectItem key={item} className="text-xs md:text-sm">
                            {item}
                          </SelectItem>
                        ))}
                      </Select>

                      <Select
                        fullWidth
                        aria-label="Task Type"
                        label="Task Type"
                        size="sm"
                        selectedKeys={[...new Set([taskData.taskType])]}
                        onChange={(e) => {
                          setTaskData({
                            ...taskData,
                            taskType: e.target.value,
                          });
                        }}
                        classNames={{
                          label: "text-xs md:text-sm",
                          value: "text-xs md:text-sm",
                        }}
                      >
                        {TASK_TYPE?.map((item) => (
                          <SelectItem key={item} className="text-xs md:text-sm">
                            {item}
                          </SelectItem>
                        ))}
                      </Select>
                    </div>

                    {/* Status and Dates Section */}
                    <div className="flex flex-col md:flex-row justify-between gap-2 items-center">
                      <Select
                        label="Drafting Status"
                        selectedKeys={[taskData.draftingStatus]}
                        aria-label="Drafting Status"
                        placeholder="Select Status"
                        size="sm"
                        onChange={(e) => {
                          onStatusChange(e.target.value, "employee", (v) => setTaskData((prev) => ({ ...prev, draftingStatus: v })));
                        }}
                        classNames={{
                          label: "text-xs md:text-sm",
                          value: "text-xs md:text-sm",
                        }}
                      >
                        {DRAFTING_STATUS?.map((item) => (
                          <SelectItem key={item} className="text-xs md:text-sm">
                            {item}
                          </SelectItem>
                        ))}
                      </Select>

                      <DatePicker
                        onChange={(e) => {
                          setTaskData((prev) => ({
                            ...prev,
                            dueDateByClient: heroUiDateFormatter(e),
                          }));
                        }}
                        value={taskData?.dueDateByClient}
                        size="sm"
                        label="Due Date By Client"
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />

                      <DatePicker
                        onChange={(e) => {
                          setTaskData((prev) => ({
                            ...prev,
                            taskDeliveryDate: heroUiDateFormatter(e),
                          }));
                        }}
                        size="sm"
                        value={taskData?.taskDeliveryDate}
                        label="Task Delivery Date"
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />
                    </div>

                    {/* Hours and Difficulty Section */}
                    <div className="flex flex-col md:flex-row gap-2">
                      <Input
                        size="sm"
                        label="QC Hours"
                        readOnly
                        value={totalCount.qcHours}
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />
                      <Input
                        size="sm"
                        label="Drafting Hours"
                        readOnly
                        value={totalCount.taskHours}
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />
                      <Select
                        size="sm"
                        label="Difficulty Level"
                        selectedKeys={[taskData.difficultyLevel]}
                        onChange={(e) => {
                          setTaskData((prev) => ({
                            ...prev,
                            difficultyLevel: e.target.value,
                          }));
                        }}
                        classNames={{
                          label: "text-xs md:text-sm",
                          value: "text-xs md:text-sm",
                        }}
                      >
                        {DIFFICULTY?.map((item) => (
                          <SelectItem key={item} className="text-xs md:text-sm">
                            {item}
                          </SelectItem>
                        ))}
                      </Select>

                      <Autocomplete
                        label="Coordinator"
                        placeholder="Search coordinator..."
                        isLoading={loading}
                        defaultItems={coordinatorList}
                        onInputChange={(text) => {
                          debouncedSearch(text);
                        }}
                        onSelectionChange={(key) => {
                          setTaskData((prev) => ({
                            ...prev,
                            coordinatorId: key,
                          }));
                        }}
                        className="max-w-xs"
                      >
                        {(coordinator) => (
                          <AutocompleteItem key={coordinator._id}>
                            {coordinator.fullName}
                          </AutocompleteItem>
                        )}
                      </Autocomplete>
                    </div>

                    {/* Checkboxes Section */}
                    <div className="flex flex-col md:flex-row justify-between gap-2">
                      <div className="flex flex-col gap-2">
                        <Checkbox
                          onChange={(e) => {
                            setTaskData((prev) => ({
                              ...prev,
                              queryRfi: e.target.checked,
                            }));
                          }}
                          size="sm"
                          isSelected={taskData.queryRfi}
                          classNames={{ label: "text-xs md:text-sm" }}
                        >
                          Query / RFI
                        </Checkbox>
                        <Checkbox
                          onChange={(e) => {
                            setTaskData((prev) => ({
                              ...prev,
                              projectLogSheet: e.target.checked,
                            }));
                          }}
                          size="sm"
                          isSelected={taskData.projectLogSheet}
                          classNames={{ label: "text-xs md:text-sm" }}
                        >
                          Project Log Sheet
                        </Checkbox>
                        <Checkbox
                          onChange={(e) => {
                            setTaskData((prev) => ({
                              ...prev,
                              isTaskDelivered: e.target.checked,
                            }));
                          }}
                          size="sm"
                          isSelected={taskData.isTaskDelivered}
                          classNames={{ label: "text-xs md:text-sm" }}
                        >
                          Task Delivered
                        </Checkbox>
                      </div>

                      <Input
                        className="max-w-full md:max-w-lg"
                        label="LogSheet URL"
                        size="sm"
                        value={taskData?.logSheetLink}
                        placeholder="example.com"
                        onChange={(e) => {
                          setTaskData((prev) => ({
                            ...prev,
                            logSheetLink: e?.target?.value,
                          }));
                        }}
                        startContent={
                          <div className="pointer-events-none flex items-center">
                            <span className="text-default-400 text-xs">
                              https://
                            </span>
                          </div>
                        }
                        type="url"
                        classNames={{
                          label: "text-xs md:text-sm",
                          input: "text-xs md:text-sm",
                        }}
                      />
                    </div>

                    {/* Employee Table Section - Compact */}
                    <div className="w-full gap-1 flex flex-col max-h-[250px] md:max-h-[300px] overflow-auto">
                      <Table
                        removeWrapper
                        isCompact
                        fullWidth={true}
                        isHeaderSticky
                        className="w-full max-h-[250px] md:max-h-[300px] overflow-auto text-xs"
                        aria-label="Employee assignment table"
                        classNames={{
                          th: "text-xs bg-default-100",
                          td: "text-xs py-1",
                        }}
                      >
                        <TableHeader>
                          <TableColumn className="text-xs">Name</TableColumn>
                          <TableColumn className="text-xs">QC Hrs</TableColumn>
                          <TableColumn className="text-xs">
                            Task Hrs
                          </TableColumn>
                          <TableColumn className="text-xs" minWidth={150}>
                            Assign
                          </TableColumn>
                          <TableColumn className="text-xs" width={200}>
                            Select Errors
                          </TableColumn>
                          <TableColumn className="text-xs" align="center">
                            Errors
                          </TableColumn>
                          <TableColumn align="center" className="text-xs">
                            {For !== "edit" && taskPermissions.canAdd && (
                              <Button
                                isIconOnly
                                aria-label="Previous Team"
                                color="danger"
                                size="sm"
                                onPress={() => {
                                  if (taskData?.project) {
                                    getPreviousWorkingTeam(
                                      taskData?.project._id,
                                    );
                                  } else {
                                    alert("Select Project");
                                  }
                                }}
                              >
                                <MdPerson size={12} />
                              </Button>
                            )}
                          </TableColumn>
                          <TableColumn align="end" className="text-xs">
                            {For !== "edit" && taskPermissions.canAdd && (
                              <Button
                                fullWidth
                                color="success"
                                variant="faded"
                                radius="full"
                                isIconOnly
                                size="sm"
                                onPress={() => setEmpIsOpen(true)}
                              >
                                <IoMdAdd size={12} />
                              </Button>
                            )}
                          </TableColumn>
                          <TableColumn align="end" className="text-xs">
                            {For !== "edit" && taskPermissions.canAdd && (
                              <Button
                                isIconOnly
                                aria-label="Analytics"
                                color="danger"
                                size="sm"
                                onPress={() => {
                                  setRealTimeUserDataModel(true);
                                }}
                              >
                                <MdAnalytics size={12} />
                              </Button>
                            )}
                          </TableColumn>
                        </TableHeader>
                        <TableBody>
                          {taskData.employee?.map((item, index) => (
                            <TableRow key={index}>
                              <TableCell width={50}>
                                <div className="flex flex-row gap-1 items-center overflow-hidden">
                                  <Chip
                                    size="sm"
                                    className="text-xs"
                                    style={{
                                      backgroundColor: item.color,
                                    }}
                                  >
                                    {item?.initials}
                                  </Chip>
                                  {/* Scheduled indicator for 0-hour employees */}
                                  {(parseFloat(item.taskHours) || 0) === 0 && (parseFloat(item.qcHours) || 0) === 0 && (
                                    <Chip
                                      size="sm"
                                      className="text-[9px] px-1"
                                      style={{
                                        backgroundColor: "rgba(251, 191, 36, 0.15)",
                                        color: "#fbbf24",
                                        border: "1px dashed rgba(251, 191, 36, 0.4)",
                                      }}
                                    >
                                      📌
                                    </Chip>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell width={80}>
                                <Input
                                  onChange={(e) =>
                                    handleQcHoursChange(e, index)
                                  }
                                  size="sm"
                                  value={item.qcHours}
                                  placeholder="QC"
                                  type="number"
                                  min={0}
                                  isDisabled={!taskPermissions.canEdit}
                                  classNames={{ input: "text-xs" }}
                                />
                              </TableCell>
                              <TableCell width={80}>
                                <Input
                                  onChange={(e) => handleHoursChange(e, index)}
                                  size="sm"
                                  value={item.taskHours}
                                  placeholder="Task"
                                  type="number"
                                  min={0}
                                  isDisabled={!taskPermissions.canEdit}
                                  classNames={{ input: "text-xs" }}
                                />
                              </TableCell>
                              <TableCell width={150}>
                                <Select
                                  aria-label="Task Status"
                                  placeholder="Status"
                                  size="sm"
                                  selectionMode="single"
                                  onChange={(e) => handleSelectChange(e, index)}
                                  defaultSelectedKeys={[item.leadingBy]}
                                  isDisabled={!taskPermissions.canEdit}
                                  classNames={{ value: "text-xs" }}
                                >
                                  {LEADING_BY?.map((leadItem) => (
                                    <SelectItem
                                      key={leadItem}
                                      className="text-xs"
                                    >
                                      {leadItem}
                                    </SelectItem>
                                  ))}
                                </Select>
                              </TableCell>

                              <TableCell>
                                <Select
                                  selectedKeys={[
                                    ...new Set(item?.errorListKeys),
                                  ]}
                                  selectionMode="multiple"
                                  onSelectionChange={(e) =>
                                    handleSetErrorSelectedValues(e, index)
                                  }
                                  isVirtualized={true}
                                  placeholder="No Errors"
                                  aria-label="Error Selection"
                                  size="sm"
                                  isDisabled={!taskPermissions.canEdit}
                                  classNames={{ value: "text-xs" }}
                                >
                                  {errorList?.filter((errItem) => isErrorSelectable(errItem) || item?.errorListKeys?.includes(errItem._id))?.map((errItem) => (
                                    <SelectItem
                                      key={errItem._id}
                                      textValue={errItem.errorTypeId}
                                      className="text-xs"
                                    >
                                      <div className="flex justify-between items-center w-full gap-2">
                                        <div className="flex flex-col">
                                          <span className="font-semibold">{errItem.errorTypeId}</span>
                                          <span className="text-tiny text-default-400">
                                            {errItem.description || errItem.errorDescription || "No description"}
                                          </span>
                                        </div>
                                        <div
                                          className="min-w-3 w-3 h-3 rounded-full border border-gray-200 shadow-sm"
                                          style={{ backgroundColor: errItem.textColor }}
                                        />
                                      </div>
                                    </SelectItem>
                                  ))}
                                </Select>
                              </TableCell>

                              <TableCell>
                                <Chip
                                  size="sm"
                                  className="text-xs"
                                  color={
                                    item?.errorListKeys?.length > 0
                                      ? "danger"
                                      : "success"
                                  }
                                >
                                  {item?.errorListKeys?.length || 0}
                                </Chip>
                              </TableCell>
                              <TableCell>
                                {taskPermissions.canEdit && (
                                  <Button
                                    size="sm"
                                    onPress={() => handleRemoveEmployee(index)}
                                    isIconOnly
                                    variant="light"
                                  >
                                    <CgClose size={12} />
                                  </Button>
                                )}
                              </TableCell>
                              <TableCell width={30}></TableCell>
                              <TableCell width={30}></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </ModalBody>

              <ModalFooter className="flex justify-between">
                <Button
                  color="danger"
                  variant="light"
                  size="sm"
                  onPress={handleOnClose}
                  className="text-xs md:text-sm"
                >
                  {shouldUseStepModal && hasUnsavedChanges ? "Cancel" : "Close"}
                </Button>

                <div className="flex gap-2">
                  {shouldUseStepModal ? (
                    // Step modal buttons
                    <>
                      {currentStep === "schedule" && (
                        <>
                          {taskPermissions.canAdd && (
                            <Button
                              color="secondary"
                              isLoading={loading}
                              size="sm"
                              onPress={() => handleScheduleTask("clone")}
                              className="text-xs md:text-sm"
                            >
                              Clone
                            </Button>
                          )}
                          {taskPermissions.canEdit && (
                            <Button
                              color="primary"
                              isLoading={loading}
                              size="sm"
                              onPress={handleUpdateTask}
                              className="text-xs md:text-sm"
                            >
                              {hasUnsavedChanges ? "Save Changes" : "Update"}
                            </Button>
                          )}

                          {savedTask && !hasUnsavedChanges && (
                            <Button
                              color="success"
                              size="sm"
                              onPress={handleProceedToEmployees}
                              className="text-xs md:text-sm"
                              endContent={<IoChevronForward size={14} />}
                            >
                              Assign Employees
                            </Button>
                          )}
                        </>
                      )}

                      {currentStep === "employees" && (
                        <Button
                          color="success"
                          size="sm"
                          isLoading={loading}
                          onPress={async () => {
                            // ✅ Save WorkLogs before closing
                            if (workLogsSaveRef.current) {
                              setLoading(true);
                              try {
                                await workLogsSaveRef.current();
                                console.log("WorkLogs saved successfully");
                              } catch (error) {
                                console.error("Error saving WorkLogs:", error);
                              } finally {
                                setLoading(false);
                              }
                            }
                            onClose();
                            if (reLoad) reLoad();
                          }}
                          className="text-xs md:text-sm"
                        >
                          Save & Done
                        </Button>
                      )}
                    </>
                  ) : (
                    // Table modal buttons
                    <>
                      {For === "add" && taskPermissions.canAdd && (
                        <Button
                          color="primary"
                          isLoading={loading}
                          size="sm"
                          onPress={handleAddTask}
                          className="text-xs md:text-sm"
                        >
                          Add
                        </Button>
                      )}
                      {For === "edit" && (
                        <>
                          {taskPermissions.canAdd && (
                            <Button
                              color="secondary"
                              isLoading={loading}
                              size="sm"
                              onPress={() => handleAddTask("clone")}
                              className="text-xs md:text-sm"
                            >
                              Clone
                            </Button>
                          )}
                          {taskPermissions.canEdit && (
                            <Button
                              color="primary"
                              isLoading={loading}
                              size="sm"
                              onPress={handleUpdateEmployee}
                              className="text-xs md:text-sm"
                            >
                              Update
                            </Button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Child modals */}
      {taskPermissions.canAdd && (
        <AddEmpModel
          isOpen={empIsOpen}
          onClose={() => setEmpIsOpen(false)}
          addSelectedEmployee={taskData?.employee}
          setAddSelectedEmployee={setTaskData}
          selectedDate={taskData?.assignDate || taskData?.assignedDate}
        />
      )}

      <LiveEmpHours
        realTimeUserData={realTimeUserData}
        isOpen={realTimeUserDataModel}
        onOpen={() => { }}
        onOpenChange={() => {
          setRealTimeUserDataModel(false);
        }}
      />

      <SelectProjectModal
        isOpen={selectProjectModal}
        onClose={() => setSelectProjectModal(false)}
        setSelectedProject={(data) => {
          if (shouldUseStepModal) {
            handleTaskDataChange({ project: data });
          } else {
            setTaskData((prev) => ({ ...prev, project: data }));
          }
          getErrorList(data?.clientId);
        }}
      />

      {/* 📋 Task Review Form — required (or optional) before the task becomes Completed */}
      <TaskReviewFormDialog
        open={review.open}
        onOpenChange={closeReview}
        taskId={taskData.id || employee?._id}
        mode="fill"
        onSubmit={submitReview}
        onSkip={review.required ? undefined : () => submitReview(null)}
        submitting={reviewSubmitting}
        serverErrors={reviewErrors}
      />
    </>
  );
};

export default AddTaskModal;
