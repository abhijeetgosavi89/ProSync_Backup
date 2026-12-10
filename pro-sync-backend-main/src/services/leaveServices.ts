import { sendPushToUsers, NotificationCategory } from "./pushService";
import Employee from "../models/employeeModel/employee.model";
import Leave from "../models/leaveModel/leaveModel";
import moment from "moment-timezone";
import { createSystemNotification } from "./notification.service";
import AttendanceRecord from "../models/attendanceModel/attendanceRecord.model";
import { recalculateAttendanceForDateRange } from "./attendanceService";

// ✅ Helper function to send push notifications for leave (using Web Push instead of Firebase)
const sendLeavePushNotification = async (
  employeeIds: string[],
  title: string,
  body: string,
  leaveId: string
) => {
  try {
    // Use Web Push service instead of Firebase FCM
    const result = await sendPushToUsers(
      employeeIds,
      {
        title,
        body,
        icon: '/icons/leave-icon.png',
        url: `/leaves/${leaveId}`,
        category: NotificationCategory.LEAVE,
        data: {
          type: "leave",
          leaveId: String(leaveId),
          timestamp: new Date().toISOString(),
        }
      },
      { respectQuietHours: true, trackDelivery: true }
    );

    console.log(`✅ Leave notifications sent via Web Push: ${result.totalSuccess}/${result.totalSent}`);

    return result;
  } catch (error) {
    console.error("❌ Error sending leave push notifications:", error);
  }
};

// ✅ Helper function to determine who should be notified based on role
const getNotificationRecipients = async (applicantId: string, applicantRole: string) => {
  try {
    let recipients: any[] = [];

    switch (applicantRole) {
      case "User":
        // Users send to Admins
        recipients = await Employee.find({
          userRole: "Admin",
          _id: { $ne: applicantId },
        }).select("_id firstName lastName pushTokenId");
        break;

      case "Admin":
        // Admins send to Super
        recipients = await Employee.find({
          userRole: "Super",
          _id: { $ne: applicantId },
        }).select("_id firstName lastName pushTokenId");
        break;

      case "Super":
        // Super sends to other Super users (not themselves)
        recipients = await Employee.find({
          userRole: "Super",
          _id: { $ne: applicantId },
        }).select("_id firstName lastName pushTokenId");
        break;

      case "Super Developer":
        // Super Developer sends to themselves (auto-approve)
        recipients = await Employee.find({
          userRole: "Super Developer",
          _id: applicantId,
        }).select("_id firstName lastName pushTokenId");
        break;

      default:
        // Fallback to Super users
        recipients = await Employee.find({
          userRole: "Super",
          _id: { $ne: applicantId },
        }).select("_id firstName lastName pushTokenId");
        break;
    }

    return recipients;
  } catch (error) {
    console.error("Error getting notification recipients:", error);
    return [];
  }
};

