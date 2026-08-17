// components/ProcessesTab.jsx
"use client";
import React, { useState, useEffect } from "react";
import { 
  Card, 
  CardBody, 
  Table, 
  TableHeader, 
  TableColumn, 
  TableBody, 
  TableRow, 
  TableCell, 
  Button, 
  Chip, 
  Progress,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Input,
  Tabs,
  Tab,
  ScrollShadow,
  Textarea,
  Select,
  SelectItem
} from "@heroui/react";
import { 
  Terminal, 
  RefreshCw, 
  Power, 
  Play, 
  Square, 
  Search, 
  Filter, 
  FileText,
  Eye,
  Download,
  Trash2,
  X
} from "lucide-react";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";

export default function ProcessesTab({ systemData, isLoading, fetchSystemData }) {
  const [pm2Loading, setPm2Loading] = useState(false);
  const [processFilter, setProcessFilter] = useState("");
  const [selectedAction, setSelectedAction] = useState(null);
  const [pm2Processes, setPm2Processes] = useState([]);
  const [logs, setLogs] = useState("");
  const [selectedProcess, setSelectedProcess] = useState("");
  const [logType, setLogType] = useState("out");
  const [logLines, setLogLines] = useState(100);
  const [logsLoading, setLogsLoading] = useState(false);
  
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { 
    isOpen: isLogsOpen, 
    onOpen: onLogsOpen, 
    onClose: onLogsClose 
  } = useDisclosure();
  
  const user = useSelector((state) => state.user.user);

  // Fetch PM2 processes separately
  useEffect(() => {
    if (user?.token) {
      fetchPM2Processes();
      const interval = setInterval(fetchPM2Processes, 10000); // Refresh every 10 seconds
      return () => clearInterval(interval);
    }
  }, [user?.token]);

  const fetchPM2Processes = async () => {
  console.log("🔄 Fetching PM2 processes...");
  try {
    const res = await GetCall("system/pm2-processes",{}, user.token);
    console.log("📋 PM2 API Response:", res);
    
    // Fix the condition check - the API returns success in the data
    if (res && res.status === 200 && res.data) {
      console.log("✅ PM2 Processes found:", res.data.data.processes);
      setPm2Processes(res.data.data.processes || []);
    } else if (res && res.data && res.data.success && res.data.data) {
      // Alternative check if the response structure is different
      console.log("✅ PM2 Processes found (alt):", res.data.data.processes);
      setPm2Processes(res.data.data.processes || []);
    } else {
      console.log("⚠️ Invalid PM2 processes response:", res);
      setPm2Processes([]);
    }
  } catch (error) {
    console.log("❌ Failed to fetch PM2 processes:", error);
    setPm2Processes([]);
  }
};


  // Handle PM2 Actions with enhanced error handling
  const handlePM2Action = async (action, processName = null) => {
    setPm2Loading(true);
    try {
      const payload = {
        action: action,
        ...(processName && { processName })
      };

      const res = await PostCall("system/pm2-control", payload, user.token);

      if (res.success) {
        addToast({
          title: "PM2 Action Success",
          description: `${action} executed successfully${processName ? ` for ${processName}` : ''}`,
          color: "success",
        });
        
        // Refresh data after action
        setTimeout(() => {
          fetchPM2Processes();
          if (fetchSystemData) fetchSystemData();
        }, 2000);
      } else {
        throw new Error(res.message || 'Action failed');
      }
    } catch (error) {
      addToast({
        title: "PM2 Action Failed",
        description: error.message || `Failed to execute ${action}`,
        color: "danger",
      });
    } finally {
      setPm2Loading(false);
    }
  };

  // Enhanced Fetch PM2 Logs with fallback
const fetchLogs = async () => {
  if (!selectedProcess) {
    addToast({
      title: "No Process Selected",
      description: "Please select a process to view logs",
      color: "warning",
    });
    return;
  }

  setLogsLoading(true);
  try {
    console.log("🔄 Fetching logs for:", selectedProcess, "Type:", logType, "Lines:", logLines);
    
    const res = await PostCall("system/pm2-logs", {
      processName: selectedProcess,
      lines: logLines,
      type: logType
    }, user.token);

    console.log("📋 PM2 Logs Response:", res);

    // Handle the nested response structure
    if (res?.data?.success && res?.data?.data?.logs) {
      console.log("✅ Logs fetched successfully");
      setLogs(res.data.data.logs);
      onLogsOpen();
    } else if (res?.data?.logs) {
      // Alternative response structure
      console.log("✅ Logs fetched (alternative structure)");
      setLogs(res.data.logs);
      onLogsOpen();
    } else {
      console.warn("⚠️ No logs in response, trying alternative method");
      // Try alternative file-based method
      await fetchLogsAlternative();
    }
  } catch (error) {
    console.log("❌ Primary log fetch failed:", error);
    // Try alternative method
    await fetchLogsAlternative();
  } finally {
    setLogsLoading(false);
  }
};

  // Alternative log fetching method
  const fetchLogsAlternative = async () => {
    try {
      const res = await PostCall("system/pm2-log-files", {
        processName: selectedProcess,
        type: logType, // Note: using 'type' instead of 'logType' to match backend
        lines: logLines
      }, user.token);

      if (res.success && res.data) {
        setLogs(res.data.logs || "No logs available");
        onLogsOpen();
      } else {
        throw new Error(res.message || 'Failed to fetch logs');
      }
    } catch (altError) {
      console.log("Alternative log fetch failed:", altError);
      addToast({
        title: "Failed to Fetch Logs",
        description: altError.message || "Could not retrieve process logs",
        color: "danger",
      });
    }
  };

  // Clear PM2 Logs
  const clearLogs = async (processName) => {
    if (!processName) return;
    
    try {
      const res = await PostCall("system/pm2-flush", {
        processName: processName
      }, user.token);

      if (res.success) {
        addToast({
          title: "Logs Cleared",
          description: `Logs cleared successfully for ${processName}`,
          color: "success",
        });
        
        // If logs modal is open for this process, clear the display
        if (selectedProcess === processName && isLogsOpen) {
          setLogs("Logs have been cleared");
        }
      } else {
        throw new Error(res.message || 'Failed to clear logs');
      }
    } catch (error) {
      console.log("Clear logs error:", error);
      addToast({
        title: "Failed to Clear Logs",
        description: error.message || "Could not clear logs",
        color: "danger",
      });
    }
  };

  // Open logs modal and auto-fetch if process is selected
  const openLogsModal = (processName = null) => {
    if (processName) {
      setSelectedProcess(processName);
    }
    onLogsOpen();
    
    // Auto-fetch logs if process is selected
    if (processName || selectedProcess) {
      setTimeout(() => {
        fetchLogs();
      }, 100);
    }
  };

  // Confirm action modal
  const confirmAction = (action, processName = null) => {
    setSelectedAction({ action, processName });
    onOpen();
  };

  const executeConfirmedAction = () => {
    if (selectedAction) {
      handlePM2Action(selectedAction.action, selectedAction.processName);
      setSelectedAction(null);
      onClose();
    }
  };

  // Filter processes
  const filteredProcesses = systemData?.processes?.list?.filter(process =>
    process.name.toLowerCase().includes(processFilter.toLowerCase()) ||
    process.user.toLowerCase().includes(processFilter.toLowerCase()) ||
    process.pid.toString().includes(processFilter)
  ) || [];

  const getStatusColor = (status) => {
    switch (status) {
      case 'online': return 'success';
      case 'stopped': return 'danger';
      case 'stopping': return 'warning';
      case 'launching': return 'primary';
      case 'errored': return 'danger';
      default: return 'default';
    }
  };

  const getCpuColor = (cpu) => {
    if (cpu > 80) return 'danger';
    if (cpu > 50) return 'warning';
    if (cpu > 20) return 'primary';
    return 'success';
  };

  if (isLoading && !systemData) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading process data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Process Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900">
          <CardBody className="p-4 text-center">
            <Terminal className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-blue-600">
              {systemData?.processes?.count || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Total Processes</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900">
          <CardBody className="p-4 text-center">
            <Play className="h-8 w-8 text-green-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-green-600">
              {pm2Processes.filter(p => p.status === 'online').length || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">PM2 Online</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-red-100 dark:from-red-950 dark:to-red-900">
          <CardBody className="p-4 text-center">
            <Square className="h-8 w-8 text-red-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-red-600">
              {pm2Processes.filter(p => p.status !== 'online').length || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">PM2 Stopped</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900">
          <CardBody className="p-4 text-center">
            <RefreshCw className="h-8 w-8 text-purple-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-purple-600">
              {pm2Processes.reduce((total, p) => total + (p.restarts || 0), 0) || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Total Restarts</div>
          </CardBody>
        </Card>
      </div>

      {/* PM2 Processes */}
      <Card>
        <CardBody className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Terminal className="h-5 w-5" />
              PM2 Processes
            </h3>
            <div className="flex gap-2">
              <Button 
                size="sm" 
                color="primary" 
                variant="flat"
                onClick={() => openLogsModal()}
                startContent={<FileText className="h-4 w-4" />}
              >
                View Logs
              </Button>
              <Button 
                size="sm" 
                color="success" 
                isLoading={pm2Loading}
                onClick={() => confirmAction('restart')}
                startContent={<RefreshCw className="h-4 w-4" />}
              >
                Restart All
              </Button>
              <Button 
                size="sm" 
                color="warning" 
                isLoading={pm2Loading}
                onClick={() => confirmAction('reload')}
                startContent={<Power className="h-4 w-4" />}
              >
                Reload All
              </Button>
            </div>
          </div>
          
          {pm2Processes && pm2Processes.length > 0 ? (
            <Table aria-label="PM2 Processes Table">
              <TableHeader>
                <TableColumn>NAME</TableColumn>
                <TableColumn>STATUS</TableColumn>
                <TableColumn>CPU</TableColumn>
                <TableColumn>MEMORY</TableColumn>
                <TableColumn>RESTARTS</TableColumn>
                <TableColumn>UPTIME</TableColumn>
                <TableColumn>ACTIONS</TableColumn>
              </TableHeader>
              <TableBody>
                {pm2Processes.map((process, index) => (
                  <TableRow key={process.name || process.pm_id || `process-${index}`}>
                    <TableCell className="font-medium">{process.name || 'Unknown'}</TableCell>
                    <TableCell>
                      <Chip 
                        size="sm" 
                        color={getStatusColor(process.status)}
                        variant="flat"
                      >
                        {process.status || 'unknown'}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-mono">{process.cpu || 0}%</span>
                        <Progress 
                          value={process.cpu || 0} 
                          color={getCpuColor(process.cpu || 0)}
                          size="sm"
                          className="w-16"
                        />
                      </div>
                    </TableCell>
                    <TableCell>{process.memory || 0} MB</TableCell>
                    <TableCell>
                      <Chip size="sm" variant="bordered">
                        {process.restarts || 0}
                      </Chip>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{process.uptime || '0s'}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button 
                          size="sm" 
                          color="default" 
                          variant="flat"
                          onClick={() => openLogsModal(process.name)}
                          startContent={<Eye className="h-3 w-3" />}
                          isDisabled={!process.name}
                        >
                          Logs
                        </Button>
                        <Button 
                          size="sm" 
                          color="primary" 
                          variant="flat"
                          isLoading={pm2Loading}
                          onClick={() => confirmAction('restart', process.name)}
                          isDisabled={!process.name}
                        >
                          Restart
                        </Button>
                        <Button 
                          size="sm" 
                          color="danger" 
                          variant="flat"
                          isLoading={pm2Loading}
                          onClick={() => confirmAction('stop', process.name)}
                          isDisabled={!process.name}
                        >
                          Stop
                        </Button>
                        <Button 
                          size="sm" 
                          color="warning" 
                          variant="flat"
                          onClick={() => clearLogs(process.name)}
                          startContent={<Trash2 className="h-3 w-3" />}
                          isDisabled={!process.name}
                        >
                          Clear
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Terminal className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No PM2 processes found</p>
            </div>
          )}
        </CardBody>
      </Card>

      {/* System Processes */}
      <Card>
        <CardBody className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Filter className="h-5 w-5" />
              System Processes
            </h3>
            <Input
              size="sm"
              placeholder="Filter processes..."
              value={processFilter}
              onChange={(e) => setProcessFilter(e.target.value)}
              startContent={<Search className="h-4 w-4 text-gray-400" />}
              className="max-w-xs"
              aria-label="Filter system processes"
            />
          </div>
          
          <div className="max-h-96 overflow-y-auto">
            <Table aria-label="System Processes Table">
              <TableHeader>
                <TableColumn>PID</TableColumn>
                <TableColumn>NAME</TableColumn>
                <TableColumn>USER</TableColumn>
                <TableColumn>CPU %</TableColumn>
                <TableColumn>MEMORY %</TableColumn>
              </TableHeader>
              <TableBody>
                {filteredProcesses.slice(0, 20).map((process, index) => (
                  <TableRow key={`${process.pid}-${index}`}>
                    <TableCell className="font-mono">{process.pid}</TableCell>
                    <TableCell className="font-medium max-w-xs truncate" title={process.name}>
                      {process.name}
                    </TableCell>
                    <TableCell>
                      <Chip size="sm" variant="bordered">
                        {process.user}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-mono w-12">{process.cpu?.toFixed?.(1) || 0}%</span>
                        <Progress 
                          value={process.cpu || 0} 
                          color={getCpuColor(process.cpu || 0)}
                          size="sm"
                          className="w-20"
                        />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-mono w-12">{process.memory?.toFixed?.(1) || 0}%</span>
                        <Progress 
                          value={process.memory || 0} 
                          color={process.memory > 10 ? "danger" : process.memory > 5 ? "warning" : "success"}
                          size="sm"
                          className="w-20"
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          
          {filteredProcesses.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              <Search className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No processes match your filter</p>
            </div>
          )}
        </CardBody>
      </Card>

{/* Logs Modal */}
<Modal 
  isOpen={isLogsOpen} 
  onClose={onLogsClose} 
  size="full"
  scrollBehavior="inside"
  classNames={{
    base: "max-h-[95vh]",
    body: "p-0",
  }}
>
  <ModalContent>
    <ModalHeader className="flex flex-col gap-1 px-6 py-4 border-b border-divider">
      <div className="flex items-center gap-2">
        <Terminal className="h-5 w-5" />
        <span>PM2 Process Logs</span>
      </div>
    </ModalHeader>
    
    <ModalBody className="px-6 py-4">
      <div className="space-y-4">
        {/* Log Controls */}
        <div className="flex flex-wrap gap-4 items-end p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
          <Select
            label="Process"
            placeholder="Select a process"
            selectedKeys={selectedProcess ? [selectedProcess] : []}
            onSelectionChange={(keys) => setSelectedProcess(Array.from(keys)[0] || "")}
            className="min-w-[200px]"
            aria-label="Select PM2 process for logs"
            variant="bordered"
          >
            {pm2Processes.map((process) => (
              <SelectItem key={process.name} value={process.name}>
                {process.name}
              </SelectItem>
            ))}
          </Select>
          
          <Select
            label="Log Type"
            selectedKeys={[logType]}
            onSelectionChange={(keys) => setLogType(Array.from(keys)[0] || "out")}
            className="min-w-[150px]"
            aria-label="Select log type"
            variant="bordered"
          >
            <SelectItem key="out" value="out">Output Logs</SelectItem>
            <SelectItem key="err" value="err">Error Logs</SelectItem>
            <SelectItem key="all" value="all">All Logs</SelectItem>
          </Select>
          
          <Input
            type="number"
            label="Lines"
            value={logLines.toString()}
            onChange={(e) => setLogLines(Number(e.target.value))}
            className="min-w-[100px] max-w-[150px]"
            min={10}
            max={1000}
            variant="bordered"
          />
          
          <div className="flex gap-2">
            <Button 
              color="primary"
              onClick={fetchLogs}
              isLoading={logsLoading}
              startContent={<RefreshCw className="h-4 w-4" />}
              isDisabled={!selectedProcess}
              size="md"
            >
              Fetch Logs
            </Button>
            
            <Button 
              color="warning"
              variant="flat"
              onClick={() => clearLogs(selectedProcess)}
              startContent={<Trash2 className="h-4 w-4" />}
              isDisabled={!selectedProcess}
              size="md"
            >
              Clear Logs
            </Button>
          </div>
        </div>

        {/* Log Info Bar */}
        {selectedProcess && (
          <div className="flex justify-between items-center text-sm px-4 py-2 bg-blue-50 dark:bg-blue-950 rounded-lg">
            <div className="flex gap-4">
              <span><strong>Process:</strong> {selectedProcess}</span>
              <span><strong>Type:</strong> {logType}</span>
              <span><strong>Lines:</strong> {logLines}</span>
            </div>
            <div className="text-xs text-gray-500">
              Last updated: {logs ? new Date().toLocaleTimeString() : 'Never'}
            </div>
          </div>
        )}

        {/* Enhanced Logs Display */}
        <Card className="border">
          <CardBody className="p-0">
            <div className="relative">
              {/* Log Header */}
              <div className="flex justify-between items-center px-4 py-2 bg-gray-900 text-green-400 text-sm font-mono border-b border-gray-700">
                <span>$ pm2 logs {selectedProcess || 'process'} --lines {logLines} --{logType}</span>
                <div className="flex gap-2">
                  {logs && (
                    <Button
                      size="sm"
                      variant="flat"
                      color="success"
                      startContent={<Download className="h-3 w-3" />}
                      onClick={() => {
                        navigator.clipboard.writeText(logs);
                        addToast({
                          title: "Copied to Clipboard",
                          description: "Logs copied successfully",
                          color: "success",
                        });
                      }}
                    >
                      Copy
                    </Button>
                  )}
                </div>
              </div>

              {/* Logs Content */}
              <div className="relative bg-black min-h-[500px] max-h-[600px] overflow-auto">
                {logsLoading ? (
                  <div className="flex items-center justify-center h-48">
                    <div className="text-center text-green-400">
                      <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-2" />
                      <p className="font-mono text-sm">Fetching logs...</p>
                    </div>
                  </div>
                ) : logs ? (
                  <pre className="p-4 font-mono text-xs text-green-400 whitespace-pre-wrap leading-relaxed selection:bg-green-500 selection:text-black">
                    {logs}
                  </pre>
                ) : (
                  <div className="flex items-center justify-center h-48">
                    <div className="text-center text-green-400">
                      <Terminal className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p className="font-mono text-sm mb-2">
                        {selectedProcess 
                          ? `Ready to fetch logs for ${selectedProcess}` 
                          : 'Select a process to view logs'
                        }
                      </p>
                      {selectedProcess && (
                        <p className="font-mono text-xs opacity-70">
                          Click "Fetch Logs" to start
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </ModalBody>
    
    <ModalFooter className="px-6 py-4 border-t border-divider">
      <Button 
        variant="light" 
        onPress={onLogsClose}
        startContent={<X className="h-4 w-4" />}
      >
        Close
      </Button>
      
      {logs && (
        <Button 
          color="primary"
          variant="flat"
          onClick={() => {
            // Auto-refresh logs
            if (selectedProcess) {
              fetchLogs();
            }
          }}
          startContent={<RefreshCw className="h-4 w-4" />}
          isLoading={logsLoading}
        >
          Refresh
        </Button>
      )}
    </ModalFooter>
  </ModalContent>
</Modal>


      {/* Confirmation Modal */}
      <Modal isOpen={isOpen} onClose={onClose}>
        <ModalContent>
          <ModalHeader>Confirm Action</ModalHeader>
          <ModalBody>
            <p>
              Are you sure you want to <strong>{selectedAction?.action}</strong>
              {selectedAction?.processName ? ` the process "${selectedAction.processName}"` : ' all PM2 processes'}?
            </p>
            <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
              <p className="text-sm text-amber-700 dark:text-amber-300">
                ⚠️ This action will affect the running processes and may cause temporary downtime.
              </p>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose}>
              Cancel
            </Button>
            <Button 
              color="danger" 
              onPress={executeConfirmedAction}
              isLoading={pm2Loading}
            >
              Confirm {selectedAction?.action}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
