"use client";

import { Tab, Tabs, Button } from "@heroui/react";
import React, { useState } from "react";
import HistoryPage from "./HistoryPage";
import PendingApproval from "./PendingApproval";
import CalendarPage from "./CalendarPage";
import BalanceManager from "./BalanceManager";
import SpecialHolidays from "./SpecialHolidays";
import AddLeaveModel from "../../../employee/manageLeave/components/AddLeaveModel";
import { useSelector } from "react-redux";
import { getPermissions } from "@/app/utilities/permissions";
import { addToast } from "@heroui/toast";

export default function Leave() {
  const user = useSelector((state) => state.user.user);
  const [isleaveModelOpen, setIsleaveModelOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Get permissions for current user
  const userPermissions = getPermissions(user?.userRole, 'leaves');

  // Check if user can view this component at all
  if (!userPermissions.canView) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-gray-500 dark:text-gray-400">
        <p className="text-lg font-medium">Access Denied</p>
        <p className="text-sm">You don't have permission to view this page</p>
      </div>
    );
  }

  // Function to refresh data in child components
  const handleDataRefresh = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  // Define which tabs are available based on role
  const availableTabs = [];

  // History tab - available to all users who can view leaves
  if (userPermissions.canView) {
    availableTabs.push({
      key: "history",
      title: "Leave History",
      component: <HistoryPage key={`history-${refreshTrigger}`} />
    });
  }

  // Pending Approval tab - only for users who can approve (Super and Admin)
  if (userPermissions.canEdit) {
    availableTabs.push({
      key: "pending",
      title: "Pending Approval",
      component: <PendingApproval key={`pending-${refreshTrigger}`} />
    });
  }

  // Calendar tab - Available to all users, but filtered inside the component
  if (userPermissions.canView) {
    availableTabs.push({
      key: "calendar",
      title: "Leave Calendar",
      component: <CalendarPage key={`calendar-${refreshTrigger}`} />
    });

    // Bulk Balance Manager - Restricted to Super Admin only
    if (user?.userRole === "Super" || user?.userRole === "Super Developer") {
      availableTabs.push({
        key: "balances",
        title: "Manage Balances",
        component: <BalanceManager key={`balances-${refreshTrigger}`} />
      });
    }

    // Special Holidays - organization-wide holidays
    availableTabs.push({
      key: "holidays",
      title: "Special Holidays",
      component: <SpecialHolidays key={`holidays-${refreshTrigger}`} />
    });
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

  const Btn = () => {
    return (
      <div className="flex w-full flex-col">
        <Tabs aria-label="Leave Management Options">
          {availableTabs.map((tab) => (
            <Tab key={tab.key} title={tab.title}>
              {tab.component}
            </Tab>
          ))}
        </Tabs>
      </div>
    );
  };

  return (
    <>
      <div className="flex flex-col p-2 gap-2 w-[100%]">
        <div className="flex flex-col gap-4">
          {/* Apply Leave Button - show if user can add leaves */}
          {userPermissions.canAdd && (
            <div className="flex justify-start">
              <Button
                onPress={handleApplyLeave}
                color="primary"
                size="md"
              >
                Apply for Leave
              </Button>
            </div>
          )}

          <Btn />
        </div>
      </div>

      {/* Modal with your preferred reLoad function */}
      {userPermissions.canAdd && (
        <AddLeaveModel
          isOpen={isleaveModelOpen}
          onClose={() => setIsleaveModelOpen(false)}
          reLoad={() => {
            handleDataRefresh();
          }}
        />
      )}
    </>
  );
}
