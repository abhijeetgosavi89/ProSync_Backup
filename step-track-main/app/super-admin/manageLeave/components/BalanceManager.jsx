import React, { useState } from 'react';
import { Button, Card, CardBody, CardHeader, Progress } from "@heroui/react";
import { Download, Upload, AlertCircle, CheckCircle, FileSpreadsheet } from "lucide-react";
import * as XLSX from 'xlsx';
import { PostCall } from '@/app/assets/apicall';
import { useSelector } from 'react-redux';
import { addToast } from "@heroui/toast";

const BalanceManager = () => {
    const user = useSelector((state) => state.user.user);
    const [isLoading, setIsLoading] = useState(false);
    const [stats, setStats] = useState(null);
    const [error, setError] = useState(null);

    // 1. Export Current Balances
    const handleExport = async () => {
        try {
            setIsLoading(true);
            setError(null);
            // Fetch all users - reusing the endpoint used in Employee list
            // Note: We might need to implement pagination support if user count is huge, 
            // but for now relying on the same logic as Employee Export
            const response = await PostCall('/get-all-employees', { limit: 2000 }, user.token);

            if (response?.data?.users) {
                const exportData = response.data.users.map(emp => ({
                    "Employee ID": emp.empId || "N/A",
                    "Full Name": `${emp.firstName} ${emp.lastName}`,
                    "Email": emp.email,
                    "Current Casual Balance": emp.leaveBalance?.casual || 0,
                    "Current Sick Balance": emp.leaveBalance?.sick || 0,
                    // We add empty columns for new values to make it easy for user
                    "New Casual Balance": emp.leaveBalance?.casual || 0, // Default to current
                    "New Sick Balance": emp.leaveBalance?.sick || 0      // Default to current
                }));

                const ws = XLSX.utils.json_to_sheet(exportData);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "LeaveBalances");

                // Auto-width columns
                const wscols = [
                    { wch: 15 }, { wch: 25 }, { wch: 30 },
                    { wch: 20 }, { wch: 20 },
                    { wch: 20 }, { wch: 20 }
                ];
                ws['!cols'] = wscols;

                XLSX.writeFile(wb, `Leave_Balance_Sheet_${new Date().toISOString().split('T')[0]}.xlsx`);
                addToast({ title: "Success", description: "Balance sheet downloaded", color: "success" });
            } else {
                setError("Failed to fetch employee data for export.");
            }
        } catch (err) {
            console.error("Export error:", err);
            setError("An error occurred during export.");
        } finally {
            setIsLoading(false);
        }
    };

    // 2. Import & Update
    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!file.name.match(/\.(xlsx|xls|csv)$/)) {
            addToast({ title: "Error", description: "Please upload an Excel file", color: "danger" });
            return;
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
            const bstr = evt.target.result;
            const wb = XLSX.read(bstr, { type: 'binary' });
            const wsname = wb.SheetNames[0];
            const ws = wb.Sheets[wsname];
            const data = XLSX.utils.sheet_to_json(ws);
            processImport(data);
        };
        reader.readAsBinaryString(file);
        // Reset input
        e.target.value = null;
    };

    const processImport = async (data) => {
        try {
            setIsLoading(true);
            setError(null);
            setStats(null);

            // Map Excel columns to Backend expected format
            const payload = data.map(row => {
                // Attempt to find fields regardless of casing or slight name variations
                const email = row['Email'] || row['email'];
                // Look for 'New' columns first, fallback to 'Current' or direct names
                let casual = row['New Casual Balance'] ?? row['casual'] ?? row['Current Casual Balance'];
                let sick = row['New Sick Balance'] ?? row['sick'] ?? row['Current Sick Balance'];

                return {
                    email: email,
                    casual: casual,
                    sick: sick
                };
            }).filter(item => item.email); // Filter out empty rows

            if (payload.length === 0) {
                setError("No valid data found in file. Ensure 'Email' column exists.");
                setIsLoading(false);
                return;
            }

            console.log("Sending payload:", payload);

            const res = await PostCall('/leave/bulk-balance-update', { data: payload }, user.token);

            if (res.status === 200 && res.data.success) {
                setStats({
                    updated: res.data.count,
                    errors: res.data.errors?.length || 0
                });
                addToast({
                    title: "Success",
                    description: `Updated balances for ${res.data.count} employees`,
                    color: "success"
                });
                if (res.data.errors?.length > 0) {
                    // Optionally show errors in UI
                    console.warn("Import errors:", res.data.errors);
                }
            } else {
                setError("Bulk update failed. check console.");
            }

        } catch (err) {
            console.error("Import process error:", err);
            setError("Failed to process import.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader className="flex gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg text-primary">
                        <FileSpreadsheet />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold">Bulk Balance Management</h3>
                        <p className="text-small text-default-500">Export current balances, edit in Excel, and import to update.</p>
                    </div>
                </CardHeader>
                <CardBody>
                    <div className="flex flex-col md:flex-row gap-6 items-start">
                        {/* Step 1: Download */}
                        <div className="flex-1 p-4 border rounded-lg bg-default-50 w-full">
                            <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs">1</span>
                                Download Template
                            </h4>
                            <p className="text-sm text-default-500 mb-4">
                                Download the current balance sheet containing all employees and their current leave balances.
                            </p>
                            <Button
                                color="primary"
                                variant="flat"
                                startContent={<Download size={18} />}
                                onPress={handleExport}
                                isLoading={isLoading}
                            >
                                Export Balances
                            </Button>
                        </div>

                        {/* Step 2: Edit (Instruction) */}
                        <div className="flex-1 p-4 border rounded-lg bg-default-50 w-full">
                            <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs">2</span>
                                Edit File
                            </h4>
                            <p className="text-sm text-default-500 mb-4">
                                Open the downloaded file. Update the <strong>"New Casual Balance"</strong> and <strong>"New Sick Balance"</strong> columns as needed.
                            </p>
                            <div className="text-xs text-warning-600 bg-warning-50 p-2 rounded">
                                ⚠️ Do not change Email addresses.
                            </div>
                        </div>

                        {/* Step 3: Upload */}
                        <div className="flex-1 p-4 border rounded-lg bg-default-50 w-full">
                            <h4 className="font-semibold mb-2 flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs">3</span>
                                Upload & Update
                            </h4>
                            <p className="text-sm text-default-500 mb-4">
                                Upload the modified Excel file to apply changes. History logs will be generated for changes.
                            </p>
                            <div className="relative">
                                <input
                                    type="file"
                                    accept=".xlsx, .xls, .csv"
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    onChange={handleFileUpload}
                                    disabled={isLoading}
                                />
                                <Button
                                    color="success"
                                    className="w-full text-white"
                                    startContent={<Upload size={18} />}
                                    isLoading={isLoading}
                                >
                                    Import Updates
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Feedback Section */}
                    {(stats || error) && (
                        <div className="mt-6">
                            {error && (
                                <div className="p-4 bg-danger-50 text-danger-700 rounded-lg flex items-center gap-2">
                                    <AlertCircle size={20} />
                                    {error}
                                </div>
                            )}
                            {stats && (
                                <div className="p-4 bg-success-50 text-success-700 rounded-lg flex items-center gap-2">
                                    <CheckCircle size={20} />
                                    <div>
                                        <p className="font-semibold">Update Complete!</p>
                                        <p className="text-sm">Successfully updated balances for {stats.updated} employees.</p>
                                        {stats.errors > 0 && <p className="text-xs text-red-600">Failed to update {stats.errors} records (check IDs/Emails).</p>}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </CardBody>
            </Card>

            {/* Optional: Recent Imports History Table could go here */}
        </div>
    );
};

export default BalanceManager;
