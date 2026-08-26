"use client";
import { PostCall, PutCall } from "@/app/assets/apicall";
import { Button, Chip, Spinner } from "@heroui/react";
import moment from "moment";
import { formatDateFull } from "@/app/utilities/dateUtils";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import CustomTable from "@/app/components/CustomTable";
import { getPermissions } from "@/app/utilities/permissions";
import { addToast } from "@heroui/toast";

export default function PendingApproval() {
  const user = useSelector((state) => state.user.user);
  const [pendingHistory, setPendingHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState({});
  const [sortDescriptor, setSortDescriptor] = useState({
    column: "From",
    direction: "ascending",
  });
  const [theme, setTheme] = useState("light");

  // Get permissions for current user
  const userPermissions = getPermissions(user?.userRole, 'leaves');

  // Check if user can view this component at all
  if (!userPermissions.canEdit) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
        <p className="text-lg font-medium">Access Denied</p>
        <p className="text-sm">You don't have permission to approve leaves</p>
      </div>
    );
  }

  useEffect(() => {
    getPendingHistory();
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme) {
      setTheme(savedTheme);
    }
  }, []);

  const getPendingHistory = async () => {
    setLoading(true);
    try {
      const res = await PostCall(
        "leaves-by-type",
        { filter: "Pending" },
        user.token,
      );
      if (res.status == 200) {
        setPendingHistory(res?.data?.leaves || []);
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to fetch pending leaves",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  // Function to check if current user can approve a specific leave
  const canApproveLeave = (leaveItem) => {
    const currentUserRole = user?.userRole;
    const currentUserId = user?._id;
    const leaveApplicantRole = leaveItem.applicantRole || leaveItem.employeeRole || 'employee'; // Default to employee if undefined
    const leaveApplicantId = leaveItem.employeeId || leaveItem.userId; // Check both possible field names

    // ❌ RULE 1: Users cannot approve their own leave requests
    if (currentUserId === leaveApplicantId) {
      return false;
    }

    // ✅ RULE 2: Super and Super Developer can approve ALL leave requests (except their own)
    if (currentUserRole === "Super" || currentUserRole === "Super Developer") {
      return true;
    }

    // ✅ RULE 3: Admin can approve employee/manager/user leaves (default: approve if role is employee-like or undefined)
    if (currentUserRole === "admin" || currentUserRole === "Admin") {
      const blockedRoles = ["Super", "Super Developer", "Admin", "admin"]; // Admin cannot approve these
      return !blockedRoles.includes(leaveApplicantRole);
    }

    return false;
  };

  // Function to get the reason why a user cannot approve a leave
  const getApprovalBlockReason = (leaveItem) => {
    const currentUserId = user?._id;
    const leaveApplicantId = leaveItem.employeeId || leaveItem.userId;
    const currentUserRole = user?.userRole;
    const leaveApplicantRole = leaveItem.applicantRole || leaveItem.employeeRole || 'employee';

    // Check if it's their own leave
    if (currentUserId === leaveApplicantId) {
      return "Own Request";
    }

    // Check role permissions for Admin
    if (currentUserRole === "Admin" || currentUserRole === "admin") {
      const blockedRoles = ["Super", "Super Developer", "Admin", "admin"];
      if (blockedRoles.includes(leaveApplicantRole)) {
        return "Higher Role";
      }
    }

    // If canApproveLeave returns true, this shouldn't be called
    // But as fallback return null (no block reason)
    return null;
  };

  const handleApproveOrReject = async (id, status, leaveItem) => {
    // Check if user can approve this specific leave
    if (!canApproveLeave(leaveItem)) {
      const reason = getApprovalBlockReason(leaveItem);
      let message = "You don't have permission to approve this leave request";

      if (reason === "Own Request") {
        message = "You cannot approve your own leave request";
      } else if (reason === "Higher Role") {
        message = "You cannot approve leaves for users with equal or higher roles";
      }

      addToast({
        title: "Access Denied",
        description: message,
        color: "danger",
      });
      return;
    }

    setActionLoading(prev => ({ ...prev, [id]: true }));

    try {
      if (!id) return;
      const res = await PutCall("leave", { id, status, modifiedBy: user._id }, user.token);
      if (res.status == 200) {
        addToast({
          title: "Success",
          description: `Leave ${status.toLowerCase()} successfully`,
          color: "success",
        });
        getPendingHistory();
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: `Failed to ${status.toLowerCase()} leave`,
        color: "danger",
      });
    } finally {
      setActionLoading(prev => ({ ...prev, [id]: false }));
    }
  };

  // Table columns
  const columns = [
    { name: "Employee Name", key: "employeeName", isBold: true },
    { name: "From", key: "from", align: "center" },
    { name: "To", key: "to", align: "center" },
    { name: "Type", key: "type" },
    { name: "Description", key: "description" },
    { name: "Status", key: "status", align: "center" },
    { name: "Actions", key: "actions", align: "center" },
  ];

  // Format data for table and sort alphabetically
  const formattedData = [...pendingHistory].sort((a, b) => {
    const nameA = (a.employeeName || "").toLowerCase();
    const nameB = (b.employeeName || "").toLowerCase();
    return nameA.localeCompare(nameB);
  }).map((item) => ({
    id: item._id,
    employeeName: item?.employeeName || "N/A",
    from: formatDateFull(item.from),
    to: formatDateFull(item.to),
    type: item.type,
    description: item.description,
    status: item.status,
    originalData: item,
  }));

  // Custom row rendering
  const renderPendingRow = (item, index, styles) => {
    const canApprove = canApproveLeave(item.originalData);
    const isLoading = actionLoading[item.id];
    const blockReason = !canApprove ? getApprovalBlockReason(item.originalData) : null;

    // Determine chip color and text based on reason
    const getReasonChip = () => {
      switch (blockReason) {
        case "Own Request":
          return (
            <Chip size="sm" color="warning" variant="flat">
              Own Request
            </Chip>
          );
        case "Higher Role":
          return (
            <Chip size="sm" color="danger" variant="flat">
              Higher Role
            </Chip>
          );
        default:
          return (
            <Chip size="sm" color="default" variant="flat">
              No Permission
            </Chip>
          );
      }
    };

    return (
      <tr key={index} className={styles.tr}>
        <td className={styles.tdBold}>{item.employeeName}</td>
        <td className={`${styles.td} text-center`}>{item.from}</td>
        <td className={`${styles.td} text-center`}>{item.to}</td>
        <td className={styles.td}>{item.type}</td>
        <td className={styles.td}>{item.description}</td>
        <td className={`${styles.td} text-center`}>
          <Chip size="sm" color="warning" variant="faded">
            Pending
          </Chip>
        </td>
        <td className={`${styles.td} text-center`}>
          {canApprove ? (
            <div className="flex gap-2 justify-center">
              <Button
                size="sm"
                color="success"
                variant="solid"
                onPress={() => handleApproveOrReject(item.id, "Approved", item.originalData)}
                isLoading={isLoading}
                disabled={isLoading}
              >
                Approve
              </Button>
              <Button
                size="sm"
                color="danger"
                variant="solid"
                onPress={() => handleApproveOrReject(item.id, "Rejected", item.originalData)}
                isLoading={isLoading}
                disabled={isLoading}
              >
                Reject
              </Button>
            </div>
          ) : (
            getReasonChip()
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="flex flex-col p-4 gap-2 w-[100%] rounded-lg bg-white dark:bg-gray-800">
      <CustomTable
        columns={columns}
        data={formattedData}
        loading={loading}
        renderRow={renderPendingRow}
        sortDescriptor={sortDescriptor}
        onSortChange={setSortDescriptor}
        theme={theme}
      />

      {/* No Data State */}
      {!loading && pendingHistory.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
          <p className="text-lg font-medium">No pending leave requests</p>
          <p className="text-sm">All leave requests have been processed</p>
        </div>
      )}

      {/* Info Message about Own Requests */}
      {!loading && pendingHistory.some(item =>
        (item.employeeId || item.userId) === user?._id
      ) && (
          <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
            <p className="text-sm text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              Note: You cannot approve your own leave requests. Another administrator must approve them.
            </p>
          </div>
        )}
    </div>
  );
}
