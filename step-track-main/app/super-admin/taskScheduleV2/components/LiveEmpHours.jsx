import React, { useEffect, useState } from "react";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  Button,
} from "@heroui/react";
import HotTable from "@handsontable/react";
import { useSelector } from "react-redux";
import { useWebSocket } from "@/app/WebSocketContext/WebSocketContext";

function LiveEmpHours({ isOpen, onOpen, onOpenChange, wsRef }) {
  const [realTimeUserData, setRealTimeUserData] = useState([]);
  const [loading, setLoading] = useState(false);
  const employeHours = useSelector((state) => state.user.employeHours);
  const ws = useWebSocket();

  // ✅ Refresh data when modal opens
  useEffect(() => {
    if (isOpen) {
      console.log("Modal opened - refreshing employee hours data");
      refreshEmployeeHoursData();
    }
  }, [isOpen]);

  useEffect(() => {
    setRealTimeUserData(employeHours);
  }, [employeHours]);

  // ✅ Function to refresh employee hours data
  const refreshEmployeeHoursData = async () => {
    try {
      setLoading(true);

      // Use your existing WebSocket connection
      if (ws && ws.readyState === WebSocket.OPEN) {
        console.log("Requesting fresh data via WebSocket");
        ws.send(
          JSON.stringify({
            action: "refresh_employee_hours",
            userId: "Super-Prosync",
            timestamp: Date.now(),
          }),
        );
      } else {
        console.log("WebSocket not available, making direct API call");
        // Fallback: Make direct API call
        const response = await fetch("/api/employee-hours", {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const freshData = await response.json();
          setRealTimeUserData(freshData);
        }
      }
    } catch (error) {
      console.log("Error refreshing employee hours:", error);
    } finally {
      setLoading(false);
    }
  };

  // ✅ FIXED: Convert UTC dates to local timezone
  const convertUTCToLocal = (utcDateString) => {
    try {
      const utcDate = new Date(utcDateString);

      if (isNaN(utcDate.getTime())) {
        console.warn("Invalid date:", utcDateString);
        return null;
      }

      // Convert UTC to local timezone and format as DD/MM/YYYY
      const localDate = new Date(utcDate.getTime());
      const day = String(localDate.getDate()).padStart(2, "0");
      const month = String(localDate.getMonth() + 1).padStart(2, "0");
      const year = localDate.getFullYear();

      return `${day}/${month}/${year}`;
    } catch (error) {
      console.log("Error converting date:", error);
      return null;
    }
  };

  // ✅ FIXED: Generate date headers with proper UTC to local conversion
  const generateDateHeaders = () => {
    const headers = ["Name"];
    const dateSet = new Set(); // Use Set to prevent duplicates

    realTimeUserData.forEach((data, index) => {
      // Handle both array and direct date formats
      const dateStr = Array.isArray(data.date) ? data.date[0] : data.date;

      if (!dateStr) {
        console.warn(`Missing date at index ${index}`);
        return;
      }

      const formattedDate = convertUTCToLocal(dateStr);
      if (formattedDate) {
        dateSet.add(formattedDate);
      }
    });

    // Sort dates chronologically
    const sortedDates = Array.from(dateSet).sort((a, b) => {
      const [dayA, monthA, yearA] = a.split("/").map(Number);
      const [dayB, monthB, yearB] = b.split("/").map(Number);
      const dateA = new Date(yearA, monthA - 1, dayA);
      const dateB = new Date(yearB, monthB - 1, dayB);
      return dateA - dateB;
    });

    headers.push(...sortedDates);
    return headers;
  };

  // ✅ FIXED: Prepare data with proper user grouping and hour mapping
  const prepareMergedData = () => {
    const userMap = new Map();
    const dateHeaders = generateDateHeaders().slice(1); // Remove "Name" header

    // Initialize all users with empty hours array
    realTimeUserData.forEach((data) => {
      if (data.users && Array.isArray(data.users)) {
        data.users.forEach((user) => {
          if (!userMap.has(user.userName)) {
            userMap.set(user.userName, new Array(dateHeaders.length).fill("0"));
          }
        });
      }
    });

    // Fill in the actual hours for each user by date
    realTimeUserData.forEach((data) => {
      const dateStr = Array.isArray(data.date) ? data.date[0] : data.date;
      const formattedDate = convertUTCToLocal(dateStr);

      if (!formattedDate) return;

      const dateIndex = dateHeaders.indexOf(formattedDate);

      if (dateIndex !== -1 && data.users && Array.isArray(data.users)) {
        data.users.forEach((user) => {
          if (userMap.has(user.userName)) {
            const hours = Array.isArray(user.totalHours)
              ? user.totalHours[0] !== undefined
                ? user.totalHours[0]
                : "9"
              : user.totalHours !== undefined
                ? user.totalHours
                : "9";

            userMap.get(user.userName)[dateIndex] = hours;
          }
        });
      }
    });

    // Convert map to array format for HotTable
    const mergedData = Array.from(userMap.entries()).map(
      ([userName, hours]) => [userName, ...hours],
    );

    return mergedData;
  };

  return (
    <div>
      <Drawer
        classNames={{
          wrapper: "z-[1000]",
          backdrop: "z-[1000]",
        }}
        scrollBehavior="inside"
        backdrop={"opaque"}
        size="xl"
        isOpen={isOpen}
        onOpenChange={onOpenChange}
      >
        <DrawerContent>
          <>
            <DrawerHeader className="flex flex-col gap-1">
              Employee Live Remaining Hours
            </DrawerHeader>
            <DrawerBody>
              <HotTable
                data={prepareMergedData()}
                rowHeaders={true}
                fixedColumnsStart={1}
                colHeaders={generateDateHeaders()}
                width="100%"
                height="100%"
                style={{ overflow: "scroll" }}
                licenseKey="non-commercial-and-evaluation"
                readOnly={true}
                className="custom-hottable"
              />
            </DrawerBody>
            <DrawerFooter>
              <Button color="danger" variant="light" onPress={onOpenChange}>
                Close
              </Button>
            </DrawerFooter>
          </>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

export default LiveEmpHours;
