/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useSelector } from "react-redux";
import { format } from "date-fns";
import {
  Loader2,
  Plus,
  Trash2,
  Calendar as CalendarIcon,
  X,
  User,
  Activity,
  UserPlus
} from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import AddEmpModel from "./AddEmpModel";
import SelectProjectModal from "./SelectProjectModal";
import LiveEmpHours from "./LiveEmpHours";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";

// Shadcn UI Components
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const LEADING_BY = ["Designer"];
const TASK_STATUS = ["In Progress", "Completed", "On Hold"];

const AddTrainingTaskModel = ({
  isOpen,
  onClose,
  For,
  employee,
  setSelectedEmployee,
  reLoad,
  realTimeUserData,
  setRealTimeUserData,
  wsRef,
  connectToSocket
}) => {
  const user = useSelector((state) => state.user.user);

  // State management
  const [loading, setLoading] = useState(false);
  const [employeeList, setEmployeeList] = useState([]);
  const [selectProjectModal, setSelectProjectModal] = useState(false);
  const [realTimeUserDataModel, setRealTimeUserDataModel] = useState(false);
  const [empIsOpen, setEmpIsOpen] = useState(false);

  const [taskData, setTaskData] = useState({
    assignDate: new Date(),
    taskStatus: "In Progress",
    clientId: "",
    clientName: "",
    project: [], // This seems to be an object in usage, initialized as array? refactor to null or object
    recordOwnerId: "",
    recordOwnerName: "",
    employee: [],
    draftingHours: 0,
  });

  useEffect(() => {
    if (isOpen && For === "edit" && employee) {
      setupTaskForEditing(employee);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, For, employee]);

  const setupTaskForEditing = (taskFromApi) => {
    // Helper to safely parse dates
    const safeDate = (dateStr) => {
      if (!dateStr) return new Date();
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? new Date() : d;
    };

    const preparedEmployees = taskFromApi.employee.map((emp) => {
      // Original code tried to find full employee data but often failed if list wasn't loaded
      return {
        _id: emp._id,
        initials: emp.initial,
        color: emp.color,
        taskHours: emp.workLogs?.[0]?.hours || 0,
        workType: emp?.workType,
      };
    });

    setTaskData({
      id: taskFromApi._id,
      taskStatus: taskFromApi.taskStatus,
      assignDate: safeDate(taskFromApi.assignedDate),
      project: {
        clientId: taskFromApi?.clientId,
        clientName: taskFromApi?.clientName,
        projectName: taskFromApi?.projectName,
        _id: taskFromApi?.projectId
      },
      recordOwnerId: taskFromApi?.recordOwnerId,
      recordOwnerName: taskFromApi?.recordOwnerName,
      employee: preparedEmployees,
      draftingHours: taskFromApi.draftingHours,
      qcHours: taskFromApi.qcHours,
    });
  };

  const totalCount = useMemo(() => {
    let task = 0;
    taskData?.employee?.forEach((item) => {
      task += Number(item.taskHours) || 0;
    });
    return {
      taskHours: task,
    };
  }, [taskData.employee]);

  const getEmployee = useCallback(async () => {
    setLoading(true);
    try {
      const res = await GetCall("user/all/0", "", user.token);
      if (res.status === 200 || res.status === 304) {
        setEmployeeList(res?.data?.data?.users);
      }
    } catch (error) {
      console.log("Error fetching employees:", error);
      toast.error("Failed to fetch employees");
    } finally {
      setLoading(false);
    }
  }, [user.token]);

  // Load initial data
  useEffect(() => {
    if (isOpen) {
      getEmployee();
    }
  }, [isOpen, getEmployee]);

  const handleOnClose = () => {
    if (setSelectedEmployee) setSelectedEmployee(null);
    onClose();
  };

  // Action handlers
  const handleAddTask = async () => {
    try {
      setLoading(true);

      const payload = {
        assignedDate: format(taskData.assignDate, "yyyy-MM-dd"),
        taskStatus: taskData.taskStatus,
        clientId: taskData.project.clientId,
        clientName: taskData.project.clientName,
        projectId: taskData.project._id,
        projectName: taskData.project.projectName,
        recordOwnerId: taskData.recordOwnerId,
        recordOwnerName: taskData.recordOwnerName,
        employee: taskData.employee.map((data) => ({
          _id: data._id,
          initial: data.initials,
          color: data.color,
          hours: data.taskHours,
          workType: data.leadingBy ?? "Designer", // leadingBy seems to be used interchangeably with workType
          workLogs: [
            {
              date: format(taskData.assignDate, "yyyy-MM-dd"),
              hours: data.taskHours ?? 0,
            },
          ],
        })),
        draftingHours: totalCount.taskHours ?? 0,
      };

      const res = await PostCall("training-task", payload, user.token);
      if (res.status === 201) {
        toast.success(`Task Added Successfully: ${taskData.project.projectName}`);
        onClose();
        if (reLoad) reLoad();
      }
    } catch (error) {
      console.log("Error adding task:", error);
      toast.error("Failed to add task");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateEmployee = async () => {
    try {
      setLoading(true);
      const payload = {
        _id: taskData.id,
        taskStatus: taskData.taskStatus,
        assignedDate: format(taskData.assignDate, "yyyy-MM-dd"),
        clientId: taskData.project.clientId,
        clientName: taskData.project.clientName,
        projectId: taskData.project._id,
        projectName: taskData.project.projectName,
        recordOwnerId: taskData.recordOwnerId,
        recordOwnerName: taskData.recordOwnerName,
        employee: taskData.employee.map((data) => ({
          _id: data._id,
          initial: data.initials,
          color: data.color,
          hours: data.taskHours,
          workType: data.leadingBy || "Designer",
          workLogs: [
            {
              date: format(taskData.assignDate, "yyyy-MM-dd"),
              hours: data.taskHours,
            },
          ],
        })),
        draftingHours: totalCount.taskHours,
        modifiedBy: `${user?.firstName} ${user?.lastName}`
      };

      const res = await PutCall("training-task", payload, user.token);
      if (res.status === 200) {
        toast.success(`Task Updated Successfully: ${taskData.project.projectName}`);
        onClose();
        if (reLoad) reLoad();
      }
    } catch (error) {
      console.log("Error updating task:", error);
      toast.error("Failed to update task");
    } finally {
      setLoading(false);
    }
  };

  // Employee action handlers
  const handleRemoveEmployee = useCallback((index) => {
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees.splice(index, 1);
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleSelectChange = useCallback((value, index) => {
    setTaskData((prev) => {
      const newEmployees = [...prev.employee];
      newEmployees[index] = {
        ...newEmployees[index],
        leadingBy: value, // Storing in leadingBy as per original logic
        workType: value // Syncing for consistency
      };
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleHoursChange = useCallback((e, index) => {
    const val = e.target.value;
    if (val >= 0 && val <= 24) {
      setTaskData((prev) => {
        const newEmployees = [...prev.employee];
        newEmployees[index] = {
          ...newEmployees[index],
          taskHours: val,
        };
        return { ...prev, employee: newEmployees };
      });
    }
  }, []);

  const getShouldDisableStatus = () => {
    return (
      !taskData.project?.projectName ||
      !taskData.taskStatus ||
      (!taskData.recordOwnerName && !taskData.recordOwnerId)
    );
  };

  const formatDisplayDate = (date) => {
    return date ? format(new Date(date), "MMM dd, yyyy") : <span>Pick a date</span>;
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={handleOnClose}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 py-4 border-b">
            <DialogTitle>
              {For === "add" ? "Add Training Task" : "Edit Training Task"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-col gap-4">
              {/* Date Row */}
              <div className="flex flex-col gap-2">
                <Label>Assign Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={"outline"}
                      className={cn(
                        "w-[240px] justify-start text-left font-normal",
                        !taskData.assignDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formatDisplayDate(taskData.assignDate)}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={taskData.assignDate}
                      onSelect={(date) => setTaskData({ ...taskData, assignDate: date })}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {/* Project and Status Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex flex-col gap-2">
                  <Label>Select Project</Label>
                  <Input
                    value={taskData?.project?.projectName || ""}
                    placeholder="Click to select project"
                    readOnly
                    onClick={() => setSelectProjectModal(true)}
                    className="cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label>Task Status</Label>
                  <Select
                    value={taskData.taskStatus}
                    onValueChange={(val) =>
                      setTaskData((prev) => ({ ...prev, taskStatus: val }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Status" />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_STATUS.map((item) => (
                        <SelectItem key={item} value={item}>
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Hours and Record Owner Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex flex-col gap-2">
                  <Label>Drafting Hours (Total)</Label>
                  <Input
                    readOnly
                    value={totalCount.taskHours}
                    className="bg-muted"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label>Record Owner</Label>
                  <Select
                    value={taskData.recordOwnerId}
                    onValueChange={(val) => {
                      const emp = employeeList.find((e) => e._id === val);
                      setTaskData({
                        ...taskData,
                        recordOwnerName: `${emp?.firstName} ${emp?.lastName}`,
                        recordOwnerId: val,
                      });
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Record Owner" />
                    </SelectTrigger>
                    <SelectContent>
                      {employeeList.map((item) => (
                        <SelectItem key={item._id} value={item._id}>
                          {item.firstName} {item.lastName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Employee Table */}
            <div className="border rounded-md mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Task Hours</TableHead>
                    <TableHead>Emp Role</TableHead>
                    <TableHead className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-100"
                        onClick={() => setEmpIsOpen(true)}
                      >
                        <UserPlus className="h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-100"
                        onClick={() => setRealTimeUserDataModel(true)}
                      >
                        <Activity className="h-4 w-4" />
                      </Button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {taskData.employee.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Badge
                          style={{ backgroundColor: item.color }}
                          className="text-white hover:bg-opacity-90"
                        >
                          {item.initials}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={24}
                          value={item.taskHours}
                          onChange={(e) => handleHoursChange(e, index)}
                          className="w-24 h-8"
                        />
                      </TableCell>
                      <TableCell>
                        <Select
                          value={item.leadingBy || item.workType}
                          onValueChange={(val) => handleSelectChange(val, index)}
                        >
                          <SelectTrigger className="w-[180px] h-8">
                            <SelectValue placeholder="Select Role" />
                          </SelectTrigger>
                          <SelectContent>
                            {LEADING_BY.map((leadItem) => (
                              <SelectItem key={leadItem} value={leadItem}>
                                {leadItem}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleRemoveEmployee(index)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  ))}
                  {taskData.employee.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">
                        No employees added yet. Click the + icon to add.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t bg-muted/40">
            <Button variant="outline" onClick={handleOnClose}>
              Close
            </Button>
            {For === "add" && (
              <Button
                onClick={handleAddTask}
                disabled={loading || getShouldDisableStatus()}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add Task
              </Button>
            )}
            {For === "edit" && (
              <>
                <Button
                  variant="secondary"
                  onClick={handleAddTask} // Clone Logic
                  disabled={loading}
                >
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Clone
                </Button>
                <Button
                  onClick={handleUpdateEmployee}
                  disabled={loading || getShouldDisableStatus()}
                >
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Update Task
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddEmpModel
        isOpen={empIsOpen}
        onClose={() => setEmpIsOpen(false)}
        addSelectedEmployee={taskData?.employee}
        setAddSelectedEmployee={setTaskData}
        from={For === "edit" ? "Edit" : ""}
        selectedDate={taskData?.assignDate || taskData?.assignedDate}
      />
      <SelectProjectModal
        isOpen={selectProjectModal}
        onClose={() => setSelectProjectModal(false)}
        from="training"
        setSelectedProject={(data) => {
          setTaskData((prev) => ({ ...prev, project: data }));
        }}
      />
      {
        realTimeUserDataModel && (
          <LiveEmpHours wsRef={wsRef}
            connectToSocket={connectToSocket}
            setRealTimeUserData={setRealTimeUserData}
            realTimeUserData={realTimeUserData} isOpen={realTimeUserDataModel} onOpen={() => { }} onOpenChange={() => { setRealTimeUserDataModel(false) }} />

        )
      }
    </>
  );
};

export default AddTrainingTaskModel;
