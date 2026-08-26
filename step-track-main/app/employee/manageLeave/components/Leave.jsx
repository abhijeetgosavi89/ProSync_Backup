"use client";

import { Tab, Tabs, Button } from "@heroui/react";
import React, { useState } from "react";
import {
  Chip,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import { useSelector } from "react-redux";
import { tableCss } from "@/app/utilities/css";
import moment from "moment";
import { formatDateFull } from "@/app/utilities/dateUtils";
import { PostCall } from "@/app/assets/apicall";
import { getPermissions } from "@/app/utilities/permissions";
import { addToast } from "@heroui/toast";
import AddLeaveModel from "./AddLeaveModel";
// Use the same CalendarPage that works for admin
import CalendarPage from "@/app/super-admin/manageLeave/components/CalendarPage";

export default function Leave() {
  const [isleaveModelOpen, setIsleaveModelOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const user = useSelector((state) => state.user.user);

  // Get permissions for current user
  const userPermissions = getPermissions(user?.userRole, "leaves");

  // Check if user can view this component at all
  if (!userPermissions.canView) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
        <p className="text-lg font-medium">Access Denied</p>
        <p className="text-sm">You don't have permission to view this page</p>
      </div>
    );
  }

  const handleApplyLeave = () => {
    if (!userPermissions.canAdd) {
      addToast({
        title: "Access Denied",
        description: "You don't have permission to apply for leaves",
        color: "danger",
      });
      return;
    }
    setIsleaveModelOpen(true);
  };

  const handleDataRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  return (
    <>
      <div className="flex flex-col p-2 gap-2 w-[100%]">
        <div className="flex flex-col gap-4">
          {/* Apply Leave Button */}
          {userPermissions.canAdd && (
            <div className="flex justify-start">
              <Button onPress={handleApplyLeave} color="primary" size="md">
                Apply for Leave
              </Button>
            </div>
          )}

          {/* Tabs for My Leaves and Calendar */}
          <Tabs aria-label="Leave Management">
            <Tab key="myLeaves" title="My Leaves">
              <MyLeavesTable
                userId={user._id}
                token={user.token}
                refreshTrigger={refreshTrigger}
              />
            </Tab>
            <Tab key="calendar" title="Leave Calendar">
              <CalendarPage key={`calendar-${refreshTrigger}`} />
            </Tab>
          </Tabs>
        </div>
      </div>

      {/* Add Leave Modal */}
      {userPermissions.canAdd && (
        <AddLeaveModel
          isOpen={isleaveModelOpen}
          onClose={() => setIsleaveModelOpen(false)}
          reLoad={handleDataRefresh}
        />
      )}
    </>
  );
}

/**
 * MyLeavesTable - Shows only the current user's leaves
 */
function MyLeavesTable({ userId, token, refreshTrigger }) {
  const [leaveHistory, setLeaveHistory] = React.useState([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    getLeaveHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  const getLeaveHistory = async () => {
    setLoading(true);
    try {
      const res = await PostCall("leave-by-employee", { id: userId }, token);
      if (res.status === 200) {
        setLeaveHistory(res?.data?.leaves || []);
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col mt-4">
      <Table
        border={true}
        fullWidth={false}
        classNames={tableCss}
        removeWrapper
        isHeaderSticky
        aria-label="My leave history"
      >
        <TableHeader>
          <TableColumn>From</TableColumn>
          <TableColumn>To</TableColumn>
          <TableColumn>Type</TableColumn>
          <TableColumn>Description</TableColumn>
          <TableColumn>Status</TableColumn>
        </TableHeader>
        <TableBody isLoading={loading} loadingContent={<Spinner color="default" />}>
          {leaveHistory.map((item, index) => (
            <TableRow key={index}>
              <TableCell className="font-light">
                {formatDateFull(item.from)}
              </TableCell>
              <TableCell>{formatDateFull(item.to)}</TableCell>
              <TableCell>{item.type}</TableCell>
              <TableCell className="max-w-xs truncate">{item.description}</TableCell>
              <TableCell>
                {item?.status === "Pending" ? (
                  <Chip color="warning" variant="faded">
                    Pending
                  </Chip>
                ) : item?.status === "Rejected" ? (
                  <Chip color="danger" variant="faded">
                    Rejected
                  </Chip>
                ) : (
                  <Chip color="success" variant="faded">
                    Approved
                  </Chip>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
