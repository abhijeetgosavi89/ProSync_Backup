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

const DRAFTING_STATUS = ["Not Started", "In Progress", "Completed", "On Hold"];
const LEADING_BY = [
  {
    key: "Designer",
  },
];

const AddDevelopmentTaskModal = ({
  isOpen,
  onClose,
  For,
  employee,
  setSelectedEmployee,
  reLoad,
  realTimeUserData,
}) => {
  const user = useSelector((state) => state.user.user);

  // State management
  const [clientListLoading, setClientListLoading] = useState(false);
  const [clientList, setClientList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [employeeList, setEmployeeList] = useState([]);
  const [realTimeUserDataModel, setRealTimeUserDataModel] = useState(false);
  const [empIsOpen, setEmpIsOpen] = useState(false);

  const [taskData, setTaskData] = useState({
    assignDate: new Date(),
    projectName: "",
    clientData: {
      clientName: "",
      clientId: "",
    },
    draftingStatus: "Not Started",
    taskDeliveryDate: new Date(),
    draftingHours: 0,
    employee: [],
    recordOwnerName: "",
    recordOwnerId: "",
  });

  useEffect(() => {
    if (isOpen && For === "edit" && employee) {
      setupTaskForEditing(employee);
    }
  }, [isOpen, For, employee]);

  const setupTaskForEditing = (taskFromApi) => {
    // Helper to safely parse dates
    const safeDate = (dateStr) => {
      if (!dateStr) return new Date();
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? new Date() : d;
    };

    const preparedEmployees = taskFromApi.employee.map((emp) => ({
      _id: emp._id,
      initials: emp.initial,
      color: emp.color,
      workLogs: [...emp.workLogs],
      workType: emp.workType,
      taskHours: emp.workLogs?.[0]?.hours || 0, // Extract initial hours for display if needed
    }));

    setTaskData({
      id: taskFromApi._id,
      assignDate: safeDate(taskFromApi.assignedDate),
      projectName: taskFromApi.projectName,
      clientData: {
        clientName: taskFromApi.clientName,
        clientId: taskFromApi.clientId,
      },
      draftingStatus: taskFromApi.draftingStatus,
      employee: preparedEmployees,
      draftingHours: taskFromApi.draftingHours,
      recordOwnerName: taskFromApi.recordOwnerName,
      recordOwnerId: taskFromApi.recordOwnerId,
      taskDeliveryDate: safeDate(taskFromApi.taskDeliveryDate),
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

  const getClientList = useCallback(async () => {
    setClientListLoading(true);
    try {
      const res = await GetCall("client/all", "", user.token);
      if (res.status === 200 || res.status === 304) {
        setClientList(res?.data?.data?.clients);
      }
    } catch (error) {
      console.log("Error fetching projects:", error);
      toast.error("Failed to fetch projects");
    } finally {
      setClientListLoading(false);
    }
  }, [user.token]);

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

  useEffect(() => {
    if (isOpen) {
      getClientList();
      getEmployee();
    }
  }, [isOpen, getClientList, getEmployee]);

  // Handle Close
  const handleOnClose = () => {
    if (setSelectedEmployee) setSelectedEmployee(null);
    onClose();
  };

  const handleAddTask = async () => {
    try {
      setLoading(true);

      const payload = {
        clientName: taskData.clientData.clientName,
        clientId: taskData.clientData.clientId,
        assignedDate: taskData.assignDate, // API expects Date object or ISO string? Original used custom formatter.
        // Assuming custom formatter is still needed if backend expects specific format, but date-fns format is standard.
        // Keeping logic close to original but using date object if possible, or formatting manually.
        // Original: heroUiDateFormatter(taskData.assignDate, "save") -> seems to output YYYY-MM-DD
        assignedDate: format(taskData.assignDate, "yyyy-MM-dd"),

        projectName: taskData.projectName,
        draftingStatus: taskData.draftingStatus,
        taskDeliveryDate: format(taskData.taskDeliveryDate, "yyyy-MM-dd"),
        employee: taskData.employee.map((data) => ({
          _id: data._id,
          initial: data.initials,
          color: data.color,
          workType: data.workType,
          workLogs: [
            {
              date: format(taskData.assignDate, "yyyy-MM-dd"),
              hours: data.taskHours ?? 0,
            },
          ],
        })),
        draftingHours: totalCount.taskHours ?? 0,
        recordOwnerName: taskData.recordOwnerName,
        recordOwnerId: taskData.recordOwnerId,
      };

      const res = await PostCall("development-task", payload, user.token);
      if (res.status === 201) {
        toast.success(`Task Added Successfully: ${payload.projectName}`);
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

  const handleUpdateTask = async () => {
    try {
      setLoading(true);

      const payload = {
        _id: taskData.id,
        clientName: taskData.clientData.clientName,
        clientId: taskData.clientData.clientId,
        assignedDate: format(taskData.assignDate, "yyyy-MM-dd"),
        projectName: taskData.projectName,
        priority: taskData.priority,
        draftingStatus: taskData.draftingStatus,
        taskDeliveryDate: format(taskData.taskDeliveryDate, "yyyy-MM-dd"),
        employee: taskData.employee.map((data) => ({
          _id: data._id,
          initial: data.initials,
          color: data.color,
          workType: data.workType,
          workLogs: [
            {
              date: format(taskData.assignDate, "yyyy-MM-dd"),
              hours: data.taskHours,
            },
          ],
        })),
        draftingHours: totalCount.taskHours,
        recordOwnerName: taskData.recordOwnerName,
        recordOwnerId: taskData.recordOwnerId,
      };

      const res = await PutCall("development-task", payload, user.token);
      if (res.status === 200) {
        toast.success(`Task Updated Successfully: ${taskData.projectName}`);
        onClose();
        if (reLoad) reLoad();
      }
    } catch (error) {
      console.log("Error Updating task:", error);
      toast.error("Failed to Update task");
    } finally {
      setLoading(false);
    }
  };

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
        workType: value,
      };
      return { ...prev, employee: newEmployees };
    });
  }, []);

  const handleHoursChange = useCallback((e, index) => {
    const val = e.target.value;
    if (val >= 0 && val <= 24) { // Reasonable max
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

  const handleProjectChange = (e) => {
    const value = e?.target?.value;
    setTaskData((prev) => ({
      ...prev,
      projectName: value,
    }));
  };

  const getShouldDisableStatus = () => {
    return (
      !taskData.projectName ||
      !taskData.draftingStatus ||
      (!taskData.clientData.clientId && !taskData.clientData.clientName) ||
      (!taskData.recordOwnerId && !taskData.recordOwnerName)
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
              {For === "add" ? "Add Development Task" : "Edit Development Task"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Project Information */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="flex flex-col gap-2">
                <Label>Assign Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={"outline"}
                      className={cn(
                        "w-full justify-start text-left font-normal",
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

              <div className="flex flex-col gap-2">
                <Label>Project Name</Label>
                <Input
                  value={taskData.projectName}
                  onChange={handleProjectChange}
                  placeholder="Enter Project Name"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label>Select Client</Label>
                <Select
                  value={taskData.clientData.clientId}
                  onValueChange={(val) => {
                    const client = clientList.find((c) => c._id === val);
                    setTaskData({
                      ...taskData,
                      clientData: {
                        clientName: client?.name,
                        clientId: val,
                      },
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Client" />
                  </SelectTrigger>
                  <SelectContent>
                    {clientList.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Status and Dates */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <Label>Drafting Status</Label>
                <Select
                  value={taskData.draftingStatus}
                  onValueChange={(val) =>
                    setTaskData((prev) => ({ ...prev, draftingStatus: val }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {DRAFTING_STATUS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label>Task Delivery Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={"outline"}
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !taskData.taskDeliveryDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formatDisplayDate(taskData.taskDeliveryDate)}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={taskData.taskDeliveryDate}
                      onSelect={(date) =>
                        setTaskData((prev) => ({ ...prev, taskDeliveryDate: date }))
                      }
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Hours and Record Owner */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <Label>Drafting Hours (Total)</Label>
                <Input
                  readOnly
                  value={
                    For === "edit"
                      ? taskData.draftingHours
                      : totalCount.taskHours
                  }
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

            {/* Employee Table */}
            <div className="border rounded-md">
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
                          disabled={For === "edit"} // Original was disabled on edit
                          value={item.taskHours}
                          onChange={(e) => handleHoursChange(e, index)}
                          className="w-24 h-8"
                        />
                      </TableCell>
                      <TableCell>
                        <Select
                          value={item.workType}
                          onValueChange={(val) => handleSelectChange(val, index)}
                        >
                          <SelectTrigger className="w-[180px] h-8">
                            <SelectValue placeholder="Select Role" />
                          </SelectTrigger>
                          <SelectContent>
                            {LEADING_BY.map((leadItem) => (
                              <SelectItem key={leadItem.key} value={leadItem.key}>
                                {leadItem.key}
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
                  onClick={handleAddTask} // Clone Logic uses AddTask
                  disabled={loading}
                >
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Clone
                </Button>
                <Button
                  onClick={handleUpdateTask}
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
        selectedDate={taskData?.assignDate || taskData?.assignedDate}
      />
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
};

export default AddDevelopmentTaskModal;