// ✅ ADD LEAVE with Enhanced Notifications
export const addLeave = async (body: any) => {
  try {
    const { employeeId, employeeName, type, from, to, description, durationType, hours } = body;

    if (!employeeId || !employeeName || !type || !from || !to || !description) {
      return { message: "Some fields are missing" };
    }

    if (employeeId.length !== 24) {
      return { message: "Id must be of 24 character" };
    }

    const isEmployee = await Employee.findById(employeeId);
    if (!isEmployee) {
      return { message: "Employee does not exist" };
    }

    // Duration validation based on leave type
    let duration = hours || 9;
    let isTimeBased = false;

    // Use passed durationType or fallback to checking 'type' string for backward compatibility
    let finalDurationType = durationType || "Full Day";

    if (finalDurationType === "Half Day" || type === "Half Day") {
      duration = 4.5;
      isTimeBased = true;
      finalDurationType = "Half Day";
    } else if (finalDurationType === "Short Leave" || type === "Short Leave") {
      // Use passed hours for Short Leave, default to 2 if missing
      duration = hours || 2;
      isTimeBased = true;
      finalDurationType = "Short Leave";
    }

    // Ensure dates are properly handled with timezone
    const fromDate = moment.tz(from, "Asia/Kolkata").startOf("day").toDate();
    const toDate = moment.tz(to, "Asia/Kolkata").startOf("day").toDate();

    const status = "Pending";
    const createdAt = new Date();
    const createdBy = employeeId;
    const modifiedAt = new Date();
    const modifiedBy = employeeId;
    const isDeleted = false;

    const saveLeave = new Leave({
      employeeId,
      employeeName,
      type,
      from: fromDate,
      to: isTimeBased ? fromDate : toDate,
      description,
      status,
      createdAt,
      createdBy,
      modifiedAt,
      modifiedBy,
      isDeleted,
      // ✅ Save Correct Duration Info
      durationType: finalDurationType,
      hours: duration,
      history: [{
        action: 'Applied',
        performedBy: employeeId,
        performedByName: employeeName,
        performedAt: createdAt,
        notes: 'Leave application submitted'
      }]
    });

    await saveLeave.save();

    if (!saveLeave) {
      return { message: "Error while creating leave" };
    }

    console.log("✅ Leave created successfully:", saveLeave._id);

    const leaveId = String(saveLeave._id);
    const leaveDetails = isTimeBased ? `${type} (${duration}h)` : type;
    const formattedDate = moment(fromDate).tz("Asia/Kolkata").format("MMM DD, YYYY");

    // ✅ Get notification recipients based on applicant's role
    const recipients = await getNotificationRecipients(employeeId, isEmployee.userRole);

    if (recipients.length > 0) {
      const recipientIds = recipients.map((r) => r._id);

      // Send system notifications (in-app)
      recipients.forEach((recipient) => {
        createSystemNotification({
          employeeId: recipient._id,
          title: "New Leave Application",
          description: `${isEmployee.firstName} ${isEmployee.lastName} applied for ${leaveDetails} on ${formattedDate}`,
          type: "leave",
          priority: "medium",
          actionUrl: `/leaves/${leaveId}`,
        });
      });

      // ✅ Send Firebase push notifications (non-blocking)
      sendLeavePushNotification(
        recipientIds,
        "New Leave Application! 📝",
        `${isEmployee.firstName} ${isEmployee.lastName} applied for ${leaveDetails} on ${formattedDate}`,
        leaveId
      ).catch((error) => {
        console.error("❌ Error sending leave push notifications:", error);
      });
    }

    // ✅ Send confirmation notification to applicant
    createSystemNotification({
      employeeId: employeeId,
      title: "Leave Application Submitted",
      description: `Your ${leaveDetails} application has been submitted successfully`,
      type: "leave",
      priority: "low",
      actionUrl: `/leaves/${leaveId}`,
    });

    if (isEmployee.pushTokenId) {
      sendLeavePushNotification(
        [employeeId],
        "Leave Application Submitted ✅",
        `Your ${leaveDetails} application has been submitted successfully`,
        leaveId
      ).catch((error) => {
        console.error("❌ Error sending confirmation notification:", error);
      });
    }

    return {
      message: "Leave saved successfully",
      id: saveLeave._id,
      leaveType: type,
      duration: isTimeBased ? duration : null,
      isTimeBased: isTimeBased,
    };
  } catch (error) {
    console.log("Error while applying for leave:", error);
    return { message: "Error while applying for leave" };
  }
};

