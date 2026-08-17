"use client";
import { DeleteCall } from "@/app/assets/apicall";
import DeleteConfirm from "@/app/components/DeleteConfirm";
import { useWebSocket } from "@/app/WebSocketContext/WebSocketContext";
import { Input } from "@heroui/react";
import { addToast } from "@heroui/toast";
import {
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  Edit,
  Eye,
  X, // Add this for clearing sorts
} from "lucide-react";
import { format } from "date-fns";
import React, { useRef, useState } from "react";
import { MdDelete } from "react-icons/md";
import { useDispatch, useSelector } from "react-redux";
import AddTaskModal from "./AddTaskModal";
import "./table.css";
import WorkLogs from "./WorkLogs.jsx";
import { useLinkedProjects } from "@/app/hooks/useLinkedProjects";

const TaskDataTable = ({
  item,
  reLoad,
  realTimeUserData,
  setRealTimeUserData,
}) => {
  const ws = useWebSocket();
  const dispatch = useDispatch();
  const underEdit = useSelector((state) => state.user.underEditTask);
  const { getLinkedProjectNumbers } = useLinkedProjects();

  const formatDate = (dateString, formatStr = "yyyy-MM-dd") => {
    if (!dateString) return "N/A";
    try {
      // Adjust format string for date-fns (moment uses DD, date-fns uses dd)
      const adjustedFormat = formatStr.replace("DD", "dd");
      return format(new Date(dateString), adjustedFormat);
    } catch (e) {
      return "Invalid Date";
    }
  };

  const [expandedRows, setExpandedRows] = useState({});
  const [selectedTaskData, setSelectedTaskData] = useState(null);
  const [taskModal, setEditModal] = useState(false);

  // Updated state for multiple sorting
  const [sortConfig, setSortConfig] = useState([]);

  const [filters, setFilters] = useState({
    logSheet: null,
    query: null,
  });
  const user = useSelector((state) => state.user.user);

  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteTask, setDeleteTask] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const handleSearch = (e) => {
    setSearchTerm(e.target.value.toLowerCase());
  };

  const wsRef = useRef(null);


  // Updated handleSort function for multiple sorting
  const handleSort = (key, event) => {
    const isCtrlPressed = event?.ctrlKey || event?.metaKey; // Support both Ctrl and Cmd

    setSortConfig(prevConfig => {
      const existingIndex = prevConfig.findIndex(config => config.key === key);

      if (!isCtrlPressed) {
        // Single sort mode (without Ctrl)
        if (existingIndex !== -1) {
          const currentDirection = prevConfig[existingIndex].direction;
          if (currentDirection === "ascending") {
            return [{ key, direction: "descending" }];
          } else if (currentDirection === "descending") {
            return []; // Remove sort
          }
        }
        return [{ key, direction: "ascending" }];
      } else {
        // Multiple sort mode (with Ctrl)
        if (existingIndex !== -1) {
          const currentDirection = prevConfig[existingIndex].direction;
          const newConfig = [...prevConfig];

          if (currentDirection === "ascending") {
            newConfig[existingIndex] = { key, direction: "descending" };
          } else if (currentDirection === "descending") {
            newConfig.splice(existingIndex, 1); // Remove this sort
          }

          return newConfig;
        } else {
          // Add new sort
          return [...prevConfig, { key, direction: "ascending" }];
        }
      }
    });
  };

  // Function to clear all sorts
  const clearAllSorts = () => {
    setSortConfig([]);
  };

  // Updated getSortIcon function
  const getSortIcon = (columnName) => {
    const sortItem = sortConfig.find(config => config.key === columnName);

    if (!sortItem) {
      return <ChevronsUpDown size={14} />;
    }

    const sortIndex = sortConfig.findIndex(config => config.key === columnName);
    const sortNumber = sortIndex + 1;

    if (sortItem.direction === "ascending") {
      return (
        <div className="flex items-center">
          <ChevronUp size={14} />
          {sortConfig.length > 1 && (
            <span className="text-xs bg-blue-500 text-white rounded-full w-4 h-4 flex items-center justify-center ml-1">
              {sortNumber}
            </span>
          )}
        </div>
      );
    }

    if (sortItem.direction === "descending") {
      return (
        <div className="flex items-center">
          <ChevronDown size={14} />
          {sortConfig.length > 1 && (
            <span className="text-xs bg-blue-500 text-white rounded-full w-4 h-4 flex items-center justify-center ml-1">
              {sortNumber}
            </span>
          )}
        </div>
      );
    }

    return <ChevronsUpDown size={14} />;
  };

  // Updated sorting logic for multiple columns
  const sortedData = item.map((department) => {
    const sortedTasks = [...department.tasks];

    if (sortConfig.length > 0) {
      sortedTasks.sort((a, b) => {
        for (const { key, direction } of sortConfig) {
          let aValue, bValue;

          // Your existing switch statement for getting values
          switch (key) {
            case "date":
              aValue = new Date(a.createdAt).getTime();
              bValue = new Date(b.createdAt).getTime();
              break;
            case "projectNumber":
              aValue = a.project?.projectNumber || "";
              bValue = b.project?.projectNumber || "";
              break;
            case "projectName":
              aValue = a.project?.projectName || "";
              bValue = b.project?.projectName || "";
              break;
            case "taskType":
              aValue = a.taskType || "";
              bValue = b.taskType || "";
              break;
            case "priority":
              aValue = a.priority || "";
              bValue = b.priority || "";
              break;
            case "orderType":
              aValue = a.orderType?.join(", ") || "";
              bValue = b.orderType?.join(", ") || "";
              break;
            case "status":
              aValue = a.draftingStatus || "";
              bValue = b.draftingStatus || "";
              break;
            case "assignDate":
              aValue = new Date(a.assignedDate || 0).getTime();
              bValue = new Date(b.assignedDate || 0).getTime();
              break;
            case "dueDate":
              aValue = new Date(a.dueDateByClient || 0).getTime();
              bValue = new Date(b.dueDateByClient || 0).getTime();
              break;
            case "deliveryDate":
              aValue = new Date(a.taskDeliveryDate || 0).getTime();
              bValue = new Date(b.taskDeliveryDate || 0).getTime();
              break;
            case "logSheet":
              aValue = a.projectLogSheet ? 1 : 0;
              bValue = b.projectLogSheet ? 1 : 0;
              break;
            case "query":
              aValue = a.queryRfi ? 1 : 0;
              bValue = b.queryRfi ? 1 : 0;
              break;
            case "difficulty":
              aValue = a.difficultyLevel || "";
              bValue = b.difficultyLevel || "";
              break;
            case "draftingHrs":
              aValue = a.draftingHours || 0;
              bValue = b.draftingHours || 0;
              break;
            case "qcHrs":
              aValue = a.qcHours || 0;
              bValue = b.qcHours || 0;
              break;
            case "errorCount":
              aValue = a.totalErrorCount || 0;
              bValue = b.totalErrorCount || 0;
              break;
            case "team":
              aValue = a.employee?.length || 0;
              bValue = b.employee?.length || 0;
              break;
            default:
              aValue = a[key] || "";
              bValue = b[key] || "";
          }

          if (typeof aValue === "string") {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
          }

          let comparison = 0;
          if (aValue < bValue) {
            comparison = direction === "ascending" ? -1 : 1;
          } else if (aValue > bValue) {
            comparison = direction === "ascending" ? 1 : -1;
          }

          // If this sort produces a non-zero result, return it
          if (comparison !== 0) {
            return comparison;
          }
          // If equal, continue to next sort criteria
        }
        return 0; // All sort criteria resulted in equality
      });
    }

    // ... (keep existing filtering logic)
    const filteredTasks = sortedTasks.filter((task) => {
      let include = true;

      if (searchTerm) {
        const projectNumber = task.project?.projectNumber || "";
        const allLinkedNumbers = getLinkedProjectNumbers(projectNumber);
        
        // Combine explicitly linked project numbers into matches
        const matches = [
          ...allLinkedNumbers.map(n => n?.toLowerCase()),
          task.project?.projectName?.toLowerCase(),
          task.taskType?.toLowerCase(),
          task.priority?.toLowerCase(),
          task.orderType?.join(" ")?.toLowerCase(),
          task.draftingStatus?.toLowerCase(),
          task.difficultyLevel?.toLowerCase(),
          task.employee?.map((e) => e.name).join(" ")?.toLowerCase(),
          task.project?.clientName?.toLowerCase(),
          task.project?.clientDepartment?.toLowerCase(),
          task.project?.projectType?.toLowerCase(),
          task.project?.taskOwnerName?.toLowerCase(),
        ].some((field) => field?.includes(searchTerm));

        include = include && matches;
      }

      if (filters.logSheet !== null) {
        include = include && task.projectLogSheet === filters.logSheet;
      }

      if (filters.query !== null) {
        include = include && task.queryRfi === filters.query;
      }

      return include;
    });

    return {
      ...department,
      tasks: filteredTasks,
    };
  });


  return (
    <>
      <div className="flex flex-col gap-4 p-0 overflow-auto bg-white dark:bg-gray-800 dark:text-white">
        <div className="p-2 sticky top-0 z-20 bg-white dark:bg-gray-800">
          <div className="flex gap-2 items-center">
            <Input
              type="text"
              placeholder="Search tasks..."
              value={searchTerm}
              onChange={handleSearch}
              className="flex-1"
            />
            {sortConfig.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600 dark:text-gray-300">
                  Sorted by {sortConfig.length} column{sortConfig.length > 1 ? 's' : ''}
                </span>
                <button
                  onClick={clearAllSorts}
                  className="flex items-center gap-1 px-2 py-1 text-xs bg-gray-200 dark:bg-gray-600 rounded hover:bg-gray-300 dark:hover:bg-gray-500"
                >
                  <X size={12} />
                  Clear
                </button>
              </div>
            )}
          </div>
          {sortConfig.length > 0 && (
            <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Hold Ctrl/Cmd while clicking column headers to sort by multiple columns
            </div>
          )}
        </div>

        <table className="w-full border-collapse relative">
          <thead className="slate-color sticky top-0 z-10">
            <tr>
              {tableHeaders.map((header) => (
                <th
                  key={header.id}
                  style={{ width: header.width }}
                  className="p-2 bg-gray-100 border-b border-gray-200 text-sm text-gray-700 text-center"
                >
                  <div className="flex flex-col items-center">
                    <div className="flex items-center justify-center gap-1">
                      {header.label}
                      {header.sortable && (
                        <button
                          onClick={(event) => handleSort(header.id, event)}
                          className="ml-1 focus:outline-none"
                          title="Click to sort, Ctrl+Click for multiple sorts"
                        >
                          {getSortIcon(header.id)}
                        </button>
                      )}
                    </div>

                    {header.filter && header.type === "boolean" && (
                      <div className="mt-1 flex gap-1 text-[10px]">
                        <button
                          onClick={() => handleFilter(header.id, true)}
                          className={`px-1 rounded-sm ${filters[header.id] === true ? "bg-blue-200" : "bg-gray-200"}`}
                        >
                          Yes
                        </button>
                        <button
                          onClick={() => handleFilter(header.id, false)}
                          className={`px-1 rounded-sm ${filters[header.id] === false ? "bg-blue-200" : "bg-gray-200"}`}
                        >
                          No
                        </button>
                      </div>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="taskTable">
            {sortedData.map((data, index) => (
              <React.Fragment key={index}>
                {/* Department Header - Fixed implementation */}
                <tr>
                  <td
                    colSpan={tableHeaders.length}
                    className=" border-b border-gray-100 dark:border-gray-600 bg-blue-100  dark:bg-gray-800"
                  >
                    <h2
                      className={`text-sm font-semibold flex justify-center items-center ${data?.departmentName == "Completed Task" ? "dark:bg-green-500 bg-green-400 text-white p-1  " : "text-blue-800  dark:text-white dark:bg-gray-400"} `}
                    >
                      {data?.departmentName}
                    </h2>
                  </td>
                </tr>
                {/* Tasks List */}
                {data?.tasks?.map((task, i) => (
                  <React.Fragment key={i}>
                    <tr
                      className="hover:bg-blue-50 hover:dark:bg-gray-700 transition-colors cursor-pointer border-b dark:border-gray-600 border-gray-100 text-center"
                      onClick={() => toggleRowExpand(task?._id)}
                    >
                      <td className=" w-[100px]  p-1 text-sm text-center">
                        <div className="flex gap-1 justify-center items-center">
                          <div
                            className="flex items-center gap-2 justify-center"
                            onClick={(e) => {
                              if (user?.userRole === "Super") {
                                e.stopPropagation();
                                checkCanEdit(task);
                              }
                            }}
                          >
                            <div
                              className={`aspect-square w-3 h-3 ${task.employee.some(
                                (item) => item._id == user._id,
                              )
                                ? "bg-green-400"
                                : ""
                                } rounded-full`}
                            ></div>

                            <Edit style={{ height: "15px" }} />
                          </div>
                          <div
                            className="flex items-center gap-2 justify-center"
                            onClick={(e) => {
                              if (user?.userRole === "Super") {
                                e.stopPropagation();
                                setDeleteModal(true);
                                setDeleteTask(task);
                              }
                            }}
                          >
                            <MdDelete
                              style={{ height: "16px", fontSize: "18px" }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className=" w-[100px]  p-1 text-sm text-center">
                        <div className="flex justify-center">
                          <Eye
                            onClick={(e) => {
                              let link = task?.logSheetLink;
                              e.stopPropagation();
                              if (!link) {
                                addToast({
                                  title: "Invalid",
                                  description: "Log sheet Not Generated Yet",
                                  color: "secondary",
                                });
                              } else {
                                window.open(link);
                              }
                            }}
                            size={20}
                            className="cursor-pointer rounded-lg p-[1px]"
                          />
                        </div>
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {formatDate(task.createdAt, "MMM DD")}
                      </td>
                      <td
                        style={{ width: "150px", maxWidth: "150px" }}
                        className="p-1 text-sm truncate"
                      >
                        <div className="text-gray-500 truncate">
                          {task.project?.projectNumber}
                        </div>
                      </td>
                      <td
                        style={{ width: "150px", maxWidth: "150px" }}
                        className="p-1 text-sm truncate"
                      >
                        <div className="truncate">
                          {task.project?.projectName}
                        </div>
                      </td>
                      <td
                        style={{ width: "120px", maxWidth: "120px" }}
                        className="p-1 text-sm truncate"
                      >
                        {task?.taskType === "Revision" || task?.revisionNumber > 0 ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span
                              className="text-xs font-medium px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor:
                                  task?.revisionCategory === "RWK By Co." ? "rgba(239, 68, 68, 0.15)" :
                                    task?.revisionCategory === "RWK By Client" ? "rgba(245, 158, 11, 0.15)" :
                                      task?.revisionCategory === "RWK By Designer" ? "rgba(139, 92, 246, 0.15)" :
                                        "rgba(107, 114, 128, 0.15)",
                                color:
                                  task?.revisionCategory === "RWK By Co." ? "#EF4444" :
                                    task?.revisionCategory === "RWK By Client" ? "#F59E0B" :
                                      task?.revisionCategory === "RWK By Designer" ? "#8B5CF6" :
                                        "#6B7280"
                              }}
                            >
                              Rev{task?.revisionNumber || 1}
                            </span>
                            <span
                              className="text-[10px] truncate max-w-[100px]"
                              style={{
                                color:
                                  task?.revisionCategory === "RWK By Co." ? "#EF4444" :
                                    task?.revisionCategory === "RWK By Client" ? "#F59E0B" :
                                      task?.revisionCategory === "RWK By Designer" ? "#8B5CF6" :
                                        "#6B7280"
                              }}
                              title={task?.revisionCategory}
                            >
                              {task?.revisionCategory === "RWK By Co." ? "RWK by CO" :
                                task?.revisionCategory === "RWK By Client" ? "RWK by Client" :
                                  task?.revisionCategory === "RWK By Designer" ? "RWK by Designer" :
                                    task?.revisionCategory || ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm">{task?.taskType}</span>
                        )}
                      </td>
                      <td
                        style={{ width: "100px", maxWidth: "100px" }}
                        className="p-1 text-sm"
                      >
                        <StatusBadge status={task?.priority} />
                      </td>
                      <td
                        style={{ width: "100px", maxWidth: "100px" }}
                        className="truncate text-sm"
                      >
                        <div className="flex justify-center">
                          {task?.orderType?.map((e, i) =>
                            typeof e !== "object" ? (
                              <div key={i} className="truncate">
                                {e}
                              </div>
                            ) : (
                              ""
                            ),
                          )}
                        </div>
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        <StatusBadge status={task?.draftingStatus} />
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {formatDate(task.assignedDate)}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {formatDate(task?.dueDateByClient)}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {formatDate(task?.taskDeliveryDate)}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {StatusCheckBox(task?.projectLogSheet)}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {StatusCheckBox(task?.queryRfi)}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        <StatusBadge status={task?.difficultyLevel} />
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {task?.draftingHours}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm">
                        {task?.qcHours}
                      </td>
                      <td className=" w-[100px]  p-1 text-sm text-center">
                        <div
                          style={{
                            color: task.totalErrorCount > 0 ? "red" : "green",
                          }}
                        >
                          {task?.totalErrorCount || 0}
                        </div>
                      </td>
                      <td className=" w-[100px]  p-1 text-sm text-center">
                        <div
                          className={` flex items-center justify-center flex-col gap-[2px]`}
                        >
                          {task.employee?.map((emp, i) => {
                            if (emp?.workType === "Task Leader" || emp?.workType === "Task Leading") {
                              return (
                                <div key={i} className="truncate">
                                  {emp.name}
                                </div>
                              );
                            }
                          })}
                        </div>
                      </td>
                      <td className=" w-[100px]  p-1 text-sm text-center">
                        <div
                          className={` flex items-center justify-center flex-col gap-[2px]`}
                        >
                          {task?.project?.taskOwnerName}
                        </div>
                      </td>
                      <td
                        style={{ width: "150px" }}
                        className="p-1 text-sm align-middle"
                      >
                        <div className="flex justify-center min-w-[150px]">
                          <div className="flex max-w-[150px] gap-[1px] overflow-scroll scrollbar-hide">
                            {task?.employee?.map((emp, i) => (
                              <div
                                key={i}
                                className="min-w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px]  "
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
                          <div className="bg-blue-50 dark:bg-gray-900 p-4">
                            <div className="grid grid-cols-2 gap-3 mb-2">
                              <div className="p-2 col-span-2 flex gap-2 rounded-lg bg-white dark:bg-gray-700">
                                <h2>Order Type :</h2>
                                {task?.orderType?.map((e, i) =>
                                  typeof e !== "object" ? (
                                    <div key={i} className="truncate">
                                      {e}
                                    </div>
                                  ) : (
                                    ""
                                  ),
                                )}
                              </div>
                              <div className="bg-white dark:bg-gray-700 p-4 rounded-md shadow-sm">
                                <h3 className="text-sm font-semibold text-blue-800 dark:text-green-500 mb-3 border-b pb-2">
                                  Project Information
                                </h3>
                                <div className="grid grid-cols-2 gap-y-2 text-sm">
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Project Name:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.project.projectName}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Project Number:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.project.projectNumber}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Client:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.project.clientName}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Department:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.project.clientDepartment}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Project Type:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.project.projectType}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Task Owner:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.project.taskOwnerName}
                                  </div>
                                </div>
                              </div>
                              <div className="bg-white dark:bg-gray-700 p-4 rounded-md shadow-sm">
                                <h3 className="text-sm font-semibold text-blue-800 dark:text-green-500 mb-3 border-b pb-2">
                                  Task Information
                                </h3>
                                <div className="grid grid-cols-2 gap-y-2 text-sm">
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Assigned Date:
                                  </div>
                                  <div className="text-[12px]">
                                    {formatDate(task?.assignedDate)}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Schedule Type:
                                  </div>
                                  <div className="text-[12px]">
                                    {task?.scheduleType}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    QC Status:
                                  </div>
                                  <div className="text-[12px]">
                                    <StatusBadge status={task?.qCStatus} />
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Task Delivered:
                                  </div>
                                  <div className="text-[12px]">
                                    {StatusCheckBox(
                                      task?.isTaskDelivered,
                                      "start",
                                    )}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Query/RFI:
                                  </div>
                                  <div className="text-[12px]">
                                    {StatusCheckBox(task?.queryRfi, "start")}
                                  </div>
                                  <div className="text-[12px] text-gray-600 dark:text-gray-200">
                                    Project Log Sheet:
                                  </div>
                                  <div className="text-[12px]">
                                    {StatusCheckBox(
                                      task?.projectLogSheet,
                                      "start",
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                            <WorkLogs
                              reLoad={reLoad}
                              isOpen={expandedRows[task?._id]}
                              initialData={task}
                              totalErrorCount={task?.totalErrorCount}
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

        <AddTaskModal
          For={"edit"}
          employee={selectedTaskData}
          isOpen={taskModal}
          setSelectedEmployee={() => { }}
          onClose={() => {
            setEditModal(false);
            handleEditComplete(selectedTaskData);
          }}
          reLoad={() => {
            reLoad();
            handleEditComplete(selectedTaskData);
          }}
          setRealTimeUserData={setRealTimeUserData}
          realTimeUserData={realTimeUserData}
          wsRef={wsRef}
          connectToSocket={() => { }}
        />
        {/* </div> */}
        <DeleteConfirm
          isOpen={deleteModal}
          onClose={() => setDeleteModal(false)}
          handelDelete={() => handelDelete(deleteTask._id)}
          deleteLoading={deleteLoading}
        />

      </div>
    </>
  );
};

export default TaskDataTable;
