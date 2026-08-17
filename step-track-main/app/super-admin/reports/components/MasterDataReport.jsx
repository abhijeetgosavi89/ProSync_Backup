"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";
import { Button } from "@heroui/button";
import { Select, SelectItem, Card, CardBody } from "@heroui/react";
import { FileSpreadsheet, Download } from "lucide-react";
import { addToast } from "@heroui/toast";

export default function MasterDataReport() {
    const [masterPeriod, setMasterPeriod] = useState("month");
    const [isLoading, setIsLoading] = useState(false);
    const user = useSelector((state) => state.user.user);

    // Check permissions (Admin only)
    const isAdmin = user?.userRole === "admin" || user?.userRole === "Super" || user?.userRole === "Super Developer";

    const handleExportMasterExcel = async () => {
        setIsLoading(true);
        try {
            const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
            const normalizedUrl = baseUrl?.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;

            const response = await axios.get(`${normalizedUrl}/report/download-master?period=${masterPeriod}`, {
                headers: { Authorization: `Bearer ${user.token}` },
                responseType: 'blob'
            });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Master_Report_${masterPeriod}_${new Date().toISOString().split('T')[0]}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();

            addToast({
                title: "Success",
                description: `Master Data Report (${masterPeriod}) downloaded successfully!`,
                color: "success",
            });

        } catch (error) {
            console.error("Error exporting Excel:", error);
            addToast({
                title: "Export Failed",
                description: "Could not download Master Data report.",
                color: "danger",
            });
        } finally {
            setIsLoading(false);
        }
    };

    if (!isAdmin) {
        return (
            <div className="flex flex-col items-center justify-center h-64 text-gray-500">
                <p>Access Denied. Only admins can view Master Data.</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 w-full">
            <Card className="w-full">
                <CardBody className="p-6">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-6">
                        <div>
                            <h2 className="text-xl font-bold flex items-center gap-2 mb-2">
                                <FileSpreadsheet className="text-green-600" />
                                Master Data Export
                            </h2>
                            <p className="text-gray-500 dark:text-gray-400">
                                Download comprehensive system data including tasks, employees, and project details in Excel format.
                            </p>
                        </div>

                        <div className="flex items-center gap-4 bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border border-gray-100 dark:border-gray-700">
                            <Select
                                label="Select Period"
                                placeholder="Choose duration"
                                selectedKeys={[masterPeriod]}
                                onSelectionChange={(keys) => setMasterPeriod(Array.from(keys)[0])}
                                className="w-48"
                                size="sm"
                                variant="flat"
                            >
                                <SelectItem key="day" value="day">Day</SelectItem>
                                <SelectItem key="week" value="week">Week</SelectItem>
                                <SelectItem key="month" value="month">Month</SelectItem>
                                <SelectItem key="quarter" value="quarter">Quarter</SelectItem>
                                <SelectItem key="all" value="all">All Time</SelectItem>
                            </Select>

                            <Button
                                color="success"
                                className="text-white font-medium"
                                endContent={<Download size={18} />}
                                isLoading={isLoading}
                                onPress={handleExportMasterExcel}
                            >
                                Download Excel
                            </Button>
                        </div>
                    </div>
                </CardBody>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900/20">
                    <h3 className="font-semibold text-blue-700 dark:text-blue-400 mb-1">Comprehensive Data</h3>
                    <p className="text-sm text-blue-600/80 dark:text-blue-400/80">
                        Includes detailed records of tasks, project assignments, and employee work logs.
                    </p>
                </div>
                <div className="p-4 bg-green-50 dark:bg-green-900/10 rounded-lg border border-green-100 dark:border-green-900/20">
                    <h3 className="font-semibold text-green-700 dark:text-green-400 mb-1">Analysis Ready</h3>
                    <p className="text-sm text-green-600/80 dark:text-green-400/80">
                        Formatted specifically for pivot tables and advanced data analysis in Excel.
                    </p>
                </div>
                <div className="p-4 bg-purple-50 dark:bg-purple-900/10 rounded-lg border border-purple-100 dark:border-purple-900/20">
                    <h3 className="font-semibold text-purple-700 dark:text-purple-400 mb-1">Historical Records</h3>
                    <p className="text-sm text-purple-600/80 dark:text-purple-400/80">
                        Access past data by selecting different time periods or "All Time".
                    </p>
                </div>
            </div>
        </div>
    );
}