// ✅ EDIT LEAVE with Enhanced Notifications
export const editLeave = async (body: any) => {
  try {
    const { id, status, modifiedBy } = body;

    if (!id) {
      return { message: "Leave id is missing" };
    }
    if (id.length !== 24) {
      return { message: "Id must be of 24 characters" };
    }
    if (!status) {
      return { message: "Please provide status" };
    }

    const isLeavePresent = await Leave.findById(id);
    if (!isLeavePresent) {
      return { message: "Leave does not exist" };
    }

    // ✅ Fetch modifier details for history
    const modifierId = modifiedBy || isLeavePresent.employeeId;
    const modifier = await Employee.findById(modifierId);
    const modifierName = modifier ? `${modifier.firstName} ${modifier.lastName}` : "Unknown";

    // Update leave status
    const updatedLeave = await Leave.findByIdAndUpdate(
      id,
      {
        status,
        modifiedAt: new Date(),
        modifiedBy: modifierId,
        $push: {
          history: {
            action: status,
            performedBy: modifierId,
            performedByName: modifierName,
            performedAt: new Date(),
            notes: `Leave ${status.toLowerCase()} by ${modifierName}`
          }
        }
      },
      { new: true }
    );

    if (!updatedLeave) {
      return { message: "Something went wrong" };
    }

    console.log(`✅ Leave ${status.toLowerCase()}:`, id);

    // ✅ Send notification to leave applicant
    const employee = await Employee.findById(updatedLeave.employeeId);

    if (employee) {
      const leaveDetails =
        updatedLeave.type === "Half Day" || updatedLeave.type === "Short Leave"
          ? `${updatedLeave.type}`
          : updatedLeave.type;

      const statusIcon =
        status === "Approved" ? "✅" : status === "Rejected" ? "❌" : "⏳";

      // Send system notification
      createSystemNotification({
        employeeId: employee._id,
        title: `Leave ${status} ${statusIcon}`,
        description: `Your ${leaveDetails} application has been ${status.toLowerCase()}`,
        type: "leave",
        priority: status === "Approved" ? "high" : "medium",
        actionUrl: `/leaves/${id}`,
      });

      // ✅ Send Firebase push notification
      if (employee.pushTokenId) {
        sendLeavePushNotification(
          [employee._id.toString()],
          `Leave ${status} ${statusIcon}`,
          `Your ${leaveDetails} application has been ${status.toLowerCase()}`,
          id
        ).catch((error) => {
          console.error("❌ Error sending status update notification:", error);
        });
      }
    }

    // ✅ If approved/rejected, notify the approver (optional)
    if (modifiedBy && modifiedBy !== updatedLeave.employeeId.toString()) {
      const approver = await Employee.findById(modifiedBy);
      if (approver) {
        createSystemNotification({
          employeeId: approver._id,
          title: "Leave Action Completed",
          description: `You ${status.toLowerCase()} ${employee?.firstName}'s leave application`,
          type: "leave",
          priority: "low",
          actionUrl: `/leaves/${id}`,
        });
      }
    }


    // 🔄 Automatically synchronize with Attendance
    if (updatedLeave.employeeId && updatedLeave.from && updatedLeave.to) {
      recalculateAttendanceForDateRange(
        updatedLeave.employeeId.toString(),
        updatedLeave.from,
        updatedLeave.to
      ).catch((recalcErr) => {
        console.error("❌ [LEAVE-ATTENDANCE SYNC] Error recalculating attendance after leave update:", recalcErr);
      });
    }

    return {
      message: "Leave updated successfully",
      id,
      status: updatedLeave.status,
      leaveType: updatedLeave.type,
    };
  } catch (error) {
    console.log("Error while editing leave:", error);
    return { message: "Error while editing leave" };
  }
};

export const deleteLeave = async (body: any) => {
  try {
    const { id } = body;

    if (!id) {
      return { message: 'Id is missing' };
    }
    if (id.length !== 24) {
      return { message: 'Id must be of 24 characters' };
    }

    const isLeave = await Leave.findById(id);
    if (!isLeave) {
      return { message: 'Leave does not exist' };
    }

    // ✅ ENHANCED: Soft delete with modification tracking
    const deletedLeave = await Leave.findByIdAndUpdate(
      id,
      {
        isDeleted: true,
        modifiedAt: new Date()
      },
      { new: true }
    );

    if (!deletedLeave) {
      return { message: 'Error while deleting leave' };
    }

    // 🔄 Automatically synchronize with Attendance on leave cancellation
    if (deletedLeave.employeeId && deletedLeave.from && deletedLeave.to) {
      recalculateAttendanceForDateRange(
        deletedLeave.employeeId.toString(),
        deletedLeave.from,
        deletedLeave.to
      ).catch((recalcErr) => {
        console.error("❌ [LEAVE-ATTENDANCE SYNC] Error recalculating attendance after leave deletion:", recalcErr);
      });
    }

    return {
      message: 'Leave deleted successfully',
      id: deletedLeave._id,
      leaveType: deletedLeave.type
    };

  } catch (error) {
    console.log('Error while deleting leave:', error);
    return { message: 'Error while deleting leave' };
  }
}

export const getAllLeave = async (id: any) => {
  try {
    let getLeave;

    // ✅ FIXED: Use timezone-aware date filtering for today's data
    const todayStart = moment.tz("Asia/Kolkata").startOf('day').toDate();
    const todayEnd = moment.tz("Asia/Kolkata").endOf('day').toDate();

    if (id === 0) {
      // ✅ ENHANCED: Better sorting and field selection with timezone-aware filtering
      getLeave = await Leave.aggregate([
        {
          $match: {
            isDeleted: false,
            // Include today's leaves by checking if leave dates overlap with today
            $or: [
              { from: { $lte: todayEnd }, to: { $gte: todayStart } },
              { from: { $lte: todayEnd } }
            ]
          }
        },
        { $sort: { createdAt: -1 } }
      ]);
    } else {
      getLeave = await Leave.find({}).sort({ createdAt: -1 });
    }

    if (getLeave.length === 0) {
      return { message: 'No leaves found' };
    }

    // ✅ NEW: Enhanced response with statistics
    const leaveStats = {
      total: getLeave.length,
      pending: getLeave.filter(leave => leave.status === 'Pending').length,
      approved: getLeave.filter(leave => leave.status === 'Approved').length,
      rejected: getLeave.filter(leave => leave.status === 'Rejected').length,
      timeBased: getLeave.filter(leave =>
        leave.type === 'Half Day' || leave.type === 'Short Leave'
      ).length
    };

    return {
      leaves: getLeave,
      noOfRecord: getLeave.length,
      statistics: leaveStats
    };

  } catch (error) {
    console.log('Error while fetching leaves:', error);
    return { message: 'Error while fetching leaves' };
  }
}

