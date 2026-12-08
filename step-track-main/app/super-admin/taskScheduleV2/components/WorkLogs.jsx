/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";

import { PutCall, GetCall, PostCall } from "@/app/assets/apicall";
import { HotTableClass } from "@handsontable/react";
import { toast } from "sonner";
import Handsontable from "handsontable";
import { format } from "date-fns";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSelector } from "react-redux";
import AddEmpModel from "./AddEmpModel";
import { getPermissions } from "@/app/utilities/permissions";
import { MdAnalytics, MdAdd, MdClose } from "react-icons/md";
import { Loader2, Plus, Trash2, X, Check, ChevronsUpDown } from "lucide-react";
import LiveEmpHours from "./LiveEmpHours";
import "handsontable/styles/handsontable.min.css";
import "handsontable/styles/ht-theme-main.min.css";

// Shadcn UI Components
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { isErrorSelectable } from "./errorSelectable";

// Work Type options for dropdown
const WORK_TYPE_OPTIONS = [
  "Designer",
  "Record Owner",
  "Task Leader",
  "QC Member",
  "QC+Task Leader",
  "QC+Record Owner",
  "Record Owner+Task Leader",
];

export default function WorkLogs({
  initialData,
  isOpen,
  reLoad,
  totalErrorCount,
  realTimeUserData,
  wsRef,
  externalErrorList,
  onSaveRef,
  errorConfirmed,
}) {
  // Existing state
  const [employees, setEmployees] = useState([]);
  const [empIsOpen, setEmpIsOpen] = useState(false);
  const [realTimeUserDataModel, setRealTimeUserDataModel] = useState(false);
  const hotRef = useRef(null);
  const [tableHeaderDates, setTableHeaderDates] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const user = useSelector((state) => state.user.user);
  const [totalHours, setTotalHours] = useState(0);
  const [totalQCHours, setTotalQCHours] = useState(0);
  const [hideError, setHideError] = useState(true);
  const darkMode = useSelector((state) => state.user.darkMode); // Keeping for now if used elsewhere, generally shadcn handles dark mode through class

  // Error selection state
  const [errorList, setErrorList] = useState([]);
  const [errorModal, setErrorModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [selectedEmployeeIndex, setSelectedEmployeeIndex] = useState(null);
  const [openEmpCombobox, setOpenEmpCombobox] = useState(false);
  const [openErrorCombobox, setOpenErrorCombobox] = useState(false);

  // Get permissions for current user
  const workLogPermissions = getPermissions(user?.userRole, "work-logs");

  const isAdminOrSuper = ["Super", "admin", "Super Developer"].includes(user?.userRole);
  const canManageWorkLogs = isAdminOrSuper || workLogPermissions.canEdit || workLogPermissions.canAdd;
  const canSaveTask = isAdminOrSuper || workLogPermissions.canEdit;
  const canAddEmployee = isAdminOrSuper || workLogPermissions.canAdd;
  const canRemoveEmployee = isAdminOrSuper || workLogPermissions.canDelete;

  // Fetch error list (errors are now global, not client-specific)
  const getErrorList = useCallback(
    async () => {
      try {
        // Use POST to error/get-all-errors-v2 endpoint
        const res = await PostCall("error/get-all-errors-v2", { page: 1, limit: 1000, filter: 'active' }, user.token);
        if (res.status === 200) {
          // Backend returns 'errors' array in the response
          setErrorList(res.data?.errors || []);
        }
      } catch (error) {
        console.log("Error fetching error list:", error);
        toast.error("Failed to fetch error list");
      }
    },
    [user.token],
  );

  // Load error list when component opens
  useEffect(() => {
    if (externalErrorList && Array.isArray(externalErrorList)) {
      setErrorList(externalErrorList);
      return;
    }

    if (isOpen) {
      // Fetch global error list (errors are no longer client-specific)
      getErrorList();
    }
  }, [isOpen, getErrorList, externalErrorList]);

  // Handle errors
  const handleAddErrorClick = (employeeIndex, employee) => {
    if (!canManageWorkLogs) {
      toast.error("Access Denied: You don't have permission to manage errors");
      return;
    }

    const employeeWithErrors = {
      ...employee,
      errorListKeys: employee.employeeErrors?.map((err) => err._id) || [],
    };

    setSelectedEmployee(employeeWithErrors);
    setSelectedEmployeeIndex(employeeIndex);
    setErrorModal(true);
  };

  // Handle error selection - now accepts full error objects array from modal
  const handleSetErrorSelectedValues = (selectedErrors) => {
    if (selectedEmployeeIndex === null) return;

    // selectedErrors is now the full array from AddErrorModal with instanceId
    const formattedErrors = selectedErrors.map(err => ({
      _id: err._id,
      instanceId: err.instanceId, // Preserve instance for multi-select
      errorName: err.errorTypeId,
      errorTypeId: err.errorTypeId,
      errorColor: err.errorColor,
    }));

    setEmployees((prev) => {
      return prev.map((employee, index) => {
        if (index === selectedEmployeeIndex) {
          return {
            ...employee,
            errorListKeys: formattedErrors.map(e => e._id), // Keep for compatibility
            employeeErrors: formattedErrors,
          };
        }
        return employee;
      });
    });

    setSelectedEmployee((prev) => {
      if (prev) {
        return {
          ...prev,
          errorListKeys: formattedErrors.map(e => e._id),
          employeeErrors: formattedErrors,
        };
      }
      return prev;
    });

    toast.success(`${selectedErrors.length} error(s) assigned`);

    if (hotRef.current && hotRef.current.hotInstance) {
      setTimeout(() => {
        hotRef.current.hotInstance.render();
      }, 0);
    }
  };

  const handleSaveErrors = async () => {
    if (!selectedEmployee || selectedEmployeeIndex === null) {
      toast.error("No employee selected");
      return;
    }

    try {
      setLoading(true);
      const employeeData = generateJSON();

      if (!employeeData || !employeeData.employee) {
        toast.error("Failed to generate employee data. Please try again.");
        setLoading(false);
        return;
      }

      const payload = {
        _id: initialData._id,
        // ... (copying initialData fields, assuming initialData is passed correctly)
        // For simplicity and safety against stale initialData props, we might want to ensure we have fresh data,
        // but sticking to original logic logic:
        ...initialData,
        employee: employeeData.employee,
        draftingHours: employeeData.draftingHours,
        qcHours: employeeData.qcHours,
        totalErrorCount: employeeData.employee.reduce((total, emp) => {
          return total + (emp.employeeErrors?.length || 0);
        }, 0),
      };

      const res = await PutCall("task", payload, user.token);

      if (res.status === 200) {
        toast.success(`Errors updated for ${selectedEmployee.name}`);
        setErrorModal(false);
        setSelectedEmployee(null);
        setSelectedEmployeeIndex(null);
        if (reLoad) reLoad();
      } else {
        throw new Error("Failed to update task");
      }
    } catch (error) {
      console.log("Error saving task with updated errors:", error);
      toast.error("Failed to save errors to task");
    } finally {
      setLoading(false);
    }
  };

  const saveTask = async () => {
    if (!canSaveTask) {
      toast.error("Access Denied: You don't have permission to save tasks");
      return;
    }

    setLoading(true);
    try {
      let employeeData = generateJSON();

      if (!employeeData || !employeeData.employee) {
        toast.error("Failed to generate data. Please try again.");
        setLoading(false);
        return;
      }

      const obj = {
        ...initialData,
        draftingHours: employeeData.draftingHours,
        qcHours: employeeData.qcHours,
        employee: employeeData.employee,
        totalErrorCount: employeeData.employee.reduce((total, emp) => {
          return total + (emp.employeeErrors?.length || 0);
        }, 0),
      };

      const res = await PutCall("task", obj, user.token);

      if (res.status === 200) {
        toast.success(obj.project?.projectName || "Task saved");
      } else {
        throw new Error(`Server returned status: ${res.status}`);
      }
    } catch (error) {
      console.error("Error saving task:", error);
      toast.error("Failed to save task");
    } finally {
      setLoading(false);
      reLoad();
    }
  };

  useEffect(() => {
    if (onSaveRef) {
      onSaveRef.current = saveTask;
    }
  }, [onSaveRef, saveTask]);

  const normalizeDate = useCallback((dateString) => {
    try {
      if (!dateString) return null;
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return null;
      return format(date, "yyyy-MM-dd");
    } catch (error) {
      return null;
    }
  }, []);

  const normalizeEmployeeData = useCallback(
    (emps, dates) => {
      let a = emps?.map((emp) => {
        const workLogMap = {};
        (emp.workLogs || []).forEach((log) => {
          const normalizedDate = normalizeDate(log?.date);
          if (normalizedDate) {
            workLogMap[normalizedDate] = log;
          }
        });

        const completeWorkLogs = dates?.map((date) => {
          if (workLogMap[date]) {
            return {
              ...workLogMap[date],
              date,
            };
          } else {
            return {
              date,
              hours: 0,
              qcHours: 0,
              errorCodes: [],
            };
          }
        });

        return {
          ...emp,
          workLogs: completeWorkLogs,
          errorListKeys: emp.employeeErrors?.map((err) => err._id) || [],
        };
      });

      return a;
    },
    [normalizeDate],
  );

  const generateDateRange = useCallback((startDate, endDate) => {
    const dates = [];
    let currentDate = moment(startDate).format("YYYY-MM-DD");

    const finalEndDate = endDate
      ? moment(endDate).format("YYYY-MM-DD")
      : moment(startDate).add(4, "days").format("YYYY-MM-DD");

    while (currentDate <= finalEndDate) {
      dates.push(currentDate);
      currentDate = moment(currentDate).add(1, "days").format("YYYY-MM-DD");
    }

    return dates;
  }, []);

  const extractDatesFromEmployees = useCallback(
    (emps) => {
      const allDates = new Set();
      emps.forEach((emp) => {
        (emp.workLogs || []).forEach((log) => {
          const normalizedDate = normalizeDate(log?.date);
          if (normalizedDate) {
            allDates.add(normalizedDate);
          }
        });
      });

      const assignedDate = initialData?.assignedDate;
      if (assignedDate) {
        allDates.add(normalizeDate(assignedDate));
      }

      let sortedDates = Array.from(allDates).sort();

      if (sortedDates.length > 0) {
        const startDate = assignedDate
          ? normalizeDate(assignedDate)
          : sortedDates[0];
        const endDate = sortedDates[sortedDates.length - 1];

        return generateDateRange(startDate, endDate);
      }

      if (assignedDate) {
        return generateDateRange(assignedDate);
      }

      return generateDateRange(moment().format("YYYY-MM-DD"));
    },
    [normalizeDate, generateDateRange, initialData],
  );

  const initializeDefaultDates = useCallback(() => {
    if (initialData?.assignedDate) {
      return generateDateRange(initialData.assignedDate);
    }
    return generateDateRange(moment().format("YYYY-MM-DD"));
  }, [initialData, generateDateRange]);

  useEffect(() => {
    const initializeData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        let dates = [];
        let emps = [];

        if (initialData && initialData.employee && initialData.employee.length > 0) {
          emps = [...initialData.employee];
          dates = extractDatesFromEmployees(emps);
        } else {
          dates = initializeDefaultDates();
        }

        setTableHeaderDates(dates);

        if (emps.length > 0) {
          emps = emps.map((emp) => ({
            ...emp,
            employeeErrors: Array.isArray(emp.employeeErrors) ? emp.employeeErrors : [],
          }));
          setEmployees(normalizeEmployeeData(emps, dates));
        } else {
          setEmployees([]);
        }
      } catch (error) {
        console.log("Error initializing data:", error);
        setError("Failed to initialize. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    if (isOpen) {
      initializeData();
    }
  }, [
    isOpen,
    initialData,
    initializeDefaultDates,
    normalizeEmployeeData,
    extractDatesFromEmployees,
  ]);

  const removeEmployee = useCallback(
    (index) => {
      if (!canRemoveEmployee) {
        toast.error("Access Denied: You don't have permission to remove employees");
        return;
      }

      setEmployees((prev) => {
        const updated = [...prev];
        updated.splice(index, 1);
        return updated;
      });
    },
    [canRemoveEmployee],
  );

  const addNewDate = useCallback(() => {
    if (!canManageWorkLogs) {
      toast.error("Access Denied: You don't have permission to add dates");
      return;
    }

    setTableHeaderDates((prev) => {
      if (prev.length === 0) {
        return [moment().format("YYYY-MM-DD")];
      }
      const lastDate = prev[prev.length - 1];
      const nextDate = moment(lastDate).add(1, "days").format("YYYY-MM-DD");
      setEmployees((prevEmployees) =>
        normalizeEmployeeData(prevEmployees, [...prev, nextDate]),
      );
      return [...prev, nextDate];
    });
  }, [normalizeEmployeeData, canManageWorkLogs]);

  const removeDate = useCallback(() => {
    if (!canManageWorkLogs) {
      toast.error("Access Denied: You don't have permission to remove dates");
      return;
    }

    setTableHeaderDates((prev) => {
      if (prev.length === 0) return prev;
      setEmployees((prevEmployees) =>
        normalizeEmployeeData(prevEmployees, prev.slice(0, -1)),
      );
      return prev.slice(0, -1);
    });
  }, [normalizeEmployeeData, canManageWorkLogs]);

  const handleAddEmployee = () => {
    if (!canAddEmployee) {
      toast.error("Access Denied: You don't have permission to add employees");
      return;
    }
    setEmpIsOpen(true);
  };

  const getAvailableErrorTypes = useMemo(() => {
    const errorTypes = new Set();
    employees.forEach((emp) => {
      if (emp.employeeErrors && Array.isArray(emp.employeeErrors)) {
        emp.employeeErrors.forEach((err) => {
          if (err?.errorTypeId) {
            errorTypes.add(err?.errorTypeId);
          }
        });
      }
    });
    return Array.from(errorTypes).sort();
  }, [employees]);

  const formattedData = useMemo(() => {
    if (!employees.length) return [];
    const errorColumns = hideError ? [] : getAvailableErrorTypes;

    const safeEmployees = employees.map(emp => ({
      ...emp,
      workLogs: Array.isArray(emp.workLogs) ? emp.workLogs : [],
    }));

    const data = safeEmployees?.map((emp) => {
      let displayError = emp.errors;
      if ((!displayError || displayError === 0 || displayError === "0") && !errorConfirmed) {
        displayError = "-";
      }

      const baseRow = [
        displayError || (displayError === 0 ? "0" : ""),
        emp.initial,
      ];

      errorColumns.forEach((errorType) => {
        const hasError = emp.employeeErrors?.some(
          (err) => err?.errorTypeId === errorType,
        );
        baseRow.push(hasError ? errorType : "");
      });

      let empTotalHours = 0;
      let empTotalQCHours = 0;

      tableHeaderDates?.forEach((date) => {
        const workLog = emp.workLogs.find((log) => {
          const logDate = moment(log?.date).format("YYYY-MM-DD");
          return logDate === date;
        }) || {
          hours: 0,
          qcHours: 0,
        };

        const hours = parseFloat(workLog.hours) || 0;
        const qcHours = parseFloat(workLog.qcHours) || 0;

        empTotalHours += hours;
        empTotalQCHours += qcHours;

        baseRow.push(hours);
        baseRow.push(qcHours);
      });

      baseRow.push(empTotalHours);
      baseRow.push(empTotalQCHours);

      return baseRow;
    });

    if (data.length > 0) {
      const totalsRow = ["", "TOTAL"];
      errorColumns.forEach(() => {
        totalsRow.push("");
      });

      let grandTotalHours = 0;
      let grandTotalQCHours = 0;
      const firstDataColIndex = 2 + errorColumns.length;

      for (let col = firstDataColIndex; col < data[0].length; col++) {
        let colTotal = 0;
        for (let row = 0; row < data.length; row++) {
          colTotal += parseFloat(data[row][col]) || 0;
        }
        totalsRow.push(colTotal);

        if (col >= firstDataColIndex && col < data[0].length - 2) {
          if ((col - firstDataColIndex) % 2 === 0) {
            grandTotalHours += colTotal;
          } else {
            grandTotalQCHours += colTotal;
          }
        }
      }
      data.push(totalsRow);
    }

    return data;
  }, [employees, tableHeaderDates, getAvailableErrorTypes, hideError]);

  useEffect(() => {
    if (!employees || employees.length === 0) {
      setTotalHours(0);
      setTotalQCHours(0);
      return;
    }

    let calculatedHours = 0;
    let calculatedQCHours = 0;

    employees.forEach((emp) => {
      if (emp.workLogs && Array.isArray(emp.workLogs)) {
        emp.workLogs.forEach((log) => {
          calculatedHours += parseFloat(log.hours) || 0;
          calculatedQCHours += parseFloat(log.qcHours) || 0;
        });
      }
    });

    setTotalHours(calculatedHours);
    setTotalQCHours(calculatedQCHours);
  }, [employees]);

  const generateColumnHeaders = useCallback(() => {
    const errorColumns = hideError ? [] : getAvailableErrorTypes;
    const baseHeaders = ["", "Employee"];
    errorColumns.forEach((errorType) => baseHeaders.push(errorType));
    tableHeaderDates?.forEach((date) => {
      const formattedDate = moment(date).format("MMM DD");
      baseHeaders.push(formattedDate);
      baseHeaders.push("QC Hrs");
    });
    baseHeaders.push("Total Hours");
    baseHeaders.push("Total QC");
    return baseHeaders;
  }, [tableHeaderDates, getAvailableErrorTypes, hideError]);

  const generateColumnWidths = useCallback(() => {
    const errorColumns = hideError ? [] : getAvailableErrorTypes;
    const widths = [45, 150];
    errorColumns.forEach(() => widths.push(80));
    tableHeaderDates?.forEach(() => {
      widths.push(85);
      widths.push(85);
    });
    widths.push(100);
    widths.push(100);
    return widths;
  }, [tableHeaderDates, getAvailableErrorTypes, hideError]);

  const generateJSON = useCallback(() => {
    let calcTotalHours = 0;
    let calcTotalQCHours = 0;
    const errorColumns = hideError ? [] : getAvailableErrorTypes;

    const getList = (employee) => {
      let list = [];
      const keysToUse = employee.errorListKeys || employee.employeeErrors?.map(e => e._id) || [];
      keysToUse.forEach((errorId) => {
        const errorInfo = errorList.find((error) => error._id === errorId);
        if (errorInfo) {
          list.push({
            _id: errorInfo._id,
            errorName: errorInfo.errorTypeId,
            errorTypeId: errorInfo.errorTypeId,
            errorColor: errorInfo.textColor,
          });
        }
      });
      if (list.length === 0 && employee.employeeErrors?.length > 0) {
        return employee.employeeErrors;
      }
      return list;
    };

    if (!hotRef.current || !hotRef.current.hotInstance) {
      const employeeData = employees.map((emp) => {
        let empHours = 0;
        let empQCHours = 0;
        emp.workLogs?.forEach((log) => {
          empHours += parseFloat(log.hours) || 0;
          empQCHours += parseFloat(log.qcHours) || 0;
        });
        calcTotalHours += empHours;
        calcTotalQCHours += empQCHours;

        return {
          _id: emp._id,
          initial: emp.initial,
          color: emp.color || "#cccccc",
          firstName: emp.firstName || "",
          lastName: emp.lastName || "",
          name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Unknown",
          workType: emp.workType || "Designer",
          employeeErrors: getList(emp),
          workLogs: emp.workLogs || [],
        };
      });

      return {
        employee: employeeData,
        draftingHours: calcTotalHours,
        qcHours: calcTotalQCHours,
      };
    }

    try {
      hotRef.current.hotInstance.deselectCell();
      hotRef.current.hotInstance.render();

      const tableData = hotRef.current.hotInstance.getData();

      if (!Array.isArray(tableData) || tableData.length === 0) {
        const employeeData = employees.map((emp) => ({
          _id: emp._id,
          initial: emp.initial,
          color: emp.color || "#cccccc",
          firstName: emp.firstName || "",
          lastName: emp.lastName || "",
          name: emp.name || "Unknown",
          workType: emp.workType || "Designer",
          employeeErrors: getList(emp),
          workLogs: emp.workLogs || [],
        }));
        return {
          employee: employeeData,
          draftingHours: totalHours,
          qcHours: totalQCHours,
        };
      }

      const employeeData = tableData
        ?.slice(0, tableData.length - 1)
        .map((row, rowIndex) => {
          const [errors, initial, ...restData] = row;
          const dataStartIndex = hideError ? 0 : errorColumns.length;
          const hoursData = restData.slice(dataStartIndex);
          const originalEmployee = employees[rowIndex] || {};
          let workLog = [];

          tableHeaderDates.forEach((date, dateIndex) => {
            const hourIndex = dateIndex * 2;
            const qcHourIndex = hourIndex + 1;
            const hourValue = parseFloat(hoursData[hourIndex]) || 0;
            const qcHourValue = parseFloat(hoursData[qcHourIndex]) || 0;
            calcTotalHours += hourValue;
            calcTotalQCHours += qcHourValue;

            // Always include work log entries (even 0 hours) to preserve 'scheduled' assignments
            workLog.push({
              date: moment.utc(date, "YYYY-MM-DD").toISOString(),
              hours: Math.max(0, hourValue),
              qcHours: Math.max(0, qcHourValue),
            });
          });

          return {
            _id: originalEmployee._id || `emp_${rowIndex}`,
            initial: initial || originalEmployee.initial,
            color: originalEmployee.color || "#cccccc",
            firstName: originalEmployee.firstName || "",
            lastName: originalEmployee.lastName || "",
            name: originalEmployee.name || "Unknown",
            workType: originalEmployee.workType || "Designer",
            employeeErrors: getList(originalEmployee),
            workLogs: workLog,
          };
        });

      setTotalHours(calcTotalHours);
      setTotalQCHours(calcTotalQCHours);

      return {
        employee: employeeData,
        draftingHours: calcTotalHours,
        qcHours: calcTotalQCHours,
      };
    } catch (error) {
      console.log("Error generating JSON:", error);
      const employeeData = employees.map((emp) => ({
        _id: emp._id,
        initial: emp.initial,
        color: emp.color || "#cccccc",
        firstName: emp.firstName || "",
        lastName: emp.lastName || "",
        name: emp.name || "Unknown",
        workType: emp.workType || "Designer",
        employeeErrors: getList(emp),
        workLogs: emp.workLogs || [],
      }));
      return {
        employee: employeeData,
        draftingHours: totalHours,
        qcHours: totalQCHours,
      };
    }
  }, [
    employees,
    tableHeaderDates,
    getAvailableErrorTypes,
    hideError,
    errorList,
    totalHours,
    totalQCHours,
  ]);

  const handleTableChange = useCallback(
    (changes, source) => {
      if (source === "edit" && changes && changes.length > 0) {
        const errorColumns = hideError ? [] : getAvailableErrorTypes;
        const errorColumnsStartIndex = 2;
        const hoursDataStartIndex = errorColumnsStartIndex + errorColumns.length;
        const totalColumnsStart = hoursDataStartIndex + tableHeaderDates.length * 2;

        setEmployees((prevEmployees) => {
          const updatedEmployees = prevEmployees.map(emp => ({
            ...emp,
            workLogs: emp.workLogs ? emp.workLogs.map(log => ({ ...log })) : [],
          }));

          changes.forEach(([row, col, oldValue, newValue]) => {
            if (row >= updatedEmployees.length) return;
            if (col < hoursDataStartIndex) return;
            if (col >= totalColumnsStart) return;

            if (col >= hoursDataStartIndex && col < totalColumnsStart) {
              const employee = updatedEmployees[row];
              if (!employee) return;
              if (!employee.workLogs) employee.workLogs = [];

              const adjustedCol = col - hoursDataStartIndex;
              const dateIndex = Math.floor(adjustedCol / 2);
              const isQCHours = adjustedCol % 2 === 1;

              if (dateIndex < 0 || dateIndex >= tableHeaderDates.length) return;

              const date = tableHeaderDates[dateIndex];
              // Treat '-', '', null, undefined as 0. Block negative values.
              let hoursValue = 0;
              if (newValue !== null && newValue !== undefined && newValue !== '' && newValue !== '-') {
                hoursValue = Math.max(0, parseFloat(newValue) || 0);
              }

              const workLogIndex = employee.workLogs.findIndex((log) => {
                const logDate = moment(log.date).format("YYYY-MM-DD");
                return logDate === date;
              });

              if (workLogIndex >= 0) {
                employee.workLogs[workLogIndex] = {
                  ...employee.workLogs[workLogIndex],
                  ...(isQCHours ? { qcHours: hoursValue } : { hours: hoursValue })
                };
              } else {
                employee.workLogs.push({
                  date,
                  hours: isQCHours ? 0 : hoursValue,
                  qcHours: isQCHours ? hoursValue : 0,
                });
              }
            }
          });
          return updatedEmployees;
        });
      }
    },
    [tableHeaderDates, getAvailableErrorTypes, hideError],
  );

  // Normalize cell values before they're committed — allows 0, '-', and empty as valid inputs
  const handleBeforeChange = useCallback(
    (changes, source) => {
      if (!changes) return;
      const errorColumns = hideError ? [] : getAvailableErrorTypes;
      const hoursDataStartIndex = 2 + errorColumns.length;
      const totalColumnsStart = hoursDataStartIndex + tableHeaderDates.length * 2;

      for (let i = 0; i < changes.length; i++) {
        const [row, col, oldValue, newValue] = changes[i];
        // Only process hour data columns (not error, employee, or total columns)
        if (col >= hoursDataStartIndex && col < totalColumnsStart) {
          // Convert '-', empty string, null to 0
          if (newValue === '-' || newValue === '' || newValue === null || newValue === undefined) {
            changes[i][3] = 0;
          } else {
            const parsed = parseFloat(newValue);
            if (isNaN(parsed)) {
              changes[i][3] = 0;
            } else {
              // Block negative values
              changes[i][3] = Math.max(0, parsed);
            }
          }
        }
      }
    },
    [tableHeaderDates, getAvailableErrorTypes, hideError],
  );

  // Configure cells — hour columns get numeric type with allowEmpty
  const getCellsMeta = useCallback(
    (row, col) => {
      const errorColumns = hideError ? [] : getAvailableErrorTypes;
      const hoursDataStartIndex = 2 + errorColumns.length;
      const totalColumnsStart = hoursDataStartIndex + tableHeaderDates.length * 2;
      const isLastRow = formattedData && row === formattedData.length - 1;

      // Hour data columns
      if (col >= hoursDataStartIndex && col < totalColumnsStart) {
        return {
          type: 'numeric',
          allowEmpty: true,
          readOnly: isLastRow || !canManageWorkLogs, // Total row is read-only
        };
      }

      // Total columns are always read-only
      if (col >= totalColumnsStart) {
        return { readOnly: true };
      }

      // Employee and error columns
      if (col < 2) {
        return { readOnly: true };
      }

      return {};
    },
    [tableHeaderDates, getAvailableErrorTypes, hideError, formattedData, canManageWorkLogs],
  );

  // Renderers (Including simplified/cleaned versions of original renderers)
  const removeIconRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      td.innerHTML = "";
      td.className = "text-center align-middle";

      if (row === instance.countRows() - 1) {
        td.className = cn(
          "text-center align-middle font-bold",
          darkMode ? "bg-gray-700 text-gray-200" : "bg-slate-100 text-slate-700"
        );
        return td;
      }

      td.className = cn(
        "text-center align-middle",
        darkMode ? "bg-gray-800 text-gray-200" : "bg-white text-slate-600"
      );

      const container = document.createElement("div");
      container.className = "flex items-center justify-center w-full h-full gap-2";

      const errorText = document.createElement("span");
      errorText.textContent = value || String(row + 1);
      errorText.className = "flex-grow font-medium";
      container.appendChild(errorText);

      if (canRemoveEmployee) {
        const removeIcon = document.createElement("div");
        removeIcon.innerHTML = "✕";
        removeIcon.className = cn(
          "flex items-center justify-center w-5 h-5 rounded-full text-[10px] cursor-pointer transition-colors",
          darkMode ? "bg-gray-700 text-red-500 hover:bg-red-500 hover:text-white" : "bg-red-100 text-red-500 hover:bg-red-500 hover:text-white"
        );
        removeIcon.onclick = (e) => {
          e.stopPropagation();
          removeEmployee(row);
        };
        container.appendChild(removeIcon);
      }

      td.appendChild(container);
      return td;
    },
    [removeEmployee, darkMode, canRemoveEmployee],
  );

  const initialRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      td.innerHTML = "";
      td.className = "text-center align-middle p-2";

      if (row === instance.countRows() - 1) {
        td.textContent = value;
        td.className = cn(
          "text-center align-middle font-extrabold text-sm tracking-wide",
          darkMode ? "bg-gray-700 text-gray-200" : "bg-slate-100 text-slate-700"
        );
        return td;
      }

      const employee = employees[row];
      if (!employee) return td;

      const bgColor = employee.color || (darkMode ? "#4B5563" : "#6366f1");
      td.style.background = `linear-gradient(135deg, ${bgColor} 0%, ${bgColor}dd 100%)`;
      td.style.color = "#ffffff";
      td.style.boxShadow = "inset 0 -2px 4px rgba(0,0,0,0.1)";

      const container = document.createElement("div");
      container.className = "flex flex-col items-center justify-center gap-1.5 w-full";

      const nameSpan = document.createElement("span");
      nameSpan.textContent = value || employee.initial || "EMP";
      nameSpan.className = "font-bold text-sm tracking-wide drop-shadow-sm";
      container.appendChild(nameSpan);

      const selectWrapper = document.createElement("div");
      selectWrapper.className = "relative inline-flex items-center";

      const selectElement = document.createElement("select");
      selectElement.className = "text-[11px] py-1 pl-2 pr-6 rounded-xl border-2 border-white/40 bg-white/15 backdrop-blur-sm text-white font-semibold text-center cursor-pointer outline-none appearance-none transition-all hover:bg-white/30 hover:border-white/70 focus:ring-2 focus:ring-white/30";
      selectElement.onmousedown = (e) => e.stopPropagation();

      WORK_TYPE_OPTIONS.forEach((option) => {
        const optionElement = document.createElement("option");
        optionElement.value = option;
        optionElement.textContent = option;
        optionElement.selected = option === (employee.workType || "Designer");
        optionElement.className = "text-gray-800 bg-white p-2";
        selectElement.appendChild(optionElement);
      });

      selectElement.addEventListener("change", (e) => {
        const newValue = e.target.value;
        setEmployees((prevEmployees) => {
          const updatedEmployees = [...prevEmployees];
          if (updatedEmployees[row]) {
            updatedEmployees[row].workType = newValue;
          }
          return updatedEmployees;
        });
      });

      const arrow = document.createElement("span");
      arrow.textContent = "▼";
      arrow.className = "absolute right-2 top-1/2 -translate-y-1/2 text-[8px] text-white/80 pointer-events-none";

      selectWrapper.appendChild(selectElement);
      selectWrapper.appendChild(arrow);
      container.appendChild(selectWrapper);
      td.appendChild(container);

      return td;
    },
    [employees, darkMode],
  );

  const errorCodeRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      td.innerHTML = "";
      if (row === instance.countRows() - 1) {
        // Total row styling managed by CSS/className mostly
        return td;
      }

      const employee = employees[row];
      if (!employee) return td;

      const container = document.createElement("div");
      container.className = "flex items-center justify-between w-full h-full p-0.5 relative group";

      const errorArea = document.createElement("div");
      errorArea.className = "flex-grow text-center text-[9px] overflow-hidden rounded px-1 font-bold";

      if (employee && value) {
        const errorInfo = employee.employeeErrors?.find(
          (err) => err?.errorTypeId === value,
        );
        if (errorInfo) {
          errorArea.textContent = value;
          errorArea.style.backgroundColor = errorInfo.errorColor || errorInfo.textColor || "pink";
          errorArea.style.color = "white";
          td.style.backgroundColor = errorInfo.errorColor || errorInfo.textColor || "pink";
        }
      }

      container.appendChild(errorArea);

      if (canManageWorkLogs) {
        const addBtn = document.createElement("button");
        addBtn.innerHTML = "+";
        addBtn.className = "hidden group-hover:flex absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 items-center justify-center bg-emerald-500 text-white rounded text-[10px] font-bold shadow-sm hover:bg-emerald-600";
        addBtn.onclick = (e) => {
          e.stopPropagation();
          handleAddErrorClick(row, employee);
        };
        container.appendChild(addBtn);
      }

      td.appendChild(container);
      return td;
    },
    [employees, canManageWorkLogs],
  );

  useEffect(() => {
    if (Handsontable && Handsontable.renderers) {
      Handsontable.renderers.registerRenderer("initialRenderer", initialRenderer);
      Handsontable.renderers.registerRenderer("removeIconRenderer", removeIconRenderer);
      Handsontable.renderers.registerRenderer("errorCodeRenderer", errorCodeRenderer);
    }
  }, [initialRenderer, removeIconRenderer, errorCodeRenderer]);

  if (!isOpen) return null;

  const generateNestedHeaders = () => {
    const errorColumns = hideError ? [] : getAvailableErrorTypes;
    if (errorColumns.length === 0) {
      return [
        [
          { label: "", colspan: 2 },
          ...tableHeaderDates.map((date) => ({
            label: moment(date).format("ddd, MMM DD"),
            colspan: 2,
          })),
          { label: "TOTALS", colspan: 2 },
        ],
        [
          "",
          "EMPLOYEE",
          ...tableHeaderDates.flatMap(() => ["HOURS", "QC HRS"]),
          "TOTAL HRS",
          "TOTAL QC",
        ],
      ];
    } else {
      return [
        [
          { label: "", colspan: 2 },
          { label: "⚠️ ERROR CODES", colspan: errorColumns.length },
          ...tableHeaderDates.map((date) => ({
            label: format(new Date(date), "EEE, MMM dd"),
            colspan: 2,
          })),
          { label: "TOTALS", colspan: 2 },
        ],
        [
          "",
          "EMPLOYEE",
          ...errorColumns,
          ...tableHeaderDates.flatMap(() => ["HOURS", "QC HRS"]),
          "TOTAL HRS",
          "TOTAL QC",
        ],
      ];
    }
  };

  return (
    <>
      <div className="flex my-4 gap-3 items-center flex-wrap">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <span className="text-xl">📋</span>
            Employee Work Logs
          </h2>

          {(totalHours > 0 || totalQCHours > 0) && (
            <div className="flex gap-2">
              <Badge variant="default" className="bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 border-0">
                {totalHours.toFixed(1)} hrs
              </Badge>
              <Badge variant="default" className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 border-0">
                {totalQCHours.toFixed(1)} QC hrs
              </Badge>
            </div>
          )}

          {canManageWorkLogs && (
            <>
              <Button variant="outline" size="sm" onClick={removeDate} disabled={isLoading} className="h-8">
                Remove Date
              </Button>
              <Button variant="outline" size="sm" onClick={addNewDate} disabled={isLoading} className="h-8">
                Add Date
              </Button>
            </>
          )}

          {canAddEmployee && (
            <Button variant="outline" size="sm" onClick={handleAddEmployee} disabled={isLoading} className="h-8">
              Add Employee
            </Button>
          )}

          {canManageWorkLogs && employees.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              className="h-8"
              onClick={() => {
                if (employees.length === 1) {
                  handleAddErrorClick(0, employees[0]);
                } else {
                  setErrorModal(true);
                  setSelectedEmployee(null);
                  setSelectedEmployeeIndex(null);
                }
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Errors
            </Button>
          )}

          {totalErrorCount > 0 && (
            <Button
              size="sm"
              variant={hideError ? "default" : "destructive"}
              className="h-8"
              onClick={() => setHideError((prev) => !prev)}
            >
              {hideError ? "Show Errors" : "Hide Errors"} ({totalErrorCount})
            </Button>
          )}

          {canAddEmployee && (
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
              onClick={() => setRealTimeUserDataModel(true)}
            >
              <MdAnalytics size={16} />
            </Button>
          )}

          {canSaveTask && (
            <Button
              size="sm"
              onClick={saveTask}
              disabled={loading}
              className="h-8 ml-auto"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Task
            </Button>
          )}
        </div>
      </div>

      {employees.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <Card className="bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-900/20 dark:to-indigo-800/20 border-blue-200 dark:border-blue-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">👥</span>
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">Team Size</span>
              </div>
              <div className="text-2xl font-bold text-blue-700 dark:text-blue-300">{employees.length}</div>
              <div className="text-xs text-blue-500 dark:text-blue-400 mt-1">assigned employees</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-purple-50 to-violet-100 dark:from-purple-900/20 dark:to-violet-800/20 border-purple-200 dark:border-purple-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">📅</span>
                <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wide">Duration</span>
              </div>
              <div className="text-2xl font-bold text-purple-700 dark:text-purple-300">{tableHeaderDates.length}</div>
              <div className="text-xs text-purple-500 dark:text-purple-400 mt-1">working days</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-50 to-emerald-100 dark:from-green-900/20 dark:to-emerald-800/20 border-green-200 dark:border-green-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">⏱️</span>
                <span className="text-xs font-semibold text-green-600 dark:text-green-400 uppercase tracking-wide">Avg Hours</span>
              </div>
              <div className="text-2xl font-bold text-green-700 dark:text-green-300">
                {employees.length > 0 ? (totalHours / employees.length).toFixed(1) : 0}
              </div>
              <div className="text-xs text-green-500 dark:text-green-400 mt-1">per employee</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-900/20 dark:to-orange-800/20 border-amber-200 dark:border-amber-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">📊</span>
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wide">QC Ratio</span>
              </div>
              <div className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                {totalHours > 0 ? Math.round((totalQCHours / totalHours) * 100) : 0}%
              </div>
              <div className="text-xs text-amber-500 dark:text-amber-400 mt-1">quality control</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="my-4 shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
        <CardContent className="p-0">
          <div className="grid">
            <div className="max-w-[100%] overflow-x-auto">
              {isLoading ? (
                <div className="flex flex-col gap-2 justify-center items-center h-64 text-muted-foreground">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <p>Loading data...</p>
                </div>
              ) : error ? (
                <div className="text-destructive flex justify-center items-center h-64">
                  {error}
                </div>
              ) : employees.length === 0 ? (
                <div className="flex justify-center items-center h-64 text-muted-foreground flex-col gap-2">
                  <p>No employees available.</p>
                  {canAddEmployee && <p className="text-xs">Click "Add Employee" to get started.</p>}
                </div>
              ) : (
                <HotTableClass
                  ref={hotRef}
                  headerClassName="dark"
                  fixedColumnsStart={2}
                  data={formattedData}
                  colHeaders={generateColumnHeaders()}
                  colWidths={generateColumnWidths()}
                  rowHeaders={true}
                  width="100%"
                  height="auto"
                  className="htCenter htMiddle"
                  licenseKey="non-commercial-and-evaluation"
                  themeName={darkMode ? "ht-theme-main-dark-auto" : "ht-theme-main"}
                  afterChange={handleTableChange}
                  beforeChange={handleBeforeChange}
                  cells={getCellsMeta}
                  nestedHeaders={generateNestedHeaders()}
                />
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {canAddEmployee && (
        <AddEmpModel
          isOpen={empIsOpen}
          onClose={() => setEmpIsOpen(false)}
          from={"Edit"}
          addSelectedEmployee={employees}
          setAddSelectedEmployee={setEmployees}
          tableHeaderDates={tableHeaderDates}
        />
      )}

      <Dialog open={errorModal} onOpenChange={(open) => {
        if (!open) {
          setErrorModal(false);
          setSelectedEmployee(null);
          setSelectedEmployeeIndex(null);
        }
      }}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {selectedEmployee
                ? `Select Errors - ${selectedEmployee?.name}`
                : "Select Employee & Errors"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {!selectedEmployee && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Select Employee</label>
                <Popover open={openEmpCombobox} onOpenChange={setOpenEmpCombobox}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={openEmpCombobox}
                      className="w-full justify-between"
                    >
                      {selectedEmployee
                        ? selectedEmployee.name
                        : "Select employee..."}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[400px] p-0">
                    <Command>
                      <CommandInput placeholder="Search employee..." />
                      <CommandList>
                        <CommandEmpty>No employee found.</CommandEmpty>
                        <CommandGroup>
                          {employees.map((emp, idx) => (
                            <CommandItem
                              key={emp._id}
                              value={emp.name}
                              onSelect={() => {
                                const employeeWithErrors = {
                                  ...emp,
                                  errorListKeys: emp.employeeErrors?.map((err) => err._id) || [],
                                };
                                setSelectedEmployee(employeeWithErrors);
                                setSelectedEmployeeIndex(idx);
                                setOpenEmpCombobox(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  selectedEmployee?._id === emp._id ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: emp.color }} />
                                {emp.name}
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            )}

            {selectedEmployee && (
              <>
                <div className="flex items-center gap-3 p-3 bg-muted rounded-lg border">
                  <div
                    className="w-8 h-8 rounded-full border-2 border-background shadow-sm"
                    style={{ backgroundColor: selectedEmployee.color }}
                  />
                  <div className="flex-1">
                    <p className="font-semibold text-sm">{selectedEmployee.name}</p>
                    <p className="text-xs text-muted-foreground">{selectedEmployee.initial}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelectedEmployee(null);
                      setSelectedEmployeeIndex(null);
                    }}
                  >
                    Change
                  </Button>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Errors</label>
                  <Popover open={openErrorCombobox} onOpenChange={setOpenErrorCombobox}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={openErrorCombobox}
                        className="w-full justify-between h-auto min-h-[40px]"
                      >
                        <div className="flex flex-wrap gap-1">
                          {selectedEmployee.errorListKeys?.length > 0 ? (
                            selectedEmployee.errorListKeys.map(id => {
                              const err = errorList.find(e => e._id === id);
                              return err ? <Badge key={id} style={{ backgroundColor: err.textColor }} className="text-[10px]">{err.errorTypeId}</Badge> : null;
                            })
                          ) : (
                            <span className="text-muted-foreground font-normal">Select errors...</span>
                          )}
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[400px] p-0">
                      <Command>
                        <CommandInput placeholder="Search error codes..." />
                        <CommandList>
                          <CommandEmpty>No errors found.</CommandEmpty>
                          <CommandGroup>
                            {errorList.filter((err) => isErrorSelectable(err) || selectedEmployee.errorListKeys?.includes(err._id)).map((err) => {
                              const isSelected = selectedEmployee.errorListKeys?.includes(err._id);
                              return (
                                <CommandItem
                                  key={err._id}
                                  value={err.errorTypeId}
                                  onSelect={() => {
                                    const currentKeys = selectedEmployee.errorListKeys || [];
                                    const newKeys = isSelected
                                      ? currentKeys.filter(k => k !== err._id)
                                      : [...currentKeys, err._id];
                                    handleSetErrorSelectedValues(newKeys);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      isSelected ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  <div className="flex flex-col">
                                    <span className="font-bold">{err.errorTypeId}</span>
                                    <span className="text-[10px] text-muted-foreground">{err.description}</span>
                                  </div>
                                  <div className="ml-auto w-3 h-3 rounded-full" style={{ backgroundColor: err.textColor }} />
                                </CommandItem>
                              );
                            })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  {(!errorList || errorList.length === 0) && (
                    <p className="text-[10px] text-destructive">
                      No error types configuration found for this project client.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setErrorModal(false);
                setSelectedEmployee(null);
                setSelectedEmployeeIndex(null);
              }}
            >
              Cancel
            </Button>
            {selectedEmployee && (
              <Button onClick={handleSaveErrors}>
                Save Errors
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LiveEmpHours
        realTimeUserData={realTimeUserData}
        isOpen={realTimeUserDataModel}
        onOpen={() => { }}
        onOpenChange={() => {
          setRealTimeUserDataModel(false);
        }}
      />
    </>
  );
}
