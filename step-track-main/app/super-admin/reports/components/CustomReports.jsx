"use client";
import React, { useState } from "react";
import { scopeReportEndpoint } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { Card, CardBody, Button, Select, SelectItem, Input, DateRangePicker } from "@heroui/react";
import { FileSpreadsheet, Calendar, Download } from "lucide-react";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subDays } from "date-fns";
import { toast } from "sonner";
import { getLocalTimeZone, today, startOfWeek as ariaStartOfWeek, endOfWeek as ariaEndOfWeek, startOfMonth as ariaStartOfMonth, endOfMonth as ariaEndOfMonth } from "@internationalized/date";

// Helper to download blob
const downloadBlob = (blob, filename) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
};

// ... existing code ...

const CustomReports = () => {
    const { user } = useSelector((state) => state.user);
    const [reportType, setReportType] = useState("daily-scheduling");
    const [dateRangeType, setDateRangeType] = useState("custom");
    const [customRange, setCustomRange] = useState({
        start: today(getLocalTimeZone()),
        end: today(getLocalTimeZone()).add({ weeks: 1 })
    });
    const [isLoading, setIsLoading] = useState(false);

    // Calculate actual date range based on selection
    const getEffectiveRange = () => {
        const now = new Date();
        // Return ISO strings for backend

        // Note: For now, assuming customRange state holds the values for all types or we calculate on fly
        // Simpler: use the DateRangePicker value which we control

        return {
            startDate: customRange.start.toString(),
            endDate: customRange.end.toString()
        };
    };

    const handleGenerate = async () => {
        try {
            setIsLoading(true);
            const { startDate, endDate } = getEffectiveRange();
            const query = new URLSearchParams({ startDate, endDate }).toString();

            // Use token from Redux store
            const token = user?.token;

            if (!token) {
                toast.error("Authentication token not found. Please log in again.");
                return;
            }

            const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}${scopeReportEndpoint(`/report/custom/daily-scheduling?${query}`)}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                // Try to get detailed error from JSON response
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.error || errorData.message || 'Failed to generate report';
                console.error("Backend error details:", errorData);
                throw new Error(errorMessage);
            }

            const blob = await response.blob();
            downloadBlob(blob, `Daily_Task_Summary_${startDate}_${endDate}.xlsx`);
            toast.success("Report generated successfully");
        } catch (error) {
            console.error(error);
            toast.error(error.message || "Failed to generate report");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <Card>
                <CardBody className="p-6">
                    <div className="flex items-center gap-4 mb-6">
                        <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
                            <FileSpreadsheet className="w-6 h-6 text-green-600 dark:text-green-400" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold">Custom Excel Reports</h2>
                            <p className="text-sm text-gray-500">Generate detailed Excel reports with custom date ranges</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {/* Report Type Selection */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Report Type</label>
                            <Select
                                labelPlacement="outside"
                                placeholder="Select Report"
                                selectedKeys={[reportType]}
                                onChange={(e) => setReportType(e.target.value)}
                                disallowEmptySelection
                            >
                                <SelectItem key="daily-scheduling" value="daily-scheduling">
                                    Daily Task Summary Report
                                </SelectItem>
                            </Select>
                        </div>

                        {/* Date Range Selection */}
                        {/* Simplified for now: Always Show Range Picker, but maybe preset buttons? */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Date Range</label>
                            <DateRangePicker
                                label="Select duration"
                                value={customRange}
                                onChange={setCustomRange}
                                className="w-full"
                            />
                        </div>

                        {/* Action */}
                        <div className="flex items-end">
                            <Button
                                color="primary"
                                className="w-full"
                                startContent={<Download className="w-4 h-4" />}
                                isLoading={isLoading}
                                onPress={handleGenerate}
                            >
                                Generate Report
                            </Button>
                        </div>
                    </div>
                </CardBody>
            </Card>
        </div>
    );
};

export default CustomReports;