export const getLeaveById = async (id: any) => {
  try {
    if (!id) {
      return { message: 'Id is missing' };
    }
    if (id.length !== 24) {
      return { message: 'Id must be of 24 characters' };
    }

    const getLeave = await Leave.findById(id);

    if (!getLeave) {
      return { message: 'Leave not found' };
    }

    // ✅ NEW: Enhanced response with employee details
    const employee = await Employee.findById(getLeave.employeeId);

    return {
      leave: getLeave,
      // Include additional context for time-based leaves
      isTimeBased: getLeave.type === 'Half Day' || getLeave.type === 'Short Leave',
      employeeDetails: employee ? {
        firstName: employee.firstName,
        lastName: employee.lastName,
        department: employee.department
      } : null
    };

  } catch (error) {
    console.log('Error while fetching leave:', error);
    return { message: 'Error while fetching leave' };
  }
}

export const getLeavesByType = async (filter: string) => {
  try {
    let query = {};
    let getLeave: any;

    // ✅ FIXED: Add timezone-aware date filtering for current data
    const todayStart = moment.tz("Asia/Kolkata").startOf('day').toDate();
    const todayEnd = moment.tz("Asia/Kolkata").endOf('day').toDate();
    const currentWeekStart = moment.tz("Asia/Kolkata").startOf('week').toDate();

    switch (filter) {
      case "history":
        // show ALL leaves (Pending, Approved, Rejected) that are not deleted
        // using $ne: true to include documents where isDeleted is undefined/null
        query = { isDeleted: { $ne: true } };
        break;
      case "Pending":
        query = { status: "Pending", isDeleted: { $ne: true } };
        break;
      case "Approved":
        query = { status: "Approved", isDeleted: { $ne: true } };
        break;
      case "Rejected":
        query = { status: "Rejected", isDeleted: { $ne: true } };
        break;
      // ✅ NEW: Filter by time-based leaves
      case "timeBased":
        query = {
          type: { $in: ["Half Day", "Short Leave"] },
          isDeleted: false
        };
        break;
      case "fullDay":
        query = {
          type: { $nin: ["Half Day", "Short Leave"] },
          isDeleted: false
        };
        break;
      // ✅ NEW: Today's leaves with timezone awareness
      case "today":
        query = {
          isDeleted: false,
          $or: [
            { from: { $lte: todayEnd }, to: { $gte: todayStart } },
            { from: { $gte: todayStart, $lte: todayEnd } }
          ]
        };
        break;
      // ✅ NEW: This week's leaves
      case "thisWeek":
        query = {
          isDeleted: false,
          from: { $gte: currentWeekStart, $lte: todayEnd }
        };
        break;
      default:
        query = { isDeleted: false };
    }

    getLeave = await Leave.find(query).sort({ createdAt: -1 });

    if (getLeave.length === 0) {
      return { message: 'No leaves found' };
    }

    return {
      leaves: getLeave,
      noOfRecords: getLeave.length,
      filter: filter
    };

  } catch (error) {
    console.log('Error while fetching filtered leaves:', error);
    return { message: 'Error while fetching leaves' };
  }
};

export const getEmpAllLeaves = async (empId: any) => {
  try {
    if (!empId) {
      return { message: 'Employee Id is missing' };
    }
    if (empId.length !== 24) {
      return { message: 'Employee Id must be of 24 characters' };
    }

    const getLeave = await Leave.find({
      employeeId: empId,
      isDeleted: false
    }).sort({ createdAt: -1 });

    if (getLeave.length === 0) {
      return { message: 'No leaves found for this employee' };
    }

    // ✅ NEW: Calculate total leave hours for the employee
    const totalHours = getLeave.reduce((total, leave) => {
      if (leave.type === 'Half Day') return total + 4.5;
      if (leave.type === 'Short Leave') return total + 1; // or 2, based on your logic
      // For full day leaves, you could calculate based on from/to dates
      return total;
    }, 0);

    return {
      leaves: getLeave,
      noOfRecord: getLeave.length,
      employeeId: empId,
      // ✅ NEW: Include summary statistics
      totalTimeBasedHours: totalHours,
      leaveBreakdown: {
        halfDay: getLeave.filter(l => l.type === 'Half Day').length,
        shortLeave: getLeave.filter(l => l.type === 'Short Leave').length,
        fullDay: getLeave.filter(l => !['Half Day', 'Short Leave'].includes(l.type)).length
      }
    };

  } catch (error) {
    console.log('Error while fetching employee leaves:', error);
    return { message: 'Error while fetching employee leaves' };
  }
}


