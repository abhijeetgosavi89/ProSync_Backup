"use client";
import React, { useState, useEffect } from "react";
import { scopeReportEndpoint } from "@/app/assets/apicall";
import { Card, CardBody, Button, Select, SelectItem, DateRangePicker, Chip, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell, Checkbox } from "@heroui/react";
import { Download, LayoutDashboard, FileSpreadsheet, PieChart, TrendingUp, Users, Calendar, RefreshCw } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, AreaChart, Area, ComposedChart, Cell } from "recharts";
import moment from "moment";
import { useSelector } from "react-redux";
import { PostCall } from "../../../assets/apicall";
import { today, getLocalTimeZone } from "@internationalized/date";

const COLORS = ["#2563EB", "#059669", "#D97706", "#DC2626", "#6366F1", "#7C3AED", "#EC4899", "#8B5CF6"];

export default function TaskExtractionReport() {
    const { user } = useSelector(state => state.user);
    const token = user?.token;

    const [loading, setLoading] = useState(false);
    const [clientsLoading, setClientsLoading] = useState(false);
    const [deptsLoading, setDeptsLoading] = useState(false);
    const [data, setData] = useState(null);
    const [clients, setClients] = useState([]);
    const [departments, setDepartments] = useState([]);
    
    // Filter States
    const [selectedClientIds, setSelectedClientIds] = useState(new Set(["all"]));
    const [selectedDeptId, setSelectedDeptId] = useState("all");
    const [dateRange, setDateRange] = useState({
        start: today(getLocalTimeZone()).subtract({ months: 1 }),
        end: today(getLocalTimeZone())
    });

    const [includeSheets, setIncludeSheets] = useState({
        insights: false,
        clientSummary: false,
        leaveAnalysis: false,
        rawTaskData: false,
        employeeHours: false,
        qcErrors: false,
        scheduleTimelines: false
    });

    // Fetch Clients & Departments on Mount
    useEffect(() => {
        const fetchData = async () => {
            if (!token) return;
            setClientsLoading(true);
            setDeptsLoading(true);
            try {
                const [clientRes, deptRes] = await Promise.all([
                    PostCall("client/get-all-clients-v2", { limit: 1000, page: 1 }, token),
                    PostCall("department/get-all", {}, token).catch(() => ({ data: { departments: [] } }))
                ]);
                
                if (clientRes.data?.clients) setClients(clientRes.data.clients);
                
                // If the new endpoint isn't ready or fails, fallback to empty or handle it
                if (deptRes.data?.departments) setDepartments(deptRes.data.departments);
            } catch (err) { console.error("Failed to fetch filters:", err); }
            finally { 
                setClientsLoading(false); 
                setDeptsLoading(false);
            }
        };
        fetchData();
    }, [token]);

    const getDates = () => ({
        startDate: dateRange.start.toString(),
        endDate: dateRange.end.toString()
    });

    // Process data for the Utilization Chart
    const utilizationData = React.useMemo(() => {
        if (!data?.dailyMatrix) return [];
        return data.dailyMatrix.map(dm => {
            const target = dm.active * 9;
            const actual = +(Object.values(dm.clients).reduce((acc, curr) => acc + (curr?.total || 0), 0) + (dm.training?.reduce((a,c)=>a+(c?.hours || 0),0)||0)).toFixed(1);
            return {
                date: dm.date,
                day: dm.day,
                target,
                actual,
                leaves: dm.leaves * 9 // Leave hours equivalent
            };
        });
    }, [data]);

    const fetchPreview = async () => {
        if (!token) return;
        setLoading(true);
        try {
            const { startDate, endDate } = getDates();
            const clientIdsArray = Array.from(selectedClientIds);
            const res = await PostCall("report/preview-advanced-tasks", { 
                startDate, 
                endDate,
                clientIds: clientIdsArray.includes("all") ? [] : clientIdsArray,
                departmentId: selectedDeptId === "all" ? null : selectedDeptId
            }, token);
            
            // Check for success and wrap appropriately
            const result = res.data?.success ? res.data.data : res.data;
            setData(result);
        } catch (err) { 
            console.error("Preview failed:", err); 
            setData(null);
        }
        finally { setLoading(false); }
    };

    const downloadExcel = async () => {
        if (!token) return;
        try {
            const { startDate, endDate } = getDates();
            const clientIdsArray = Array.from(selectedClientIds);
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}${scopeReportEndpoint("/report/download-advanced-tasks")}`, {
                method: "POST",
                headers: { 
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ 
                    startDate, 
                    endDate,
                    clientIds: clientIdsArray.includes("all") ? [] : clientIdsArray,
                    departmentId: selectedDeptId === "all" ? null : selectedDeptId,
                    includeInsights: includeSheets.insights,
                    includeClientSummary: includeSheets.clientSummary,
                    includeLeaveAnalysis: includeSheets.leaveAnalysis,
                    includeRawTaskData: includeSheets.rawTaskData,
                    includeEmployeeHours: includeSheets.employeeHours,
                    includeQcErrorReports: includeSheets.qcErrors,
                    includeScheduleTimelines: includeSheets.scheduleTimelines
                }),
            });
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Task_Extraction_${startDate}_to_${endDate}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
        } catch (err) { console.error("Download failed:", err); }
    };

    return (
        <div className="space-y-6">
            {/* Filter Section */}
            <Card className="border-none shadow-sm bg-content1/50 backdrop-blur-md">
                <CardBody className="p-6">
                    <div className="flex flex-col md:flex-row gap-4 items-end">
                        <div className="flex-[1.5] w-full space-y-2">
                            <label className="text-xs font-bold text-default-500 uppercase tracking-wider flex items-center gap-2">
                                <Calendar size={14} /> Date Range
                            </label>
                            <DateRangePicker 
                                variant="flat"
                                value={dateRange}
                                onChange={setDateRange}
                                className="w-full"
                            />
                        </div>

                        <div className="flex-1 w-full space-y-2">
                            <label className="text-xs font-bold text-default-500 uppercase tracking-wider flex items-center gap-2">
                                <Users size={14} /> Clients
                            </label>
                            <Select
                                selectionMode="multiple"
                                placeholder="All Clients"
                                selectedKeys={selectedClientIds}
                                onSelectionChange={setSelectedClientIds}
                                isLoading={clientsLoading}
                                variant="flat"
                            >
                                <SelectItem key="all" textValue="All Clients">All Clients</SelectItem>
                                {clients.map(c => (
                                    <SelectItem key={c._id} textValue={c.name}>{c.name}</SelectItem>
                                ))}
                            </Select>
                        </div>

                        <div className="flex-1 w-full space-y-2">
                            <label className="text-xs font-bold text-default-500 uppercase tracking-wider flex items-center gap-2">
                                <LayoutDashboard size={14} /> Department
                            </label>
                            <Select
                                placeholder="All Departments"
                                selectedKeys={selectedDeptId ? [selectedDeptId] : []}
                                onChange={(e) => setSelectedDeptId(e.target.value)}
                                isLoading={deptsLoading}
                                variant="flat"
                            >
                                <SelectItem key="all" textValue="All Departments">All Departments</SelectItem>
                                {departments.map(d => (
                                    <SelectItem key={d._id} textValue={d.name}>{d.name}</SelectItem>
                                ))}
                            </Select>
                        </div>

                        <div className="flex gap-2">
                            <Button 
                                color="primary" 
                                variant="shadow" 
                                onPress={fetchPreview} 
                                isLoading={loading} 
                                className="px-6"
                                startContent={!loading && <RefreshCw size={18} />}
                            >
                                {data ? "Update" : "Generate"}
                            </Button>
                            {data && (
                                <Button 
                                    color="success" 
                                    variant="flat" 
                                    onPress={downloadExcel}
                                    isIconOnly
                                >
                                    <Download size={20} />
                                </Button>
                            )}
                        </div>
                    </div>
                    
                    <div className="mt-4 pt-4 border-t border-divider">
                        <p className="text-xs font-bold text-default-500 uppercase tracking-wider mb-3">
                            Additional Sheets to Include (Checked to Include)
                        </p>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
                            <Checkbox 
                                isSelected={includeSheets.insights} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, insights: val }))}
                                color="primary"
                                size="sm"
                            >
                                Insights Dashboard
                            </Checkbox>
                            <Checkbox 
                                isSelected={includeSheets.clientSummary} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, clientSummary: val }))}
                                color="primary"
                                size="sm"
                            >
                                Client Summary
                            </Checkbox>
                            <Checkbox 
                                isSelected={includeSheets.leaveAnalysis} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, leaveAnalysis: val }))}
                                color="primary"
                                size="sm"
                            >
                                Leave Analysis
                            </Checkbox>
                            <Checkbox 
                                isSelected={includeSheets.rawTaskData} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, rawTaskData: val }))}
                                color="primary"
                                size="sm"
                            >
                                Raw Task Data
                            </Checkbox>
                            <Checkbox 
                                isSelected={includeSheets.employeeHours} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, employeeHours: val }))}
                                color="primary"
                                size="sm"
                            >
                                Employee Hours
                            </Checkbox>
                            <Checkbox 
                                isSelected={includeSheets.qcErrors} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, qcErrors: val }))}
                                color="primary"
                                size="sm"
                            >
                                QC Error Reports
                            </Checkbox>
                            <Checkbox 
                                isSelected={includeSheets.scheduleTimelines} 
                                onValueChange={(val) => setIncludeSheets(prev => ({ ...prev, scheduleTimelines: val }))}
                                color="primary"
                                size="sm"
                            >
                                Schedule Timelines
                            </Checkbox>
                        </div>
                    </div>
                </CardBody>
            </Card>

            {!data || !data.kpi ? (
                <div className="flex flex-col items-center py-20 gap-4 opacity-50">
                    <LayoutDashboard size={64} strokeWidth={1} />
                    <p className="text-default-500 text-center max-w-xs">
                        Configure your filters and click generate to view the production analytics preview.
                    </p>
                </div>
            ) : (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {/* Header Info */}
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-primary/10 rounded-lg text-primary"><FileSpreadsheet size={24} /></div>
                            <div>
                                <h2 className="text-2xl font-bold">Production Analytics</h2>
                                <p className="text-default-500 text-sm">
                                    Period: {moment(dateRange.start.toString()).format("MMM DD")} to {moment(dateRange.end.toString()).format("MMM DD, YYYY")}
                                </p>
                            </div>
                        </div>
                        <Button color="success" variant="shadow" startContent={<Download size={18} />} onPress={downloadExcel}>
                            Download Excel Report
                        </Button>
                    </div>

                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                            { label: "Active Tasks", val: data.kpi.totalTasks, icon: LayoutDashboard, color: "primary" },
                            { label: "Productive Hours", val: `${data.kpi.totalHours}h`, icon: TrendingUp, color: "success" },
                            { label: "Completion Rate", val: `${data.kpi.completionRate}%`, icon: PieChart, color: "warning" },
                            { label: "QC Errors", val: data.kpi.errors, icon: Users, color: "danger" }
                        ].map((k, i) => (
                            <Card key={i} className="border-none shadow-sm">
                                <CardBody className="flex flex-row items-center gap-4 p-4">
                                    <div className={`p-3 bg-${k.color}/10 text-${k.color} rounded-xl`}><k.icon size={24} /></div>
                                    <div>
                                        <p className="text-xs text-default-500 uppercase font-bold tracking-wider">{k.label}</p>
                                        <p className="text-2xl font-black">{k.val}</p>
                                    </div>
                                </CardBody>
                            </Card>
                        ))}
                    </div>

                    {/* Charts Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Production Matrix */}
                        <Card className="border-none shadow-sm overflow-hidden">
                            <div className="bg-primary/5 p-4 border-b border-default-100 flex items-center justify-between">
                                <h3 className="font-bold flex items-center gap-2"><TrendingUp size={16}/> Client Production Deep-Dive</h3>
                                <div className="flex gap-2">
                                    <Chip size="sm" variant="flat" color="primary">Drafting</Chip>
                                    <Chip size="sm" variant="flat" color="success">QC</Chip>
                                </div>
                            </div>
                            <CardBody className="h-[400px] p-6">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={data.clientSummary}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10}} height={50} interval={0} angle={-15} textAnchor="end" />
                                        <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                                        <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                                        <Tooltip 
                                            contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                                            cursor={{fill: '#F1F5F9'}}
                                        />
                                        <Bar yAxisId="left" dataKey="drafting" name="Drafting Hours" fill="#2563EB" radius={[4, 4, 0, 0]} barSize={30} />
                                        <Bar yAxisId="left" dataKey="qc" name="QC Hours" fill="#059669" radius={[4, 4, 0, 0]} barSize={30} />
                                        <Line yAxisId="right" type="monotone" dataKey="tasks" name="Active Tasks" stroke="#D97706" strokeWidth={3} dot={{r: 4, fill: '#D97706'}} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </CardBody>
                        </Card>

                        {/* Availability Trend */}
                        <Card className="border-none shadow-sm overflow-hidden">
                            <div className="bg-success/5 p-4 border-b border-default-100 flex items-center justify-between">
                                <h3 className="font-bold flex items-center gap-2"><Users size={16}/> Workforce Availability Trend</h3>
                                <Chip size="sm" variant="flat" color="success">Active Presence</Chip>
                            </div>
                            <CardBody className="h-[400px] p-6">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={data.dailyMatrix}>
                                        <defs>
                                            <linearGradient id="colorActive" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#059669" stopOpacity={0.1}/>
                                                <stop offset="95%" stopColor="#059669" stopOpacity={0}/>
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 10}} tickFormatter={v => moment(v).format("DD MMM")} />
                                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                                        <Tooltip 
                                            contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                                            labelFormatter={v => moment(v).format("dddd, MMM DD, YYYY")}
                                        />
                                        <Area type="monotone" dataKey="active" name="Active Presence" stroke="#059669" strokeWidth={3} fillOpacity={1} fill="url(#colorActive)" />
                                        <Line type="monotone" dataKey="leaves" name="On Leave" stroke="#DC2626" strokeDasharray="5 5" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </CardBody>
                        </Card>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Utilization vs Target Trend */}
                        <Card className="border-none shadow-sm overflow-hidden">
                            <div className="bg-warning/5 p-4 border-b border-default-100 flex items-center justify-between">
                                <div>
                                    <h3 className="font-bold flex items-center gap-2"><TrendingUp size={16}/> Workforce Utilization vs Target</h3>
                                    <p className="text-xs text-default-500">Comparing actual logged hours against 9hr/active employee target</p>
                                </div>
                                <Chip size="sm" variant="flat" color="warning">Target: 9hrs/day</Chip>
                            </div>
                            <CardBody className="h-[350px] p-6">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={utilizationData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 10}} tickFormatter={v => moment(v).format("DD MMM")} />
                                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                                        <Tooltip 
                                            contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                                            labelFormatter={v => moment(v).format("dddd, MMM DD, YYYY")}
                                        />
                                        <Legend />
                                        <Bar dataKey="actual" name="Actual Work Hours" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={40} />
                                        <Bar dataKey="leaves" name="Leave Hours" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={40} stackId="a" />
                                        <Line type="stepAfter" dataKey="target" name="Target Hours (Active * 9)" stroke="#EF4444" strokeWidth={3} strokeDasharray="5 5" dot={false} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </CardBody>
                        </Card>

                        {/* Effort Distribution */}
                        <Card className="border-none shadow-sm overflow-hidden">
                            <div className="bg-secondary/5 p-4 border-b border-default-100 flex items-center justify-between">
                                <h3 className="font-bold flex items-center gap-2"><PieChart size={16}/> Effort Distribution Breakdown</h3>
                                <Chip size="sm" variant="flat" color="secondary">Total Hours</Chip>
                            </div>
                            <CardBody className="h-[350px] p-6">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={Object.entries(data.hours || {}).map(([name, value]) => ({ name: name.toUpperCase(), value })).filter(d => d.value > 0)}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10}} />
                                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                                        <Tooltip 
                                            contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                                            cursor={{fill: '#F1F5F9'}}
                                        />
                                        <Bar dataKey="value" name="Hours Logged" radius={[4, 4, 0, 0]} barSize={50}>
                                            {Object.entries(data.hours || {}).map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </CardBody>
                        </Card>
                    </div>
                    <Card className="border-none shadow-sm overflow-hidden">
                        <CardBody className="p-0">
                            <div className="p-4 border-b border-default-100 flex items-center gap-2 bg-default-50/50">
                                <Calendar size={18} className="text-primary" />
                                <h3 className="font-bold text-sm">Daily Client Production Matrix</h3>
                            </div>
                            <div className="overflow-x-auto">
                                <Table aria-label="Daily matrix table" removeWrapper className="min-w-[1000px]">
                                    <TableHeader>
                                        <TableColumn>DATE</TableColumn>
                                        <TableColumn>ACTIVE</TableColumn>
                                        <TableColumn>LEAVES</TableColumn>
                                        {data.clientList.slice(0, 6).map(c => <TableColumn key={c}>{c.toUpperCase()}</TableColumn>)}
                                        <TableColumn align="center" className="bg-primary/5 text-primary font-bold">TOTAL HOURS</TableColumn>
                                    </TableHeader>
                                    <TableBody>
                                        {data.dailyMatrix.map((dm, i) => (
                                            <TableRow key={i} className="border-b border-default-100 last:border-0 hover:bg-default-50/30">
                                                <TableCell>
                                                    <div className="font-bold text-sm">{moment(dm.date).format("DD MMM")}</div>
                                                    <div className="text-[10px] text-default-400 uppercase">{dm.day}</div>
                                                </TableCell>
                                                <TableCell><Chip size="sm" variant="flat" color="success">{dm.active}</Chip></TableCell>
                                                <TableCell><Chip size="sm" variant="flat" color="warning">{dm.leaves}</Chip></TableCell>
                                                {data.clientList.slice(0, 6).map(c => (
                                                    <TableCell key={c}>
                                                        {dm.clients[c] ? (
                                                            <div className="space-y-1">
                                                                <div className="font-bold text-xs">{dm.clients[c].total}h</div>
                                                                <div className="text-[10px] flex gap-1 text-default-500">
                                                                    <span>A:{dm.clients[c].assigned}</span>
                                                                    <span className="text-success">D:{dm.clients[c].delivered}</span>
                                                                </div>
                                                            </div>
                                                        ) : <span className="text-default-200">-</span>}
                                                    </TableCell>
                                                ))}
                                                <TableCell className="bg-primary/5">
                                                    <div className="font-black text-center text-primary">
                                                        {+(Object.values(dm.clients).reduce((acc, curr) => acc + (curr?.total || 0), 0) + (dm.training?.reduce((a,c)=>a+(c?.hours || 0),0)||0)).toFixed(1)}h
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardBody>
                    </Card>
                </div>
            )}
        </div>
    );
}
