"use client";
import { SelectorIcon } from "@/app/utilities/icons";
import { Button } from "@heroui/button";
import {
  DatePicker,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Chip,
} from "@heroui/react";
import { useState, useEffect } from "react";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import { formatDateFull, formatDateForCSV } from "@/app/utilities/dateUtils";
import { getPermissions } from "@/app/utilities/permissions";
import { addToast } from "@heroui/toast";
import moment from "moment";

const AddLeaveModel = ({ isOpen, onClose, employee, reLoad }) => {
  const [fromDate, setFromDate] = useState(null);
  const [toDate, setToDate] = useState(null);
  const [durationHours, setDurationHours] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [loading, setLoading] = useState(false);

  const user = useSelector((state) => state.user.user);

  // Get permissions for current user
  const userPermissions = getPermissions(user?.userRole, 'leaves');

  // Special holidays that block leave
  const [blockedHolidays, setBlockedHolidays] = useState([]);
  const [holidayWarning, setHolidayWarning] = useState(null);

  // Fetch holidays when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchHolidays();
    }
  }, [isOpen]);

  const fetchHolidays = async () => {
    try {
      const res = await GetCall("/special-holidays/v2/list", "", user.token);
      if (res.status === 200) {
        // Only get holidays that block leave
        const holidays = (res.data?.holidays || []).filter(h => h.blocksLeave !== false);
        setBlockedHolidays(holidays);
      }
    } catch (error) {
      console.log("Error fetching holidays:", error);
    }
  };

  // Check if selected date falls on a blocked holiday
  const checkForBlockedHoliday = (date) => {
    if (!date || !blockedHolidays.length) return null;

    const selectedDate = heroUiDateFormatter(date, "save");

    for (const holiday of blockedHolidays) {
      const holidayDate = formatDateForCSV(holiday.date);
      if (selectedDate === holidayDate) {
        return holiday;
      }
    }
    return null;
  };

  // Handle from date change with holiday check
  const handleFromDateChange = (date) => {
    setFromDate(date);
    const blockedHoliday = checkForBlockedHoliday(date);
    if (blockedHoliday && !userPermissions.canEdit) {
      // Employee trying to apply on blocked holiday
      setHolidayWarning({
        name: blockedHoliday.name,
        date: formatDateFull(blockedHoliday.date),
        message: "This date is a special holiday. Leave cannot be applied.",
      });
    } else if (blockedHoliday && userPermissions.canEdit) {
      // Admin can override but show warning
      setHolidayWarning({
        name: blockedHoliday.name,
        date: formatDateFull(blockedHoliday.date),
        message: "This is a special holiday. You can still apply as admin.",
        isAdminOverride: true,
      });
    } else {
      setHolidayWarning(null);
    }
  };

  // Check if leave is blocked (for employees only)
  const isLeaveBlocked = () => {
    if (!holidayWarning) return false;
    return !holidayWarning.isAdminOverride && !userPermissions.canEdit;
  };

  // Leave types
  const leaveTypes = [
    { label: "Sick leave", key: "Sick leave" },
    { label: "Personal", key: "Personal" },
    { label: "Paternity", key: "Paternity" },
    { label: "Maternity", key: "Maternity" },
    { label: "Emergency", key: "Emergency" },
    { label: "Casual", key: "Casual" },
    { label: "Short Leave (1h)", key: "Short Leave (1h)" },
    { label: "Short Leave (2h)", key: "Short Leave (2h)" },
    { label: "Half Day", key: "Half Day" },
  ];

  function capitalizeFirstLetter(val) {
    return String(val).charAt(0).toUpperCase() + String(val).slice(1);
  }

  // Duration Types
  const durationTypes = [
    { label: "Full Day (9h)", key: "Full Day" },
    { label: "Half Day (4.5h)", key: "Half Day" },
    { label: "Short Leave (1h)", key: "Short Leave (1h)" },
    { label: "Short Leave (2h)", key: "Short Leave (2h)" },
  ];

  const [userDetails, setUserDetails] = useState({
    type: "",
    durationType: "Full Day",
    from: "",
    to: "",
    description: "",
  });

  // Auto-set duration hours based on Duration Type
  useEffect(() => {
    if (userDetails.durationType === "Half Day") {
      setDurationHours(4);
      setDurationMinutes(30);
    } else if (userDetails.durationType === "Short Leave (2h)") {
      setDurationHours(2);
      setDurationMinutes(0);
    } else if (userDetails.durationType === "Short Leave (1h)") {
      setDurationHours(1);
      setDurationMinutes(0);
    } else {
      setDurationHours(0);
      setDurationMinutes(0);
    }
  }, [userDetails.durationType]);

  const isTimeBased = () => {
    return userDetails.durationType?.includes("Short Leave") || userDetails.durationType === "Half Day";
  };

  const [allEmployees, setAllEmployees] = useState([]);
  const [targetEmpId, setTargetEmpId] = useState(null);

  useEffect(() => {
    if (userPermissions.canEdit && isOpen) {
      const fetchEmployees = async () => {
        try {
          const res = await PostCall("/user/get-all-user-v2", { page: 1, limit: 1000, search: "" }, user.token);
          if (res?.data?.users) {
            setAllEmployees(res.data.users);
          }
        } catch (error) {
          console.error("Failed to fetch employees", error);
        }
      };
      fetchEmployees();
    }
  }, [userPermissions.canEdit, isOpen]);

  const handleApplyForLeave = async () => {
    if (!userPermissions.canAdd) {
      addToast({ title: "Access Denied", description: "Permission Denied", color: "danger" });
      return;
    }

    setLoading(true);
    try {
      let hours = 9;
      if (userDetails.durationType === "Half Day") hours = 4.5;
      if (userDetails.durationType === "Short Leave") hours = 2;

      // Determine Target Employee (Admin Override)
      let finalEmpId = user._id;
      let finalEmpName = `${capitalizeFirstLetter(user.firstName)} ${capitalizeFirstLetter(user.lastName)}`;

      if (userPermissions.canEdit && targetEmpId) {
        const target = allEmployees.find(e => e._id === targetEmpId);
        if (target) {
          finalEmpId = target._id;
          finalEmpName = `${capitalizeFirstLetter(target.firstName)} ${capitalizeFirstLetter(target.lastName)}`;
        }
      }

      let durationTypeToSend = userDetails.durationType;
      if (userDetails.durationType.includes("Short Leave")) {
        durationTypeToSend = "Short Leave";
        if (userDetails.durationType.includes("1h")) hours = 1;
        if (userDetails.durationType.includes("2h")) hours = 2;
      }

      let obj = {
        employeeId: finalEmpId,
        employeeName: finalEmpName,
        type: userDetails.type, // Reason
        durationType: durationTypeToSend, // Changed from raw value
        hours: hours, // 1 or 2 or 4.5 or 9
        from: heroUiDateFormatter(fromDate, "save"),
        to: isTimeBased() ? heroUiDateFormatter(fromDate, "save") : heroUiDateFormatter(toDate, "save"),
        description: userDetails.description,
      };

      const res = await PostCall("leave", obj, user.token);
      if (res.status == 201) {
        addToast({ title: "Success", description: "Leave request submitted", color: "success" });
        handelOnClose();
        reLoad();
      }
    } catch (e) {
      console.log(e);
      addToast({ title: "Error", description: "Failed to submit leave", color: "danger" });
    } finally {
      setLoading(false);
    }
  };

  const handelOnClose = () => {
    setDurationHours(0);
    setDurationMinutes(0);
    setUserDetails({
      type: "",
      durationType: "Full Day",
      from: "",
      to: "",
      description: "",
    });
    setTargetEmpId(null);
    setFromDate(null);
    setToDate(null);
    setHolidayWarning(null);
    onClose();
  };

  const checkButtonDisable = () => {
    const base = !(userDetails.type && fromDate && userDetails.description);
    // Block if on a holiday (for employees only)
    if (isLeaveBlocked()) return true;
    if (isTimeBased()) return base || loading;
    return base || !toDate || loading;
  };

  return (
    <Modal backdrop={"blur"} isOpen={isOpen} onClose={handelOnClose} size="sm">
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">Apply For Leave</ModalHeader>
            <ModalBody className="flex flex-col gap-3">
              <div className="flex gap-4 flex-col">
                {/* ✅ Admin: Select Employee (Apply on Behalf) */}
                {userPermissions.canEdit && (
                  <Select
                    label="Employee"
                    placeholder="Select Employee (Optional - Default: You)"
                    size="md"
                    nav
                    selectedKeys={targetEmpId ? [targetEmpId] : []}
                    onChange={(e) => setTargetEmpId(e.target.value)}
                  >
                    {allEmployees.map((emp) => (
                      <SelectItem key={emp._id} textValue={`${emp.firstName} ${emp.lastName}`}>
                        {emp.firstName} {emp.lastName} ({emp.email})
                      </SelectItem>
                    ))}
                  </Select>
                )}

                <div className="flex flex-col gap-3">
                  {/* Leave Reason */}
                  <Select
                    label="Leave Reason"
                    placeholder="Select Reason"
                    size="md"
                    defaultSelectedKeys={userDetails.type ? [userDetails.type] : []}
                    onChange={(e) => setUserDetails({ ...userDetails, type: e.target.value })}
                  >
                    {leaveTypes.map((item) => <SelectItem key={item.key}>{item.label}</SelectItem>)}
                  </Select>

                  {/* Duration Type */}
                  <Select
                    label="Duration"
                    placeholder="Select Duration"
                    size="md"
                    defaultSelectedKeys={[userDetails.durationType]}
                    onChange={(e) => setUserDetails({ ...userDetails, durationType: e.target.value })}
                  >
                    {durationTypes.map((item) => <SelectItem key={item.key}>{item.label}</SelectItem>)}
                  </Select>
                </div>

                <div>
                  <DatePicker
                    onChange={handleFromDateChange}
                    label={isTimeBased() ? "Date" : "From Date"}
                    size="md"
                    value={fromDate}
                    selectorIcon={<SelectorIcon />}
                  />
                </div>

                {/* Holiday Warning */}
                {holidayWarning && (
                  <div className={`p-3 rounded-lg border ${holidayWarning.isAdminOverride ? 'bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-700' : 'bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-700'}`}>
                    <p className={`text-sm font-medium ${holidayWarning.isAdminOverride ? 'text-amber-700 dark:text-amber-400' : 'text-red-700 dark:text-red-400'}`}>
                      🎉 {holidayWarning.name}
                    </p>
                    <p className={`text-xs mt-1 ${holidayWarning.isAdminOverride ? 'text-amber-600 dark:text-amber-500' : 'text-red-600 dark:text-red-500'}`}>
                      {holidayWarning.message}
                    </p>
                  </div>
                )}

                {!isTimeBased() && (
                  <div>
                    <DatePicker
                      onChange={setToDate}
                      label={"To Date"}
                      size="md"
                      value={toDate}
                      selectorIcon={<SelectorIcon />}
                    />
                  </div>
                )}

                <div>
                  <Input
                    onChange={(e) => setUserDetails({ ...userDetails, description: e.target.value })}
                    size="md"
                    placeholder="Leave Description"
                    type="text"
                    value={userDetails.description}
                  />
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button color="danger" variant="light" onPress={handelOnClose} disabled={loading}>Close</Button>
              <Button isDisabled={checkButtonDisable()} color="success" onPress={handleApplyForLeave} isLoading={loading}>Apply Now</Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default AddLeaveModel;
