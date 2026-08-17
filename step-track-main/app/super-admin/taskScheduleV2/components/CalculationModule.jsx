/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Button } from "@heroui/react";
import { useSelector } from "react-redux";
import { PostCall } from "@/app/assets/apicall";
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, startOfDay, endOfDay, addDays, subDays, subMonths, isBefore, isSameDay, getDay } from "date-fns";
import { HotTable } from "@handsontable/react";
import "handsontable/dist/handsontable.full.css";
import { ExcelLoading } from "@/app/assets/SkletonLoaders";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

function CalculationModule() {
  const user = useSelector((state) => state.user.user);

  const [holidays, setHolidays] = useState({
    indian: [],
    usa: [],
  });

  // Date Range State
  const [startDate, setStartDate] = useState(
    startOfMonth(new Date()),
  );
  const [endDate, setEndDate] = useState(new Date());

  // Consolidated state to prevent multiple re-renders
  const [allData, setAllData] = useState({
    liveInProgress: { data: [], totals: [] },
    liveCompleted: { data: [], totals: [] },
    development: { data: [], totals: [] },
    training: { data: [], totals: [] },
    leaves: { data: [], totals: [] },
  });

  const [loading, setLoading] = useState(false);

  const mockHolidays = useMemo(
    () => ({
      indian: [
        { date: "2024-10-02", name: "Gandhi Jayanti" },
        { date: "2024-10-12", name: "Dussehra" },
        { date: "2024-11-01", name: "Diwali" },
        { date: "2024-11-15", name: "Guru Nanak Jayanti" },
        { date: "2024-12-25", name: "Christmas" },
        { date: "2025-01-26", name: "Republic Day" },
        { date: "2025-08-15", name: "Independence Day" },
        { date: "2025-10-02", name: "Gandhi Jayanti" },
      ],
      usa: [
        { date: "2024-11-28", name: "Thanksgiving" },
        { date: "2024-12-25", name: "Christmas" },
        { date: "2025-01-01", name: "New Year" },
        { date: "2025-01-20", name: "MLK Day" },
        { date: "2025-02-17", name: "Presidents Day" },
        { date: "2025-05-26", name: "Memorial Day" },
        { date: "2025-07-04", name: "Independence Day" },
        // { date: "2025-09-01", name: "Labor Day" },
        { date: "2025-11-27", name: "Thanksgiving" },
      ],
    }),
    [],
  );

  useEffect(() => {
    // TODO: Replace with actual API call
    // fetchHolidays();
    setHolidays(mockHolidays);
  }, [mockHolidays]);

  const fetchHolidays = async () => {
    try {
      // const res = await PostCall("holidays", { year: moment().year() }, user.token);
      // if (res.status === 200) {
      //   setHolidays(res.data.holidays);
      // }
    } catch (error) {
      console.log("Error fetching holidays:", error);
    }
  };

  // Memoized formatted dates to prevent infinite loops
  const startDateFormatted = useMemo(
    () => format(startDate, "yyyy-MM-dd"),
    [startDate],
  );
  const endDateFormatted = useMemo(
    () => format(endDate, "yyyy-MM-dd"),
    [endDate],
  );

  // Memoized date range array for stable reference
  const dateRange = useMemo(() => {
    const dates = [];
    let current = new Date(startDate);
    const end = new Date(endDate);

    while (isBefore(current, end) || isSameDay(current, end)) {
      const dateStr = format(current, "yyyy-MM-dd");
      const day = getDay(current);
      const isWeekend = day === 0 || day === 6;

      // Check for holidays
      const indianHoliday = holidays.indian.find((h) => h.date === dateStr);
      const usaHoliday = holidays.usa.find((h) => h.date === dateStr);

      dates.push({
        date: dateStr,
        isWeekend: isWeekend,
        dayName: format(current, "EEE"),
        indianHoliday: indianHoliday,
        usaHoliday: usaHoliday,
        isHoliday: !!(indianHoliday || usaHoliday),
      });
      current = addDays(current, 1);
    }
    return dates;
  }, [startDate, endDate, holidays]);

  // CRITICAL: Memoized table data to prevent recalculation on every render
  // CRITICAL: Memoized table data to prevent recalculation on every render
  // CRITICAL: Memoized table data to prevent recalculation on every render
  const memoizedTableData = useMemo(() => {
    if (dateRange.length === 0) return [["No data available"]];

    const headers = [
      "Category / Department",
      ...dateRange.map((d) => {
        let headerText = format(new Date(d.date), "dd-MMM");

        if (d.isWeekend) {
          headerText += ` (${d.dayName})`;
        }

        if (d.indianHoliday) {
          headerText += ` 🇮🇳`;
        }

        if (d.usaHoliday) {
          headerText += ` 🇺🇸`;
        }

        return headerText;
      }),
    ];
    const rows = [headers];

    // Helper function to get value - returns null for weekends/holidays, actual value otherwise
    const getValueForDate = (dateObj, dayData) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return null;
      return dayData
        ? Number(dayData.qcHours || 0) + Number(dayData.draftingHours || 0)
        : 0;
    };

    const getDevValueForDate = (dateObj, dayData) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return null;
      return dayData ? Number(dayData.draftingHours || 0) : 0;
    };

    const getLeaveValueForDate = (dateObj, dayData) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return null;
      return dayData ? dayData.leaveHours : 0;
    };

    // Live In Progress
    rows.push([
      "Live Tasks (In Progress)",
      ...dateRange.map(() => ""), // ✅ Changed from null to empty string for category headers
    ]);
    allData.liveInProgress.data?.departmentHoursByDate?.forEach((dept) => {
      const rowData = dateRange.map((dateObj) => {
        const dayData = dept.dates?.find((d) => d.date === dateObj.date);
        return getValueForDate(dateObj, dayData);
      });
      rows.push([dept.department, ...rowData]);
    });

    const liveInProgressTotals = dateRange.map((dateObj) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return 0;
      const total = allData.liveInProgress.totals.find(
        (t) => format(new Date(t.date), "yyyy-MM-dd") === dateObj.date,
      );
      return total
        ? Number(total.totalDraftingHours || 0) +
        Number(total.totalQcHours || 0)
        : 0;
    });
    rows.push(["Total Hours (Live In Progress)", ...liveInProgressTotals]);
    rows.push(["", ...dateRange.map(() => "")]); // ✅ Changed from null to empty string for empty rows

    // Live Completed
    rows.push(["Live Tasks (Completed)", ...dateRange.map(() => "")]); // ✅ Changed
    allData.liveCompleted.data?.departmentHoursByDate?.forEach((dept) => {
      const rowData = dateRange.map((dateObj) => {
        const dayData = dept.dates?.find((d) => d.date === dateObj.date);
        return getValueForDate(dateObj, dayData);
      });
      rows.push([dept.department, ...rowData]);
    });

    const liveCompletedTotals = dateRange.map((dateObj) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return 0;
      const total = allData.liveCompleted.totals.find(
        (t) => format(new Date(t.date), "yyyy-MM-dd") === dateObj.date,
      );
      return total
        ? Number(total.totalDraftingHours || 0) +
        Number(total.totalQcHours || 0)
        : 0;
    });
    rows.push(["Total Hours (Live Completed)", ...liveCompletedTotals]);
    rows.push(["", ...dateRange.map(() => "")]); // ✅ Changed

    // Development
    rows.push(["Development Tasks", ...dateRange.map(() => "")]); // ✅ Changed
    allData.development.data?.ClientHoursByDate?.forEach((client) => {
      const rowData = dateRange.map((dateObj) => {
        const dayData = client.dates?.find((d) => d.date === dateObj.date);
        return getDevValueForDate(dateObj, dayData);
      });
      rows.push([client.clientName, ...rowData]);
    });

    const devTotals = dateRange.map((dateObj) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return 0;
      const total = allData.development.totals.find(
        (t) => format(new Date(t.date), "yyyy-MM-dd") === dateObj.date,
      );
      return total ? Number(total.totalDraftingHours || 0) : 0;
    });
    rows.push(["Total Hours (Development)", ...devTotals]);
    rows.push(["", ...dateRange.map(() => "")]); // ✅ Changed

    // Training
    rows.push(["Training Tasks", ...dateRange.map(() => "")]); // ✅ Changed
    allData.training.data?.ClientHoursByDate?.forEach((client) => {
      const rowData = dateRange.map((dateObj) => {
        const dayData = client.dates?.find((d) => d.date === dateObj.date);
        return getDevValueForDate(dateObj, dayData);
      });
      rows.push([client.clientName, ...rowData]);
    });

    const trainTotals = dateRange.map((dateObj) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return 0;
      const total = allData.training.totals.find(
        (t) => format(new Date(t.date), "yyyy-MM-dd") === dateObj.date,
      );
      return total ? Number(total.totalDraftingHours || 0) : 0;
    });
    rows.push(["Total Hours (Training)", ...trainTotals]);
    rows.push(["", ...dateRange.map(() => "")]); // ✅ Changed

    // Leaves
    rows.push(["Leaves", ...dateRange.map(() => "")]); // ✅ Changed
    allData.leaves.data?.forEach((dept) => {
      const rowData = dateRange.map((dateObj) => {
        const dayData = dept.dateData?.find((d) => d.date === dateObj.date);
        return getLeaveValueForDate(dateObj, dayData);
      });
      if (rowData.some((val) => val !== null && val > 0)) {
        rows.push([dept.department, ...rowData]);
      }
    });

    const leaveTotals = dateRange.map((dateObj) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return 0;
      const total = allData.leaves.totals.find((t) => t.date === dateObj.date);
      return total ? total.totalLeaveHours : 0;
    });
    rows.push(["Total Leave Hours", ...leaveTotals]);
    rows.push(["", ...dateRange.map(() => "")]); // ✅ Changed

    // Grand Total
    const grandTotals = dateRange.map((dateObj, index) => {
      if (dateObj.isWeekend || dateObj.isHoliday) return 0;
      return (
        liveInProgressTotals[index] +
        liveCompletedTotals[index] +
        devTotals[index] +
        trainTotals[index] +
        leaveTotals[index]
      );
    });
    rows.push(["Grand Total (Including Leave Adjustment)", ...grandTotals]);

    return rows;
  }, [allData, dateRange]);


  // Memoized column widths
  const columnWidths = useMemo(() => {
    return [200, ...Array(Math.max(0, dateRange.length)).fill(80)];
  }, [dateRange.length]);

  // Load data when dates change
  useEffect(() => {
    fetchAllData();
  }, [startDateFormatted, endDateFormatted]);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const requestBody = {
        startDate: startDateFormatted,
        endDate: endDateFormatted,
      };

      const [liveInProgress, liveCompleted, development, training, leaves] =
        await Promise.all([
          getLiveInProgressData(requestBody),
          getLiveCompletedData(requestBody),
          getDevelopmentData(requestBody),
          getTrainingData(requestBody),
          getLeavesData(requestBody),
        ]);

      // Single state update to prevent multiple re-renders
      setAllData({
        liveInProgress: liveInProgress || { data: [], totals: [] },
        liveCompleted: liveCompleted || { data: [], totals: [] },
        development: development || { data: [], totals: [] },
        training: training || { data: [], totals: [] },
        leaves: leaves || { data: [], totals: [] },
      });
    } catch (error) {
      console.log("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  // API functions
  const getLiveInProgressData = async (requestBody) => {
    try {
      const res = await PostCall(
        "live-in-progress-total-working-hours",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.report?.length > 0) {
        const data = res.data.report[0];
        return { data, totals: data?.totalHoursByDate || [] };
      }
    } catch (error) {
      console.log("Live In Progress API Error:", error);
    }
    return { data: [], totals: [] };
  };

  const getLiveCompletedData = async (requestBody) => {
    try {
      const res = await PostCall(
        "live-completed-total-working-hours",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.report?.length > 0) {
        const data = res.data.report[0];
        return { data, totals: data?.totalHoursByDate || [] };
      }
    } catch (error) {
      console.log("Live Completed API Error:", error);
    }
    return { data: [], totals: [] };
  };

  const getDevelopmentData = async (requestBody) => {
    try {
      const res = await PostCall(
        "developement-task-calculation",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.calculation?.length > 0) {
        const data = res.data.calculation[0];
        return { data, totals: data?.totalHoursByDate || [] };
      }
    } catch (error) {
      console.log("Development API Error:", error);
    }
    return { data: [], totals: [] };
  };

  const getTrainingData = async (requestBody) => {
    try {
      const res = await PostCall(
        "training-task-calculation",
        requestBody,
        user.token,
      );
      if (res.status === 200 && res?.data?.calculation?.length > 0) {
        const data = res.data.calculation[0];
        return { data, totals: data?.totalHoursByDate || [] };
      }
    } catch (error) {
      console.log("Training API Error:", error);
    }
    return { data: [], totals: [] };
  };

  const getLeavesData = async (requestBody) => {
    try {
      const res = await PostCall("leaves-data", requestBody, user.token);
      if (res.status === 200 && res?.data?.data) {
        return {
          data: res.data.data?.departmentLeaves || [],
          totals: res.data.data?.totalLeavesByDate || [],
        };
      }
    } catch (error) {
      console.log("Leaves API Error:", error);
    }
    return { data: [], totals: [] };
  };

  // Date handlers
  const handleStartDateChange = useCallback(
    (date) => {
      setStartDate(date);
      if (date > endDate) setEndDate(date);
    },
    [endDate],
  );

  const handleEndDateChange = useCallback((date) => {
    setEndDate(date);
  }, []);

  const setPresetRange = useCallback((preset) => {
    const today = new Date();
    let start, end;

    switch (preset) {
      case "today":
        start = startOfDay(today);
        end = endOfDay(today);
        break;
      case "thisWeek":
        start = startOfWeek(today);
        end = endOfWeek(today);
        break;
      case "thisMonth":
        start = startOfMonth(today);
        end = today;
        break;
      case "lastMonth":
        const lastMonth = subMonths(today, 1);
        start = startOfMonth(lastMonth);
        end = endOfMonth(lastMonth);
        break;
      case "last7Days":
        start = subDays(today, 7);
        end = today;
        break;
      case "last30Days":
        start = subDays(today, 30);
        end = today;
        break;
      default:
        return;
    }

    setStartDate(start);
    setEndDate(end);
  }, []);

  const getCellRenderer = useCallback(
    (row, col) => {
      return {
        renderer: (instance, td, row, col, prop, value) => {
          const cellValue = instance.getDataAtCell(row, 0);

          // Check column type
          const dateInfo = col > 0 ? dateRange[col - 1] : null;
          const isWeekendColumn = dateInfo?.isWeekend;
          const isIndianHoliday = dateInfo?.indianHoliday;
          const isUsaHoliday = dateInfo?.usaHoliday;
          const isHolidayColumn = dateInfo?.isHoliday;

          let bgColor = "#ffffff";
          let color = "#000000";
          let fontWeight = "normal";
          let textAlign = col === 0 ? "left" : "center";

          // Pre-compute row types for better performance
          const isHeaderRow = row === 0;
          const isCategoryRow = typeof cellValue === "string" && (
            cellValue.includes("Live Tasks (In Progress)") ||
            cellValue.includes("Live Tasks (Completed)") ||
            cellValue.includes("Development Tasks") ||
            cellValue.includes("Training Tasks") ||
            cellValue.includes("Leaves") ||
            cellValue.includes("Total")
          );
          const isTotalRow = typeof cellValue === "string" && cellValue.includes("Total");
          const isCategoryHeaderRow = isCategoryRow && !isTotalRow;

          if (isHeaderRow) {
            // Header row styling
            if (isIndianHoliday) {
              bgColor = "#16a34a";
              color = "#ffffff";
            } else if (isUsaHoliday) {
              bgColor = "#dc2626";
              color = "#ffffff";
            } else if (isWeekendColumn) {
              bgColor = "#6b7280";
              color = "#ffffff";
            } else {
              bgColor = "#1f2937";
              color = "#ffffff";
            }
            fontWeight = "bold";
            textAlign = "center";
          } else if (isCategoryRow) {
            // Category and total rows styling
            if (cellValue.includes("Live Tasks (In Progress)")) {
              bgColor = "#3b82f6";
            } else if (cellValue.includes("Live Tasks (Completed)")) {
              bgColor = "#10b981";
            } else if (cellValue.includes("Development Tasks")) {
              bgColor = "#f59e0b";
            } else if (cellValue.includes("Training Tasks")) {
              bgColor = "#ef4444";
            } else if (cellValue.includes("Leaves")) {
              bgColor = "#f97316";
            } else if (isTotalRow) {
              bgColor = cellValue.includes("Grand Total") ? "#1f2937" : "#f3f4f6";
              color = cellValue.includes("Grand Total") ? "#ffffff" : "#000000";
            }

            if (!isTotalRow || cellValue.includes("Grand Total")) {
              color = "#ffffff";
            }
            fontWeight = "bold";
            textAlign = "center";
          } else if (col > 0 && row > 0) {
            // Data cells styling
            if (isIndianHoliday) {
              bgColor = "#dcfce7";
              color = "#166534";
            } else if (isUsaHoliday) {
              bgColor = "#fef2f2";
              color = "#991b1b";
            } else if (isWeekendColumn) {
              bgColor = "#f3f4f6";
              color = "#9ca3af";
            }
          }

          // Apply styles once
          td.style.cssText = `background:${bgColor};color:${color};font-weight:${fontWeight};text-align:${textAlign};border:1px solid #e5e7eb;padding:4px 6px`;

          // ✅ OPTIMIZED: Simplified content logic
          if (col === 0) {
            td.textContent = value || "";
          } else if (isCategoryHeaderRow) {
            td.textContent = "";
          } else if (isTotalRow && (isWeekendColumn || isHolidayColumn)) {
            td.textContent = (value && Number(value) > 0) ? value : "";
          } else if (isCategoryRow) {
            td.textContent = value || 0;
          } else if ((isWeekendColumn || isHolidayColumn) && !isCategoryRow) {
            td.textContent = "";
          } else {
            td.textContent = (value === null || value === undefined) ? "" : (value || 0);
          }

          // Add title attribute (only when needed)
          if (dateInfo) {
            if (dateInfo.indianHoliday || dateInfo.usaHoliday) {
              const holidayName = dateInfo.indianHoliday?.name || dateInfo.usaHoliday?.name;
              const countryFlag = dateInfo.indianHoliday ? "🇮🇳 Indian" : "🇺🇸 USA";
              td.title = `${countryFlag} Holiday: ${holidayName}`;
            } else if (dateInfo.isWeekend) {
              td.title = `Weekend: ${dateInfo.dayName}`;
            }
          }
        },
      };
    },
    [dateRange],
  );




  return (
    <>
      {/* Date Range Filter */}
      <div className="mb-3 p-2 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
        <h3 className="text-xs font-semibold mb-2 text-gray-900 dark:text-gray-100">
          Date Range Filter
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {/* From Date */}
          <div className="flex items-center gap-1">
            <label className="text-[11px] font-medium text-gray-700 dark:text-gray-300">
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
              portalId="datepicker-portal-start"
              className="px-1 py-0.5 border border-gray-300 rounded text-[11px] dark:bg-gray-700 dark:border-gray-600 w-20"
            />
          </div>

          {/* To Date */}
          <div className="flex items-center gap-1">
            <label className="text-[11px] font-medium text-gray-700 dark:text-gray-300">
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
              portalId="datepicker-portal-end"
              className="px-1 py-0.5 border border-gray-300 rounded text-[11px] dark:bg-gray-700 dark:border-gray-600 w-20"
            />
          </div>

          {/* Preset Buttons */}
          <div className="flex gap-1 ml-2">
            {[
              { key: "today", label: "Today" },
              { key: "thisWeek", label: "Week" },
              { key: "thisMonth", label: "Month" },
              { key: "lastMonth", label: "Last Mo" },
              { key: "last7Days", label: "7d" },
              { key: "last30Days", label: "30d" },
            ].map((preset) => (
              <Button
                key={preset.key}
                size="sm"
                variant="bordered"
                onClick={() => setPresetRange(preset.key)}
                className="text-[11px] px-2 py-0 h-6 min-w-0"
              >
                {preset.label}
              </Button>
            ))}
          </div>

          {/* Range Display */}
          <div className="ml-2 text-[11px] text-gray-600 dark:text-gray-400">
            <strong>Range:</strong> {startDateFormatted} - {endDateFormatted}
            <span className="ml-1">({dateRange.length}d)</span>
          </div>
        </div>
        {/* <div className="mb-2 p-2 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
          <div className="flex items-center gap-4 text-xs">
            <span className="font-semibold text-gray-900 dark:text-gray-100">
              Legend:
            </span>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 bg-gray-200 border"></div>
              <span>Weekends</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 bg-green-200 border"></div>
              <span>🇮🇳 Indian Holidays</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 bg-red-200 border"></div>
              <span>🇺🇸 USA Holidays</span>
            </div>
          </div>
        </div> */}
      </div>

      {/* Optimized Table with Full Virtualization */}
      {loading ? (
        <div className="flex justify-center items-center">
          <ExcelLoading />
        </div>
      ) : (
        <div className="overflow" style={{ fontSize: "6px" }}>
          <HotTable
            data={memoizedTableData}
            rowHeaders={false}
            colHeaders={false}
            fixedColumnsStart={1}
            fixedRowsTop={1}
            width="100%"
            height={900}
            licenseKey="non-commercial-and-evaluation"
            readOnly={true}
            className="custom-hottable"
            cells={getCellRenderer}
            colWidths={columnWidths}
            rowHeights={null}
            // stretch="all"
            // stretchH="all"
            // CRITICAL: Performance optimizations[93][128]
            renderAllRows={false}
            renderAllColumns={false}
            viewportRowRenderingOffset={20}
            viewportColumnRenderingOffset={5}
            autoRowSize={true}
            autoColumnSize={false}
            manualRowResize={false}
            manualColumnResize={false}
            // Disabled features for better performance
            contextMenu={false}
            comments={false}
            customBorders={false}
            fillHandle={false}
            autoWrapRow={true}
            autoWrapCol={true}
            outsideClickDeselects={false}
          />
        </div>
      )}
    </>
  );
}

export default CalculationModule;
