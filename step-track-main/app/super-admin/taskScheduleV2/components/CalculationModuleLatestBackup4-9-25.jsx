/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useEffect, useMemo, useState } from "react";
import { Spinner, Button } from "@heroui/react";
import { useSelector } from "react-redux";
import { PostCall } from "@/app/assets/apicall";
import moment from "moment";
import { HotTable } from "@handsontable/react";
import "handsontable/dist/handsontable.full.css";
import { ExcelLoading } from "@/app/assets/SkletonLoaders";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

function CalculationModule() {
  const user = useSelector((state) => state.user.user);

  // Date Range State
  const [startDate, setStartDate] = useState(
    moment().startOf('month').toDate()
  );
  const [endDate, setEndDate] = useState(new Date());

  // Live Tasks (In Progress)
  const [liveInProgressData, setLiveInProgressData] = useState([]);
  const [liveInProgressTotalData, setLiveInProgressTotalData] = useState([]);

  // Live Tasks (Completed)
  const [liveCompletedData, setLiveCompletedData] = useState([]);
  const [liveCompletedTotalData, setLiveCompletedTotalData] = useState([]);

  // Development and Training (keep existing)
  const [devdata, setDevData] = useState([]);
  const [devTotalCalculationData, setDevTotalCalculationData] = useState([]);
  const [trainData, setTrainData] = useState([]);
  const [trainTotalCalculationData, setTrainTotalCalculationData] = useState([]);

  // LEAVES STATES
  const [leavesData, setLeavesData] = useState([]);
  const [totalLeavesData, setTotalLeavesData] = useState([]);

  const [loading, setLoading] = useState(false);
  const darkMode = useSelector((state) => state.user.darkMode);

  // Month ranges for all categories
  const [liveInProgressMonths, setLiveInProgressMonths] = useState({
    startingMonth: null,
    endingMonth: null,
  });

  const [liveCompletedMonths, setLiveCompletedMonths] = useState({
    startingMonth: null,
    endingMonth: null,
  });

  const [devMonths, setDevMonths] = useState({
    startingMonth: null,
    endingMonth: null,
  });

  const [trainMonths, setTrainMonths] = useState({
    startingMonth: null,
    endingMonth: null,
  });

  // Load data on component mount and when date range changes
  useEffect(() => {
    fetchAllData();
  }, [startDate, endDate]);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        getLiveInProgressCalculationData(),
        getLiveCompletedCalculationData(),
        getDevlopementCalculationData(),
        getTrainingCalculationData(),
        getLeavesCalculationData(),
      ]);
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  // Format date for API call
  const formatDateForAPI = (date) => {
    return moment(date).format('YYYY-MM-DD');
  };

  const getLeavesCalculationData = async () => {
    try {
      const requestBody = {
        startDate: formatDateForAPI(startDate),
        endDate: formatDateForAPI(endDate)
      };
      
      const res = await PostCall("leaves-data", requestBody, user.token);
      if (res.status === 200 && res?.data?.data) {
        setLeavesData(res?.data?.data?.departmentLeaves || []);
        setTotalLeavesData(res?.data?.data?.totalLeavesByDate || []);
      }
    } catch (error) {
      console.log("Leaves API Error:", error);
    }
  };

  const getLiveInProgressCalculationData = async () => {
    try {
      const requestBody = {
        startDate: formatDateForAPI(startDate),
        endDate: formatDateForAPI(endDate)
      };

      const res = await PostCall(
        "live-in-progress-total-working-hours",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.report?.length > 0) {
        let data = res?.data?.report[0];
        setLiveInProgressData(data);
        setLiveInProgressTotalData(data?.totalHoursByDate || []);
        const result = getOverallStartEndMonth(data.totalHoursByDate || []);
        setLiveInProgressMonths(result);
      }
    } catch (error) {
      console.log("Live In Progress API Error:", error);
    }
  };

  const getLiveCompletedCalculationData = async () => {
    try {
      const requestBody = {
        startDate: formatDateForAPI(startDate),
        endDate: formatDateForAPI(endDate)
      };

      const res = await PostCall(
        "live-completed-total-working-hours",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.report?.length > 0) {
        let data = res?.data?.report[0];
        setLiveCompletedData(data);
        setLiveCompletedTotalData(data?.totalHoursByDate || []);
        const result = getOverallStartEndMonth(data.totalHoursByDate || []);
        setLiveCompletedMonths(result);
      }
    } catch (error) {
      console.log("Live Completed API Error:", error);
    }
  };

  const getDevlopementCalculationData = async () => {
    try {
      const requestBody = {
        startDate: formatDateForAPI(startDate),
        endDate: formatDateForAPI(endDate)
      };

      const res = await PostCall(
        "developement-task-calculation",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.calculation?.length > 0) {
        let data = res?.data?.calculation[0];
        setDevData(data);
        setDevTotalCalculationData(data?.totalHoursByDate || []);
        const result = getOverallStartEndMonth(data.totalHoursByDate || []);
        setDevMonths(result);
      }
    } catch (error) {
      console.log("Development API Error:", error);
    }
  };

  const getTrainingCalculationData = async () => {
    try {
      const requestBody = {
        startDate: formatDateForAPI(startDate),
        endDate: formatDateForAPI(endDate)
      };

      const res = await PostCall(
        "training-task-calculation", 
        requestBody, 
        user.token
      );
      if (res.status === 200 && res?.data?.calculation?.length > 0) {
        let data = res?.data?.calculation[0];
        setTrainData(data);
        setTrainTotalCalculationData(data?.totalHoursByDate || []);
        const result = getOverallStartEndMonth(data.totalHoursByDate || []);
        setTrainMonths(result);
      }
    } catch (error) {
      console.log("Training API Error:", error);
    }
  };

  // Date range handlers
  const handleStartDateChange = (date) => {
    setStartDate(date);
    if (date > endDate) {
      setEndDate(date);
    }
  };

  const handleEndDateChange = (date) => {
    setEndDate(date);
  };

  // Quick date range presets
  const setPresetRange = (preset) => {
    const today = moment();
    let start, end;

    switch (preset) {
      case 'today':
        start = today.clone().startOf('day');
        end = today.clone().endOf('day');
        break;
      case 'thisWeek':
        start = today.clone().startOf('week');
        end = today.clone().endOf('week');
        break;
      case 'thisMonth':
        start = today.clone().startOf('month');
        end = today.clone();
        break;
      case 'lastMonth':
        start = today.clone().subtract(1, 'month').startOf('month');
        end = today.clone().subtract(1, 'month').endOf('month');
        break;
      case 'last7Days':
        start = today.clone().subtract(7, 'days');
        end = today.clone();
        break;
      case 'last30Days':
        start = today.clone().subtract(30, 'days');
        end = today.clone();
        break;
      default:
        return;
    }

    setStartDate(start.toDate());
    setEndDate(end.toDate());
  };

  const getOverallStartEndMonth = (totalHoursByDate) => {
    if (!totalHoursByDate || totalHoursByDate.length === 0) {
      return { startingMonth: null, endingMonth: null };
    }

    const months = totalHoursByDate.map((item) =>
      moment(item.date).format("YYYY-MM-DD"),
    );

    const startingMonth = months.sort()[0];
    const endingMonth = months.sort().reverse()[0];

    return {
      startingMonth,
      endingMonth,
    };
  };

  const getAllDatesRange = () => {
    // Use the selected date range instead of API data ranges
    let allDates = [];
    let currentDate = moment(startDate);
    const endMoment = moment(endDate);

    while (currentDate.isSameOrBefore(endMoment)) {
      allDates.push(currentDate.format("YYYY-MM-DD"));
      currentDate.add(1, "days");
    }

    return allDates;
  };

  // Rest of your existing code (getAllDepartments, prepareMergedData, etc.) remains the same
  const getAllDepartments = () => {
    const departments = new Set();
    
    // From live in-progress tasks
    liveInProgressData?.departmentHoursByDate?.forEach(dept => {
      if (dept.department) {
        departments.add(dept.department);
      }
    });
    
    // From live completed tasks
    liveCompletedData?.departmentHoursByDate?.forEach(dept => {
      if (dept.department) {
        departments.add(dept.department);
      }
    });
    
    // From development tasks (using client names as departments)
    devdata?.ClientHoursByDate?.forEach(client => {
      if (client.clientName) {
        departments.add(client.clientName);
      }
    });
    
    // From training tasks (using client names as departments)
    trainData?.ClientHoursByDate?.forEach(client => {
      if (client.clientName) {
        departments.add(client.clientName);
      }
    });
    
    return Array.from(departments).sort();
  };

  const prepareMergedData = () => {
    const allDates = getAllDatesRange();

    if (allDates.length === 0) {
      return [["No data available"]];
    }

    const formattedHeaderDates = allDates.map((date) =>
      moment(date).format("DD-MMM"),
    );

    const hotData = [];

    // Header row
    hotData.push(["Category / Department", ...formattedHeaderDates]);

    // Live Tasks (In Progress) Section
    hotData.push([
      "Live Tasks (In Progress)",
      ...Array(formattedHeaderDates.length).fill(""),
    ]);

    liveInProgressData?.departmentHoursByDate?.forEach((department) => {
      const departmentData = allDates.map((date) => {
        const dayData = department.dates.find((d) => d.date === date);
        const totalHours = dayData
          ? Number(dayData.qcHours) + Number(dayData.draftingHours)
          : 0;
        return totalHours || 0; // Always show 0 if no data
      });
      hotData.push([department.department, ...departmentData]);
    });

    hotData.push([
      "Total Hours (Live In Progress)",
      ...allDates.map((date) => {
        const match = liveInProgressTotalData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        const total = match
          ? Number(match.totalDraftingHours) + Number(match.totalQcHours)
          : 0;
        return total || 0; // Always show 0 if no data
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Live Tasks (Completed) Section
    hotData.push([
      "Live Tasks (Completed)",
      ...Array(formattedHeaderDates.length).fill(""),
    ]);

    liveCompletedData?.departmentHoursByDate?.forEach((department) => {
      const departmentData = allDates.map((date) => {
        const dayData = department.dates.find((d) => d.date === date);
        const totalHours = dayData
          ? Number(dayData.qcHours) + Number(dayData.draftingHours)
          : 0;
        return totalHours || 0; // Always show 0 if no data
      });
      hotData.push([department.department, ...departmentData]);
    });

    hotData.push([
      "Total Hours (Live Completed)",
      ...allDates.map((date) => {
        const match = liveCompletedTotalData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        const total = match
          ? Number(match.totalDraftingHours) + Number(match.totalQcHours)
          : 0;
        return total || 0; // Always show 0 if no data
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Development Task Section
    hotData.push([
      "Development Tasks",
      ...Array(formattedHeaderDates.length).fill(""),
    ]);

    devdata?.ClientHoursByDate?.forEach((client) => {
      const clientData = allDates.map((date) => {
        const dayData = client.dates.find((d) => d.date === date);
        const hours = dayData ? Number(dayData.draftingHours) : 0;
        return hours || 0; // Always show 0 if no data
      });
      hotData.push([client.clientName, ...clientData]);
    });

    hotData.push([
      "Total Hours (Development)",
      ...allDates.map((date) => {
        const match = devTotalCalculationData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        const total = match ? Number(match.totalDraftingHours) : 0;
        return total || 0; // Always show 0 if no data
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Training Task Section
    hotData.push([
      "Training Tasks",
      ...Array(formattedHeaderDates.length).fill(""),
    ]);

    trainData?.ClientHoursByDate?.forEach((client) => {
      const clientData = allDates.map((date) => {
        const dayData = client.dates.find((d) => d.date === date);
        const hours = dayData ? Number(dayData.draftingHours) : 0;
        return hours || 0; // Always show 0 if no data
      });
      hotData.push([client.clientName, ...clientData]);
    });

    hotData.push([
      "Total Hours (Training)",
      ...allDates.map((date) => {
        const match = trainTotalCalculationData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        const total = match ? Number(match.totalDraftingHours) : 0;
        return total || 0; // Always show 0 if no data
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Leaves Section
    hotData.push([
      "Leaves",
      ...Array(formattedHeaderDates.length).fill(""),
    ]);

    // Get all departments that appear in other sections
    const allDepartments = getAllDepartments();

    allDepartments.forEach(department => {
      const departmentData = allDates.map((date) => {
        const leavesDept = leavesData.find(d => d.department === department);
        if (leavesDept) {
          const dayData = leavesDept.dateData.find(d => d.date === date);
          return dayData ? dayData.leaveHours : 0; // Will show 9 if there's a leave, 0 otherwise
        }
        return 0;
      });
      
      // Only add row if department has leave data
      const hasLeaveData = departmentData.some(val => val > 0);
      if (hasLeaveData) {
        hotData.push([department, ...departmentData]);
      }
    });

    hotData.push([
      "Total Leave Hours",
      ...allDates.map((date) => {
        const match = totalLeavesData.find(
          (item) => item.date === date
        );
        return match ? match.totalLeaveHours : 0;
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Grand Total with Leaves Adjustment
    const grandTotals = allDates.map(date => {
      // Calculate total working hours from all categories
      const liveInProgressTotal = liveInProgressTotalData.find(
        item => moment(item.date).format("YYYY-MM-DD") === date
      );
      const liveCompletedTotal = liveCompletedTotalData.find(
        item => moment(item.date).format("YYYY-MM-DD") === date
      );
      const devTotal = devTotalCalculationData.find(
        item => moment(item.date).format("YYYY-MM-DD") === date
      );
      const trainTotal = trainTotalCalculationData.find(
        item => moment(item.date).format("YYYY-MM-DD") === date
      );
      const leaveTotal = totalLeavesData.find(
        item => item.date === date
      );

      const workingHours = 
        (liveInProgressTotal ? Number(liveInProgressTotal.totalDraftingHours) + Number(liveInProgressTotal.totalQcHours) : 0) +
        (liveCompletedTotal ? Number(liveCompletedTotal.totalDraftingHours) + Number(liveCompletedTotal.totalQcHours) : 0) +
        (devTotal ? Number(devTotal.totalDraftingHours) : 0) +
        (trainTotal ? Number(trainTotal.totalDraftingHours) : 0);

      const leaveHours = leaveTotal ? leaveTotal.totalLeaveHours : 0;
      
      // Add leave hours to get the "expected" total if no one was on leave
      const adjustedTotal = workingHours + leaveHours;
      
      return adjustedTotal || 0;
    });

    hotData.push(["Grand Total (Including Leave Adjustment)", ...grandTotals]);

    return hotData;
  };

  // Memoize the cell renderer to avoid recalculations
  const getCellRenderer = useMemo(() => {
    return (row, col) => {
      const cellProperties = {};

      // Cache the data reference
      const tableData = prepareMergedData();
      if (!tableData || tableData.length === 0) return cellProperties;

      const cellValue = tableData[row]?.[0];

      // Simplified renderer with fewer DOM manipulations
      cellProperties.renderer = (instance, td) => {
        const cellData = instance.getDataAtCell(row, col);

        // Determine styling based on row type
        let bgColor = "#ffffff";
        let textColor = "#000000";
        let fontWeight = "normal";
        let textAlign = col === 0 ? "left" : "center";

        if (row === 0) {
          // Header row
          bgColor = "#1f2937";
          textColor = "#ffffff";
          fontWeight = "bold";
          textAlign = "center";
        } else if (cellValue?.includes("Live Tasks (In Progress)")) {
          bgColor = "#3b82f6"; // Blue
          textColor = "#ffffff";
          fontWeight = "bold";
          textAlign = "center";
        } else if (cellValue?.includes("Live Tasks (Completed)")) {
          bgColor = "#10b981"; // Green
          textColor = "#ffffff";
          fontWeight = "bold";
          textAlign = "center";
        } else if (cellValue?.includes("Development Tasks")) {
          bgColor = "#f59e0b"; // Amber
          textColor = "#ffffff";
          fontWeight = "bold";
          textAlign = "center";
        } else if (cellValue?.includes("Training Tasks")) {
          bgColor = "#ef4444"; // Red
          textColor = "#ffffff";
          fontWeight = "bold";
          textAlign = "center";
        } else if (cellValue?.includes("Leaves")) {
          bgColor = "#f97316"; // Orange
          textColor = "#ffffff";
          fontWeight = "bold";
          textAlign = "center";
        } else if (cellValue?.includes("Total Hours") || cellValue?.includes("Total Leave Hours")) {
          bgColor = "#f3f4f6";
          fontWeight = "bold";
        } else if (cellValue?.includes("Grand Total")) {
          bgColor = "#1f2937";
          textColor = "#ffffff";
          fontWeight = "bold";
        } else if (
          cellValue &&
          !cellValue.includes("Total") &&
          cellValue !== ""
        ) {
          // Determine section color more efficiently
          bgColor = getSectionColor(row, tableData);
        }

        // Apply styles in one go
        Object.assign(td.style, {
          background: bgColor,
          color: textColor,
          fontWeight: fontWeight,
          textAlign: textAlign,
        });

        td.innerText = col === 0 ? cellData : cellData || 0;
      };

      return cellProperties;
    };
  }, [liveInProgressData, liveCompletedData, devdata, trainData, leavesData, totalLeavesData]); // Updated dependencies

  // Memoize section colors to avoid repeated calculations
  const sectionColorMap = useMemo(() => {
    const data = prepareMergedData();
    const colorMap = new Map();

    let currentSection = "#ffffff";

    data.forEach((row, index) => {
      const cellValue = row[0];
      if (cellValue?.includes("Live Tasks (In Progress)")) {
        currentSection = "#e3f2fd";
      } else if (cellValue?.includes("Live Tasks (Completed)")) {
        currentSection = "#e8f5e9";
      } else if (cellValue?.includes("Development Tasks")) {
        currentSection = "#fef3c7";
      } else if (cellValue?.includes("Training Tasks")) {
        currentSection = "#fce4ec";
      }
      colorMap.set(index, currentSection);
    });

    return colorMap;
  }, [liveInProgressData, liveCompletedData, devdata, trainData]);

  const getSectionColor = (row, tableData) => {
    // Find the nearest category header above this row
    for (let i = row - 1; i >= 0; i--) {
      const prevCellValue = tableData[i]?.[0];
      if (prevCellValue?.includes("Live Tasks (In Progress)")) {
        return "#e3f2fd"; // Light blue
      } else if (prevCellValue?.includes("Live Tasks (Completed)")) {
        return "#e8f5e9"; // Light green
      } else if (prevCellValue?.includes("Development Tasks")) {
        return "#fef3c7"; // Light amber
      } else if (prevCellValue?.includes("Training Tasks")) {
        return "#fce4ec"; // Light pink
      } else if (prevCellValue?.includes("Leaves")) {
        return "#fed7aa"; // Light orange
      }
    }
    return "#ffffff"; // Default white
  };

  return (
    <>
      {/* Date Range Filter Section */}
      <div className="mb-6 p-4 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
          Date Range Filter
        </h3>
        
        {/* Date Pickers */}
        <div className="flex flex-wrap gap-4 items-center mb-4">
          <div className="flex gap-2 items-center">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              From:
            </label>
            <DatePicker
              selected={startDate}
              onChange={handleStartDateChange}
              selectsStart
              startDate={startDate}
              endDate={endDate}
              maxDate={new Date()}
              dateFormat="dd/MM/yyyy"
              className="px-3 py-2 border border-gray-300 rounded-md text-sm dark:bg-gray-700 dark:border-gray-600"
            />
          </div>
          
          <div className="flex gap-2 items-center">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              To:
            </label>
            <DatePicker
              selected={endDate}
              onChange={handleEndDateChange}
              selectsEnd
              startDate={startDate}
              endDate={endDate}
              minDate={startDate}
              maxDate={new Date()}
              dateFormat="dd/MM/yyyy"
              className="px-3 py-2 border border-gray-300 rounded-md text-sm dark:bg-gray-700 dark:border-gray-600"
            />
          </div>
        </div>

        {/* Quick Preset Buttons */}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="bordered"
            onClick={() => setPresetRange('today')}
            className="text-xs"
          >
            Today
          </Button>
          <Button
            size="sm"
            variant="bordered"
            onClick={() => setPresetRange('thisWeek')}
            className="text-xs"
          >
            This Week
          </Button>
          <Button
            size="sm"
            variant="bordered"
            onClick={() => setPresetRange('thisMonth')}
            className="text-xs"
          >
            This Month
          </Button>
          <Button
            size="sm"
            variant="bordered"
            onClick={() => setPresetRange('lastMonth')}
            className="text-xs"
          >
            Last Month
          </Button>
          <Button
            size="sm"
            variant="bordered"
            onClick={() => setPresetRange('last7Days')}
            className="text-xs"
          >
            Last 7 Days
          </Button>
          <Button
            size="sm"
            variant="bordered"
            onClick={() => setPresetRange('last30Days')}
            className="text-xs"
          >
            Last 30 Days
          </Button>
        </div>

        {/* Date Range Display */}
        <div className="mt-3 text-sm text-gray-600 dark:text-gray-400">
          <strong>Selected Range:</strong> {moment(startDate).format('DD MMM YYYY')} - {moment(endDate).format('DD MMM YYYY')}
          <span className="ml-2">({moment(endDate).diff(moment(startDate), 'days') + 1} days)</span>
        </div>
      </div>

      {/* Existing Table Section */}
      {loading ? (
        <div className="flex justify-center items-center">
          <ExcelLoading />
        </div>
      ) : (
        <div className="flex flex-col gap-4" style={{ fontSize: "12px" }}>
          <div className="overflow-hidden">
            <HotTable
              data={prepareMergedData()}
              rowHeaders={false}
              fixedColumnsStart={1}
              colHeaders={false}
              width="100%"
              height="auto"
              licenseKey="non-commercial-and-evaluation"
              readOnly={true}
              className="custom-hottable htCenter htMiddle"
              cells={getCellRenderer}
              colWidths={[
                250,
                ...Array(prepareMergedData()[0]?.length - 1 || 0).fill(80),
              ]}
              stretchH="all"
            />
          </div>
        </div>
      )}
    </>
  );
}

export default CalculationModule;