export const getCalData = async (body: any) => {
  try {
    // ✅ FIXED: Use aggregation with timezone-aware date handling
    const getLeave = await Leave.aggregate([
      {
        $match: {
          isDeleted: false,
          status: "Approved"
        }
      },
      {
        $addFields: {
          // ✅ Convert dates to Asia/Kolkata timezone for proper grouping
          fromLocal: {
            $dateToString: {
              date: "$from",
              format: "%Y-%m-%d",
              timezone: "Asia/Kolkata"
            }
          },
          toLocal: {
            $dateToString: {
              date: "$to",
              format: "%Y-%m-%d",
              timezone: "Asia/Kolkata"
            }
          }
        }
      },
      { $sort: { from: 1 } }
    ]);

    if (getLeave.length === 0) {
      return { message: "No data for calendar" };
    }

    // ✅ ENHANCED: Better calendar event formatting with time-based leave support
    const calendarData = getLeave.map((leave: any) => {
      const durationType =
        leave.durationType ||
        (/half day/i.test(leave.type || "")
          ? "Half Day"
          : /short leave/i.test(leave.type || "")
            ? "Short Leave"
            : "Full Day");
      const isTimeBased = durationType === "Half Day" || durationType === "Short Leave";
      const hours =
        Number(leave.hours) > 0
          ? Number(leave.hours)
          : durationType === "Half Day"
            ? 4.5
            : durationType === "Short Leave"
              ? 2
              : 9;

      let title = `${leave.employeeName} - ${leave.type}`;
      if (isTimeBased && !/\(\d/.test(title)) {
        title += ` (${hours}h)`;
      }

      const typeLower = String(leave.type || "").toLowerCase();
      const color =
        isTimeBased || typeLower.includes("short") || typeLower.includes("half")
          ? "#FEF9C3" // Short Leave — Soft Yellow
          : typeLower.includes("emergency") || typeLower.includes("sick")
            ? "#FFEDD5" // Emergency — Soft Orange
            : "#DCFCE7"; // Approved (pre-approved) — Soft Green

      return {
        id: String(leave._id),
        title,
        start: leave.from,
        end: leave.to,
        allDay: !isTimeBased,
        color,
        extendedProps: {
          employeeId: leave.employeeId ? String(leave.employeeId) : undefined,
          employeeName: leave.employeeName,
          leaveType: leave.type,
          durationType,
          hours,
          status: leave.status,
          description: leave.description,
          isTimeBased,
          // ✅ FIXED: Include timezone-aware local dates
          localFromDate: leave.fromLocal,
          localToDate: leave.toLocal,
        },
      };
    });

    return {
      message: "Calendar data retrieved successfully",
      calendarData,
      totalEvents: calendarData.length
    };

  } catch (error) {
    console.log('Error while fetching calendar data:', error);
    return { message: "Error while fetching calendar data" };
  }
}

// ✅ NEW: Add a specific function to get today's leaves with timezone awareness
export const getTodaysLeaves = async () => {
  try {
    const todayStart = moment.tz("Asia/Kolkata").startOf('day').toDate();
    const todayEnd = moment.tz("Asia/Kolkata").endOf('day').toDate();

    const todaysLeaves = await Leave.find({
      isDeleted: false,
      $or: [
        {
          from: { $gte: todayStart, $lte: todayEnd }
        },
        {
          from: { $lte: todayStart },
          to: { $gte: todayStart }
        }
      ]
    }).sort({ createdAt: -1 });

    return {
      message: "Today's leaves retrieved successfully",
      leaves: todaysLeaves,
      noOfRecords: todaysLeaves.length,
      date: moment.tz("Asia/Kolkata").format("YYYY-MM-DD")
    };

  } catch (error) {
    console.log('Error while fetching today\'s leaves:', error);
    return { message: 'Error while fetching today\'s leaves' };
  }
}





