/* eslint-disable @typescript-eslint/no-unused-vars */
import { DeleteCall, GetCall, PutCall } from "@/app/assets/apicall";
import { ExcelLoading } from "@/app/assets/SkletonLoaders";
import HotTable, { HotTableClass } from "@handsontable/react";
import { addToast, Button } from "@heroui/react";
import Handsontable from "handsontable";
import { ChevronDown, ChevronsUpDown, ChevronUp, Edit } from "lucide-react";
import { format, addDays, parseISO, isValid, isBefore, isSameDay } from "date-fns";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSelector } from "react-redux";
import AddEmpModel from "./AddEmpModel";
import { MdDelete } from "react-icons/md";
import DeleteConfirm from "@/app/components/DeleteConfirm";

function DevelopmentTableComponent({
  setSelectedEmployee,
  setAddDevelopmentTask,
  setForPurpose,
  reloaded,
  activeSecondaryTab,
  setReloaded,
}) {
  const user = useSelector((state) => state.user.user);
  const hotRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [developemtTaskData, setDevelopemtTaskData] = useState([]);
  const [developemtCompletedTaskData, setDevelopemtCompletedTaskData] =
    useState([]);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteTask, setDeleteTask] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    getDevelopementTask();
    getCompletedDevelopementTask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloaded]);

  const getDevelopementTask = async () => {
    setLoading(true);
    try {
      const res = await GetCall("development-task/all", "", user.token);
      const res1 = await GetCall("completed-development-task", "", user.token);

      let task = [];
      let completedTask = [];

      if (res.status === 200 || res.status === 304) {
        task = [...res.data.tasks];
      }

      if (res1.status === 200 || res.status === 304) {
        completedTask = [...res1.data.tasks];
      }

      // Combine tasks, with first tasks coming before completed tasks
      const combinedTasks = [...task];

      // If you want to set the combined tasks to state
      setDevelopemtTaskData(combinedTasks);

      return combinedTasks;
    } catch (error) {
      console.log("Error fetching development tasks:", error);
      return [];
    } finally {
      setLoading(false);
    }
  };
  const getCompletedDevelopementTask = async () => {
    setLoading(true);
    try {
      const res = await GetCall("completed-development-task", "", user.token);
      if (res.status === 200) {
        let data = res.data.tasks;
        setDevelopemtCompletedTaskData([
          {
            departmentName: "Completed Task",
            clientName: "Completed Task",
            tasks: [],
          },
          ...data,
        ]);
      } else {
        setDevelopemtCompletedTaskData([]);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const handelDelete = async (id) => {
    setDeleteLoading(true);
    try {
      if (!id) return;
      const res = await DeleteCall("development-task", { id: id }, user.token);
      if (res.status == 200) {
        addToast({
          title: "Success ",
          description: "Development Task Deleted successfully",
          color: "success",
        });
        getDevelopementTask();
        setSelectedEmployee(null);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setDeleteLoading(false);
      setDeleteModal(false);
    }
  };

  const TaskDataTable = ({ item, reLoad }) => {
    const [expandedRows, setExpandedRows] = useState({});
    const [selectedTaskData, setSelectedTaskData] = useState(null);
    const [taskModal, setEditModal] = useState(false);
    const [sortConfig, setSortConfig] = useState({
      key: null,
      direction: null,
    });
    const [filters, setFilters] = useState({
      logSheet: null,
      query: null,
    });

    const formatDate = (dateString, formatStr = null) => {
      if (!dateString) return "N/A";
      try {
        return format(new Date(dateString), formatStr || "MMM dd yyyy");
      } catch (e) {
        return "Invalid Date";
      }
    };

    const toggleRowExpand = (id) => {
      setExpandedRows({
        [id]: !expandedRows[id],
      });
    };

    const handleSort = (key) => {
      let direction = "ascending";

      if (sortConfig.key === key) {
        direction =
          sortConfig.direction === "ascending"
            ? "descending"
            : sortConfig.direction === "descending"
              ? null
              : "ascending";
      }

      setSortConfig({ key, direction });
    };

    const handleFilter = (key, value) => {
      setFilters((prev) => ({
        ...prev,
        [key]: value === prev[key] ? null : value,
      }));
    };

    const getSortIcon = (columnName) => {
      if (sortConfig.key !== columnName) {
        return <ChevronsUpDown size={14} />;
      }

      if (sortConfig.direction === "ascending") {
        return <ChevronUp size={14} />;
      }

      if (sortConfig.direction === "descending") {
        return <ChevronDown size={14} />;
      }

      return <ChevronsUpDown size={14} />;
    };

    const StatusBadge = ({ status }) => {
      let bgColor = "bg-gray-200";

      if (status === "In Progress") bgColor = "bg-blue-200";
      if (status === "Pending") bgColor = "bg-yellow-200";
      if (status === "Completed") bgColor = "bg-green-200";
      if (status === "High") bgColor = "bg-red-200";
      if (status === "Moderate") bgColor = "bg-orange-200";

      return (
        <span className={`px-2 py-1 rounded-full  font-medium ${bgColor}`}>
          {status}
        </span>
      );
    };

    // Sorting logic for tasks
    const sortedData = item.map((client) => {
      const sortedTasks = [...client.tasks];

      if (sortConfig.key && sortConfig.direction) {
        sortedTasks.sort((a, b) => {
          let aValue, bValue;

          switch (sortConfig.key) {
            case "date":
              aValue = new Date(a.assignedDate).getTime();
              bValue = new Date(b.assignedDate).getTime();
              break;
            case "projectName":
              aValue = a.projectName || "";
              bValue = b.projectName || "";
              break;
            case "draftingHours":
              aValue = a.draftingHours || 0;
              bValue = b.draftingHours || 0;
              break;
            case "team":
              aValue = a.employee?.length || 0;
              bValue = b.employee?.length || 0;
              break;
            default:
              aValue = a[sortConfig.key] || "";
              bValue = b[sortConfig.key] || "";
          }

          // Handle string comparison
          if (typeof aValue === "string") {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
          }

          if (aValue < bValue) {
            return sortConfig.direction === "ascending" ? -1 : 1;
          }
          if (aValue > bValue) {
            return sortConfig.direction === "ascending" ? 1 : -1;
          }
          return 0;
        });
      }

      return {
        ...client,
        tasks: sortedTasks,
      };
    });

    // Define table headers
    const tableHeaders = [
      { id: "actions", label: "Actions", sortable: false, width: "80px" },
      { id: "date", label: "Date", sortable: true, width: "120px" },
      {
        id: "projectName",
        label: "Project Name",
        sortable: true,
        width: "200px",
      },
      {
        id: "draftingHours",
        label: "Total Drafting Hrs",
        sortable: true,
        width: "150px",
      },
      { id: "team", label: "Team", sortable: true, width: "200px" },
    ];

    return (
      <div className="flex flex-col gap-4 p-0 bg-gray-50">
        <div className="w-full bg-white rounded-md shadow-sm overflow-hidden border border-gray-200">
          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead className=" slate-color sticky top-0 z-10">
                <tr>
                  {tableHeaders.map((header, index) => (
                    <th
                      key={index}
                      style={{
                        width: header.width,
                      }}
                      className="p-2 bg-gray-100 border-b border-gray-300  font-medium text-gray-700 text-center"
                    >
                      <div className="flex items-center justify-center gap-1">
                        {header.label}
                        {header.sortable && (
                          <button
                            onClick={() => handleSort(header.id)}
                            className="ml-1 focus:outline-none"
                          >
                            {getSortIcon(header.id)}
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="taskTable dark:bg-gray-800">
                {sortedData.map((data, index) => (
                  <React.Fragment key={index}>
                    <tr>
                      <td colSpan={5}>
                        <h2
                          className={`text-sm font-semibold flex justify-center items-center ${data?.departmentName == "Completed Task" ? "dark:bg-green-500 bg-green-400 text-white p-1  " : "text-blue-800  dark:text-white bg-blue-100 dark:bg-gray-400"} `}
                        >
                          {data?.clientName}
                        </h2>
                      </td>
                    </tr>
                    {data?.tasks?.map((task, i) => (
                      <React.Fragment key={i}>
                        <tr
                          className="hover:bg-blue-50 hover:dark:bg-gray-700 transition-colors cursor-pointer border-b border-gray-100 text-center"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleRowExpand(task?._id);
                          }}
                        >
                          <td className=" w-[100px]  p-1 text-sm text-center">
                            <div className="flex gap-1 justify-center items-center">
                              <div
                                className="flex items-center gap-2 justify-center"
                                onClick={(e) => {
                                  if (
                                    user?.userRole === "Super" ||
                                    user?.userRole === "Super Developer"
                                  ) {
                                    e.stopPropagation();
                                    setAddDevelopmentTask(true);
                                    setForPurpose("edit");
                                    setSelectedEmployee(task);
                                  }
                                }}
                              >
                                {" "}
                                <div
                                  className={`aspect-square w-3 h-3 ${task.employee.some(
                                    (item) => item._id == user._id,
                                  )
                                      ? "bg-green-400"
                                      : ""
                                    } rounded-full`}
                                ></div>
                                <Edit size={16} />
                              </div>
                              <div
                                className="flex items-center gap-2 justify-center"
                                onClick={(e) => {
                                  if (
                                    user?.userRole === "Super" ||
                                    user?.userRole === "Super Developer"
                                  ) {
                                    e.stopPropagation();
                                    setDeleteModal(true);
                                    setDeleteTask(task);
                                  }
                                }}
                              >
                                <div></div>

                                <MdDelete
                                  style={{ height: "16px", fontSize: "18px" }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="p-1  text-center">
                            {formatDate(task.assignedDate, "MMM dd")}
                          </td>
                          <td className="p-1 ">
                            <div
                              className="font-medium text-center truncate "
                              title={task?.projectName}
                            >
                              {task?.projectName}
                            </div>
                          </td>
                          <td className="p-1 ">{task?.draftingHours}</td>
                          <td className="p-1  align-middle">
                            <div className="flex justify-center min-w-[150px]">
                              <div className="flex gap-[1px] max-w-[150px] overflow-scroll scrollbar-hide">
                                {task?.employee?.map((emp, i) => (
                                  <div
                                    key={i}
                                    className="min-w-6 h-6 rounded-full flex items-center justify-center text-white text-[9px] border-1 border-black"
                                    style={{
                                      backgroundColor: emp.color || "#6B7280",
                                    }}
                                    title={emp.name}
                                  >
                                    {emp.initial}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>

                        {expandedRows[task?._id] && (
                          <tr>
                            <td
                              colSpan={tableHeaders.length}
                              className="p-0 border-b border-gray-200"
                            >
                              <div className="bg-blue-50 dark:bg-gray-800 p-4">
                                <div className="grid grid-cols-2 gap-8 mb-4">
                                  <div className="bg-white dark:bg-gray-700 p-4 rounded-md shadow-sm">
                                    <h3 className="text-sm font-semibold text-blue-800 dark:text-green-500 mb-3 border-b pb-2">
                                      Project Information
                                    </h3>
                                    <div className="grid grid-cols-2 gap-y-2 ">
                                      <div className="text-gray-600 dark:text-gray-100">
                                        Project Name:
                                      </div>
                                      <div className="font-medium">
                                        {task?.projectName}
                                      </div>

                                      <div className="text-gray-600 dark:text-gray-100">
                                        Client:
                                      </div>
                                      <div className="font-medium">
                                        {task?.clientName}
                                      </div>

                                      <div className="text-gray-600 dark:text-gray-100">
                                        Record Owner:
                                      </div>
                                      <div className="font-medium">
                                        {task?.recordOwnerName}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-white p-4 dark:bg-gray-700 rounded-md shadow-sm">
                                    <h3 className="text-sm font-semibold text-blue-800  dark:text-green-500  mb-3 border-b pb-2">
                                      Task Information
                                    </h3>
                                    <div className="grid grid-cols-2 gap-y-2 ">
                                      <div className="text-gray-600 dark:text-gray-100">
                                        Assigned Date:
                                      </div>
                                      <div className="font-medium">
                                        {formatDate(task?.assignedDate)}
                                      </div>

                                      <div className="text-gray-600 dark:text-gray-100">
                                        Drafting Hours:
                                      </div>
                                      <div className="font-medium">
                                        {task?.draftingHours}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <WorkLogs
                                  reLoad={reLoad}
                                  isOpen={expandedRows[task?._id]}
                                  initialData={task}
                                />
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {loading ? (
        <div className="flex justify-center items-center">
          <ExcelLoading />
        </div>
      ) : (
        <>
          {activeSecondaryTab == "Task" && (
            <TaskDataTable
              item={developemtTaskData}
              reLoad={getDevelopementTask}
            />
          )}
          {activeSecondaryTab == "Completed Task" && (
            <TaskDataTable
              item={developemtCompletedTaskData}
              reLoad={getDevelopementTask}
            />
          )}
        </>
      )}
      <DeleteConfirm
        isOpen={deleteModal}
        onClose={() => setDeleteModal(false)}
        handelDelete={() => handelDelete(deleteTask._id)}
        deleteLoading={deleteLoading}
      />
    </>
  );
}

export default DevelopmentTableComponent;

const WorkLogs = ({ initialData, isOpen, reLoad, totalErrorCount }) => {
  const [employees, setEmployees] = useState([]);
  const [empIsOpen, setEmpIsOpen] = useState(false);
  const hotRef = useRef(null);
  const [tableHeaderDates, setTableHeaderDates] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const user = useSelector((state) => state.user.user);
  const [totalHours, setTotalHours] = useState(0);
  // const [totalQCHours, setTotalQCHours] = useState(0);
  const [hideError, setHideError] = useState(true);
  const darkMode = useSelector((state) => state.user.darkMode);
  const saveTask = async () => {
    setLoading(true);
    let employeeData = generateJSON();
    const obj = {
      ...initialData,
      draftingHours: employeeData.draftingHours,
      employee: employeeData.employee,
    };
    try {
      const res = await PutCall("development-task", obj, user.token);
      if (res.status === 200) {
        addToast({
          title: "Updated Successfully",
          description: obj.projectName,
          color: "success",
          timeout: 5000,
        });
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
      reLoad();
    }
  };

  const normalizeDate = useCallback((dateString) => {
    try {
      const date = new Date(dateString);
      if (isValid(date)) {
        return format(date, "yyyy-MM-dd");
      }
      return null;
    } catch (error) {
      console.log("Invalid date format:", dateString);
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
            };
          }
        });

        return {
          ...emp,
          workLogs: completeWorkLogs,
        };
      });

      return a;
    },
    [normalizeDate],
  );

  const generateDateRange = useCallback((startDate, endDate) => {
    const dates = [];
    let currentDate = new Date(startDate);
    const end = endDate ? new Date(endDate) : addDays(new Date(startDate), 4);

    // We compare strings to avoid time issues, or compare timestamps of start of days
    // But since we want "YYYY-MM-DD" array, let's just loop

    // Normalize to start of day integers to compare
    let current = currentDate;

    // Safety break
    let limit = 0;
    while ((isBefore(current, end) || isSameDay(current, end)) && limit < 365) {
      dates.push(format(current, "yyyy-MM-dd"));
      current = addDays(current, 1);
      limit++;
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

      return generateDateRange(new Date());
    },
    [normalizeDate, generateDateRange, initialData],
  );

  const initializeDefaultDates = useCallback(() => {
    if (initialData?.assignedDate) {
      return generateDateRange(initialData.assignedDate);
    }

    return generateDateRange(new Date());
  }, [initialData, generateDateRange]);

  useEffect(() => {
    const initializeData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        let dates = [];
        let emps = [];

        if (
          initialData &&
          initialData.employee &&
          initialData.employee.length > 0
        ) {
          emps = [...initialData.employee];
          dates = extractDatesFromEmployees(emps);
        } else {
          dates = initializeDefaultDates();
        }

        setTableHeaderDates(dates);

        if (emps.length > 0) {
          emps = emps.map((emp) => ({
            ...emp,
            employeeErrors: Array.isArray(emp.employeeErrors)
              ? emp.employeeErrors
              : [],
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

  const removeEmployee = useCallback((index) => {
    setEmployees((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  }, []);

  const addNewDate = useCallback(() => {
    setTableHeaderDates((prev) => {
      if (prev.length === 0) {
        return [format(new Date(), "yyyy-MM-dd")];
      }

      const lastDate = prev[prev.length - 1];
      const nextDate = format(addDays(parseISO(lastDate), 1), "yyyy-MM-dd");
      const newDates = [...prev, nextDate];

      // Update employees with new date column
      setEmployees((prevEmployees) =>
        normalizeEmployeeData(prevEmployees, newDates),
      );

      return newDates;
    });
  }, [normalizeEmployeeData]);

  const removeDate = useCallback(() => {
    setTableHeaderDates((prev) => {
      if (prev.length === 0) return prev;

      setEmployees((prevEmployees) =>
        normalizeEmployeeData(prevEmployees, prev.slice(0, -1)),
      );

      return prev.slice(0, -1);
    });
  }, [normalizeEmployeeData]);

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

    const data = employees?.map((emp) => {
      const baseRow = [emp.errors || "", emp.initial];

      errorColumns.forEach((errorType) => {
        const hasError = emp.employeeErrors?.some(
          (err) => err?.errorTypeId === errorType,
        );
        baseRow.push(hasError ? errorType : "");
      });

      let empTotalHours = 0;
      // let empTotalQCHours = 0;

      tableHeaderDates?.forEach((date) => {
        const workLog = emp.workLogs.find((log) => log?.date === date) || {
          hours: 0,
          // qcHours: 0,
        };

        const hours = parseFloat(workLog.hours) || 0;
        // const qcHours = parseFloat(workLog.qcHours) || 0;

        empTotalHours += hours;
        // empTotalQCHours += qcHours;

        baseRow.push(hours);
        // baseRow.push(qcHours);
      });

      baseRow.push(empTotalHours);
      // baseRow.push(empTotalQCHours);

      return baseRow;
    });

    if (data.length > 0) {
      const totalsRow = ["", "TOTAL"];

      errorColumns.forEach(() => {
        totalsRow.push("");
      });

      let grandTotalHours = 0;
      // let grandTotalQCHours = 0;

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
          }
          // else {
          //   grandTotalQCHours += colTotal;
          // }
        }
      }

      data.push(totalsRow);
    }

    return data;
  }, [employees, tableHeaderDates, getAvailableErrorTypes, hideError]);

  const generateColumnHeaders = useCallback(() => {
    const errorColumns = hideError ? [] : getAvailableErrorTypes;
    const baseHeaders = ["", "Designer"];

    errorColumns.forEach((errorType) => {
      baseHeaders.push(errorType);
    });

    tableHeaderDates?.forEach((date) => {
      const formattedDate = format(parseISO(date), "MMM dd");
      baseHeaders.push(formattedDate);
      // baseHeaders.push("QC");
    });

    baseHeaders.push("Total");
    // baseHeaders.push("Total QC");

    return baseHeaders;
  }, [tableHeaderDates, getAvailableErrorTypes, hideError]);

  const generateColumnWidths = useCallback(() => {
    const errorColumns = hideError ? [] : getAvailableErrorTypes;
    const widths = [35, 100];

    errorColumns.forEach(() => {
      widths.push(50);
    });

    tableHeaderDates?.forEach(() => {
      widths.push(70);
      widths.push(70);
    });

    widths.push(80);
    widths.push(80);

    return widths;
  }, [tableHeaderDates, getAvailableErrorTypes, hideError]);

  const generateJSON = useCallback(() => {
    let totalHours = 0;
    const errorColumns = hideError ? [] : getAvailableErrorTypes;

    if (!hotRef.current) {
      console.log("Table reference not available");
      return;
    }

    try {
      hotRef.current.hotInstance.deselectCell();
      hotRef.current.hotInstance.render();

      const tableData = hotRef.current.hotInstance.getData();

      if (!Array.isArray(tableData) || tableData.length === 0) {
        console.log("No data available in the table");
        return;
      }

      const employeeData = tableData
        ?.slice(0, tableData.length - 1)
        .map((row, rowIndex) => {
          const [errors, initial, ...restData] = row;

          const dataStartIndex = hideError ? 0 : errorColumns.length;
          const hoursData = restData.slice(dataStartIndex);

          const originalEmployee = employees[rowIndex] || {};
          const employeeErrors = originalEmployee.employeeErrors || [];

          let workLog = [];

          tableHeaderDates.forEach((date, dateIndex) => {
            const hourIndex = dateIndex * 2;
            const hourValue = parseFloat(hoursData[hourIndex]) || 0;

            totalHours += hourValue;

            if (hourValue > 0) {
              // ✅ FIX: Convert to UTC date at midnight to match backend format
              const [y, m, d] = date.split('-').map(Number);
              const utcDate = new Date(Date.UTC(y, m - 1, d));

              workLog.push({
                date: utcDate.toISOString(), // Now properly aligned with backend
                hours: hourValue,
              });
            }
          });

          return {
            _id: originalEmployee._id || `emp_${rowIndex}`,
            initial: initial || originalEmployee.initial,
            color: originalEmployee.color || "#cccccc",
            firstName: originalEmployee.firstName || "Unknown",
            lastName: originalEmployee.lastName || "",
            employeeErrors: employeeErrors,
            workLogs: workLog,
          };
        });

      setTotalHours(totalHours);

      const finalJSON = {
        employee: employeeData,
        draftingHours: totalHours,
      };

      return finalJSON;
    } catch (error) {
      console.log("Error generating JSON:", error);
    }
  }, [employees, tableHeaderDates, getAvailableErrorTypes, hideError]);

  const handleTableChange = useCallback(
    (changes, source) => {
      if (source === "edit" && changes && changes.length > 0) {
        const errorColumns = hideError ? [] : getAvailableErrorTypes;
        const errorColumnsStartIndex = 2;
        const hoursDataStartIndex =
          errorColumnsStartIndex + errorColumns.length;

        setEmployees((prevEmployees) => {
          const updatedEmployees = [...prevEmployees];

          changes.forEach(([row, col, oldValue, newValue]) => {
            if (row >= updatedEmployees.length) return;

            if (col >= errorColumnsStartIndex && col < hoursDataStartIndex) {
              return;
            }

            if (col >= hoursDataStartIndex) {
              const employee = updatedEmployees[row];
              if (!employee) return;

              const adjustedCol = col - hoursDataStartIndex;
              const dateIndex = Math.floor(adjustedCol / 2);
              // const isQCHours = adjustedCol % 2 === 1;

              if (dateIndex < 0 || dateIndex >= tableHeaderDates.length) return;

              const date = tableHeaderDates[dateIndex];
              const hoursValue = parseFloat(newValue) || 0;

              const workLogIndex = employee.workLogs.findIndex(
                (log) => log.date === date,
              );

              if (workLogIndex >= 0) {
                // if (isQCHours) {
                //   employee.workLogs[workLogIndex].qcHours = hoursValue;
                // } else {
                employee.workLogs[workLogIndex].hours = hoursValue;
                // }
              } else {
                employee.workLogs.push({
                  date,
                  hours: isQCHours ? 0 : hoursValue,
                  // qcHours: isQCHours ? hoursValue : 0,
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

  const initialRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      Handsontable.renderers.TextRenderer(
        instance,
        td,
        row,
        col,
        prop,
        value,
        cellProperties,
      );

      if (row === instance.countRows() - 1) {
        td.style.backgroundColor = "#e6e6e6";
        td.style.fontWeight = "bold";
        return td;
      }

      const employee = employees[row];
      if (!employee) return td;

      td.style.backgroundColor = employee.color || "#cccccc";
      td.style.color = "#ffffff";
      td.style.fontWeight = "bold";
      td.style.textAlign = "center";

      return td;
    },
    [employees],
  );

  const removeIconRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      td.innerHTML = "";

      if (row === instance.countRows() - 1) {
        td.style.backgroundColor = "#e6e6e6";
        td.style.fontWeight = "bold";
        return td;
      }

      const container = document.createElement("div");
      container.style.display = "flex";
      container.style.alignItems = "center";
      container.style.justifyContent = "center";
      container.style.width = "100%";

      const errorText = document.createElement("span");
      errorText.textContent = value || "";
      errorText.style.flexGrow = "1";
      container.appendChild(errorText);

      const removeIcon = document.createElement("span");
      removeIcon.innerHTML = "❌";
      removeIcon.style.cursor = "pointer";

      removeIcon.title = "Remove employee";

      removeIcon.addEventListener("click", (e) => {
        e.stopPropagation();
        removeEmployee(row);
      });

      container.appendChild(removeIcon);
      td.appendChild(container);

      return td;
    },
    [removeEmployee],
  );

  const errorCodeRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      Handsontable.renderers.TextRenderer(
        instance,
        td,
        row,
        col,
        prop,
        value,
        cellProperties,
      );

      if (row === instance.countRows() - 1) {
        td.style.backgroundColor = "#e6e6e6";
        return td;
      }

      const employee = employees[row];
      if (employee && value) {
        const errorInfo = employee.employeeErrors?.find(
          (err) => err?.errorTypeId === value,
        );
        if (errorInfo) {
          td.style.backgroundColor = errorInfo.errorColor || "pink";
          td.style.color = "white";

          td.style.textAlign = "center";
        }
      } else {
        td.style.backgroundColor = "#f9f9f9";
      }

      return td;
    },
    [employees],
  );

  const hoursRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      Handsontable.renderers.TextRenderer(
        instance,
        td,
        row,
        col,
        prop,
        value,
        cellProperties,
      );

      if (row === instance.countRows() - 1) {
        td.style.backgroundColor = "#e6e6e6";
        td.style.fontWeight = "bold";
        return td;
      }

      return td;
    },
    [],
  );

  const totalColumnRenderer = useCallback(
    (instance, td, row, col, prop, value, cellProperties) => {
      Handsontable.renderers.TextRenderer(
        instance,
        td,
        row,
        col,
        prop,
        value,
        cellProperties,
      );

      td.style.backgroundColor = "#e6e6e6";
      td.style.fontWeight = "bold";

      if (row === instance.countRows() - 1) {
        td.style.backgroundColor = "#d3d3d3";
        td.style.fontWeight = "bold";
        td.style.border = "1px solid #999";
      }

      return td;
    },
    [],
  );

  useEffect(() => {
    if (hotRef.current && hotRef.current.hotInstance) {
      setTimeout(() => {
        hotRef.current.hotInstance.render();
      }, 0);
    }
  }, [hideError]);

  useEffect(() => {
    if (Handsontable && Handsontable.renderers) {
      Handsontable.renderers.registerRenderer(
        "initialRenderer",
        initialRenderer,
      );
      Handsontable.renderers.registerRenderer(
        "removeIconRenderer",
        removeIconRenderer,
      );
      Handsontable.renderers.registerRenderer(
        "errorCodeRenderer",
        errorCodeRenderer,
      );
      // Handsontable.renderers.registerRenderer(
      //   "qcHoursRenderer",
      //   qcHoursRenderer,
      // );
      Handsontable.renderers.registerRenderer("hoursRenderer", hoursRenderer);
      Handsontable.renderers.registerRenderer(
        "totalColumnRenderer",
        totalColumnRenderer,
      );
      // Handsontable.renderers.registerRenderer(
      //   "totalQCColumnRenderer",
      //   totalQCColumnRenderer,
      // );
    }

    return () => {
      if (Handsontable && Handsontable.renderers) {
      }
    };
  }, [
    initialRenderer,
    removeIconRenderer,
    errorCodeRenderer,
    // qcHoursRenderer,
    hoursRenderer,
    totalColumnRenderer,
    // totalQCColumnRenderer,
  ]);

  if (!isOpen) return null;

  const generateNestedHeaders = () => {
    const errorColumns = hideError ? [] : getAvailableErrorTypes;

    if (errorColumns.length === 0) {
      return [
        [
          { label: "", colspan: 2 },
          ...tableHeaderDates.map((date) => ({
            label: format(parseISO(date), "MMM dd"),
            colspan: 1,
          })),
          { label: "TOTAL", colspan: 1 },
        ],
        [
          "",
          "Designer",
          // ...tableHeaderDates.flatMap(() => ["Hours", "QC Hours"]),
          ...tableHeaderDates.flatMap(() => ["Hours"]),
          "Total",
          // "Total QC",
        ],
      ];
    } else {
      return [
        [
          { label: "", colspan: 2 },
          { label: "Error Codes", colspan: errorColumns.length },
          ...tableHeaderDates.map((date) => ({
            label: format(parseISO(date), "MMM dd"),
            colspan: 2,
          })),
          { label: "TOTAL", colspan: 2 },
        ],
        [
          "",
          "Designer",
          ...errorColumns,
          // ...tableHeaderDates.flatMap(() => ["Hours", "QC Hours"]),
          ...tableHeaderDates.flatMap(() => ["Hours"]),
          "Total",
          // "Total QC",
        ],
      ];
    }
  };

  return (
    <>
      <div className="flex mt-5 justify-between gap-2">
        <div className="flex gap-2">
          {user?.userRole === "Super" ||
            (user?.userRole === "Super Developer" && (
              <>
                <Button size="sm" onPress={removeDate} disabled={isLoading}>
                  Remove Date
                </Button>
                <Button
                  size="sm"
                  onPress={() => setEmpIsOpen(true)}
                  disabled={isLoading}
                >
                  Add Employee
                </Button>
              </>
            ))}
          {totalErrorCount > 0 && (
            <Button
              color={hideError ? "primary" : "danger"}
              size="sm"
              onPress={() => setHideError((prev) => !prev)}
            >
              {hideError ? "Show Errors" : "Hide Errors"}
            </Button>
          )}
        </div>
        {user?.userRole === "Super" ||
          (user?.userRole === "Super Developer" && (
            <div className="flex gap-2">
              <Button size="sm" onPress={addNewDate} disabled={isLoading}>
                Add Date
              </Button>
              {/* <Button color="primary" onPress={generateJSON}>
            Generate JSON
          </Button> */}

              <Button
                size="sm"
                color="primary"
                onPress={saveTask}
                isLoading={loading}
              >
                Save Task
              </Button>
            </div>
          ))}
      </div>
      <div className="grid">
        <h2 className="text-lg dark:text-gray-100 font-semibold mb-2">
          Employee Work Logs {totalHours > 0 && `(Total Hours: ${totalHours}`}
          {/* {(totalHours > 0 || totalQCHours > 0) &&
            `(Total Hours: ${totalHours}, Total QC Hours: ${totalQCHours})`} */}
        </h2>
        <div className="max-w-[100%] border overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center items-center h-64">
              Loading data...
            </div>
          ) : error ? (
            <div className="text-red-500 flex justify-center items-center h-64">
              {error}
            </div>
          ) : employees.length === 0 ? (
            <div className="flex justify-center items-center h-64">
              {` No employees available. Click "Add Employee" to get started.`}
            </div>
          ) : (
            <HotTableClass
              ref={hotRef}
              fixedColumnsStart={2}
              data={formattedData}
              colHeaders={generateColumnHeaders()}
              readOnly={
                !(
                  user?.userRole === "Super" ||
                  user?.userRole === "Super Developer"
                )
              }
              themeName={darkMode ? "ht-theme-main-dark-auto" : "ht-theme-main"}
              colWidths={generateColumnWidths()}
              rowHeaders={true}
              width="100%"
              height="auto"
              className="htCenter htMiddle"
              licenseKey="non-commercial-and-evaluation"
              afterChange={handleTableChange}
              cells={(row, col, prop) => {
                const cellProperties = {};
                const errorColumns = hideError ? [] : getAvailableErrorTypes;
                const errorColumnsStartIndex = 2;
                const hoursDataStartIndex =
                  errorColumnsStartIndex + errorColumns.length;
                const totalColumnsStart =
                  hoursDataStartIndex + tableHeaderDates.length * 2;

                if (col === 1) {
                  cellProperties.renderer = "initialRenderer";
                } else if (col === 0) {
                  cellProperties.readOnly = true;
                  if (
                    user?.userRole === "Super" ||
                    user?.userRole === "Super Developer"
                  ) {
                    cellProperties.renderer = "removeIconRenderer";
                  }
                } else if (
                  col >= errorColumnsStartIndex &&
                  col < hoursDataStartIndex &&
                  !hideError
                ) {
                  cellProperties.renderer = "errorCodeRenderer";
                  cellProperties.readOnly = true;
                } else if (col >= totalColumnsStart) {
                  if ((col - totalColumnsStart) % 2 === 0) {
                    cellProperties.renderer = "totalColumnRenderer";
                  }
                  //  else {
                  //   cellProperties.renderer = "totalQCColumnRenderer";
                  // }
                  cellProperties.readOnly = true;
                } else if (
                  col >= hoursDataStartIndex &&
                  col < totalColumnsStart
                ) {
                  const adjustedCol = col - hoursDataStartIndex;
                  // if (adjustedCol % 2 === 1) {
                  //   cellProperties.renderer = "qcHoursRenderer";
                  // } else {
                  cellProperties.renderer = "hoursRenderer";
                  // }
                }

                if (row === formattedData.length - 1) {
                  cellProperties.readOnly = true;
                }

                return cellProperties;
              }}
              nestedHeaders={generateNestedHeaders()}
              contextMenu={{
                items: {
                  remove_row: {
                    name: "Remove Employee",
                    callback: function (key, selection) {
                      const {
                        start: { row },
                      } = selection[0];

                      if (row === formattedData.length - 1) return;

                      removeEmployee(row);
                    },
                  },
                },
              }}
            />
          )}
        </div>
      </div>

      <AddEmpModel
        isOpen={empIsOpen}
        onClose={() => setEmpIsOpen(false)}
        from={"Edit"}
        addSelectedEmployee={employees}
        setAddSelectedEmployee={setEmployees}
        tableHeaderDates={tableHeaderDates}
      />
    </>
  );
};
