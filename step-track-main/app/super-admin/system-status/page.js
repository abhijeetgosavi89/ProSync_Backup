"use client";
import React, { useState, useEffect, useRef } from "react";
import { PostCall } from "@/app/assets/apicall";
import { 
  Button, 
  Card, 
  CardBody, 
  Input, 
  Chip
} from "@heroui/react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import {
  Shield,
  Activity,
  RefreshCw,
  Power,
  Terminal,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  MonitorSpeaker,
  Cpu,
  Network,
  Users,
  HardDrive
} from "lucide-react";

// Import tab components
import SystemOverview from "./components/SystemOverview";
import PerformanceTab from "./components/PerformanceTab";
import ProcessesTab from "./components/ProcessesTab";
import NetworkTab from "./components/NetworkTab";
import UsersTab from "./components/UsersTab";
import StorageTab from "./components/StorageTab";

export default function SystemUsageReport() {
  // 🔐 Security State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authAttempts, setAuthAttempts] = useState(0);
  const [isBlocked, setIsBlocked] = useState(false);

  // 📊 System Data State
  const [systemData, setSystemData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(30000);
  const [activeTab, setActiveTab] = useState("overview");

  // 🔄 Real-time updates
  const intervalRef = useRef(null);
  const user = useSelector((state) => state.user.user);

  // 🔐 Constants
  const SYSTEM_PASSWORD = "AA@123";
  const MAX_AUTH_ATTEMPTS = 3;
  const BLOCK_DURATION = 300000; // 5 minutes

  useEffect(() => {
    // Check if user is blocked
    const blockTime = localStorage.getItem('systemAuthBlocked');
    if (blockTime && Date.now() - parseInt(blockTime) < BLOCK_DURATION) {
      setIsBlocked(true);
      setTimeout(() => {
        setIsBlocked(false);
        localStorage.removeItem('systemAuthBlocked');
        setAuthAttempts(0);
      }, BLOCK_DURATION - (Date.now() - parseInt(blockTime)));
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated && autoRefresh) {
      fetchSystemData();
      intervalRef.current = setInterval(fetchSystemData, refreshInterval);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isAuthenticated, autoRefresh, refreshInterval]);

  // 🔐 Authentication Handler
  const handleAuthentication = () => {
    if (isBlocked) {
      addToast({
        title: "Access Blocked",
        description: "Too many failed attempts. Please try again later.",
        color: "danger",
      });
      return;
    }

    if (password === SYSTEM_PASSWORD) {
      setIsAuthenticated(true);
      setAuthAttempts(0);
      setPassword("");
      addToast({
        title: "Access Granted",
        description: "Welcome to System Monitoring Dashboard",
        color: "success",
      });
    } else {
      const newAttempts = authAttempts + 1;
      setAuthAttempts(newAttempts);
      setPassword("");
      
      if (newAttempts >= MAX_AUTH_ATTEMPTS) {
        setIsBlocked(true);
        localStorage.setItem('systemAuthBlocked', Date.now().toString());
        addToast({
          title: "Access Blocked",
          description: `Too many failed attempts. Access blocked for 5 minutes.`,
          color: "danger",
        });
      } else {
        addToast({
          title: "Access Denied",
          description: `Incorrect password. ${MAX_AUTH_ATTEMPTS - newAttempts} attempts remaining.`,
          color: "danger",
        });
      }
    }
  };

  // 📊 Fetch System Data - FIXED DATA EXTRACTION
  const fetchSystemData = async () => {
    if (!isAuthenticated) return;
    
    setIsLoading(true);
    try {
      
      const res = await PostCall("system/usage-report", {
        includeProcesses: true,
        includeNetwork: true,
        includePorts: true,
        includeUsers: true,
      }, user.token);
      
      
      if (res.status === 200 && res.data) {
        // ✅ FIXED: Extract the actual data from the nested structure
        const extractedData = res.data.data || res.data;
        
        
        setSystemData(extractedData);
        setLastUpdate(new Date());
        
        addToast({
          title: "Data Updated",
          description: "System data refreshed successfully",
          color: "success",
        });
      } else {
        throw new Error(`API returned status: ${res.status}`);
      }
    } catch (error) {
      console.log("❌ System monitoring error:", error);
      addToast({
        title: "Monitoring Error",
        description: `Failed to fetch system data: ${error.message}`,
        color: "danger",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // 🔐 Authentication Screen
  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center min-h-[600px] bg-gradient-to-br from-red-50 to-red-100 dark:from-red-950 dark:to-red-900">
        <Card className="w-full max-w-md shadow-2xl border-2 border-red-200 dark:border-red-800">
          <CardBody className="p-8">
            <div className="text-center mb-6">
              <Shield className="mx-auto h-16 w-16 text-red-600 mb-4" />
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
                🔐 Secure System Access
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                High-level security clearance required
              </p>
            </div>

            {isBlocked ? (
              <div className="text-center p-4 bg-red-100 dark:bg-red-900/30 rounded-lg">
                <Lock className="mx-auto h-8 w-8 text-red-600 mb-2" />
                <p className="text-red-600 dark:text-red-400 font-medium">
                  Access Temporarily Blocked
                </p>
                <p className="text-xs text-red-500 mt-1">
                  Too many failed attempts. Please wait 5 minutes.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <Input
                  type={showPassword ? "text" : "password"}
                  label="System Password"
                  placeholder="Enter secure password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAuthentication()}
                  startContent={<Lock className="h-4 w-4 text-gray-400" />}
                  endContent={
                    <button onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? <EyeOff className="h-4 w-4 text-gray-400" /> : <Eye className="h-4 w-4 text-gray-400" />}
                    </button>
                  }
                  isInvalid={authAttempts > 0}
                  errorMessage={authAttempts > 0 ? `Invalid password (${MAX_AUTH_ATTEMPTS - authAttempts} attempts left)` : ''}
                />

                <Button
                  color="danger"
                  className="w-full"
                  onClick={handleAuthentication}
                  startContent={<Unlock className="h-4 w-4" />}
                  isDisabled={!password.trim()}
                >
                  Authenticate Access
                </Button>

                <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                  <p className="text-xs text-amber-700 dark:text-amber-300 text-center">
                    ⚠️ This module provides system-level access and control
                  </p>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    );
  }

  // 📊 Tab Configuration - FIXED DATA PASSING
  const tabs = [
    { 
      key: 'overview', 
      label: 'System Overview', 
      icon: <MonitorSpeaker className="h-4 w-4" />, 
      component: <SystemOverview systemData={systemData} isLoading={isLoading} /> 
    },
    { 
      key: 'performance', 
      label: 'Performance', 
      icon: <Cpu className="h-4 w-4" />, 
      component: <PerformanceTab systemData={systemData} isLoading={isLoading} /> 
    },
    { 
      key: 'processes', 
      label: 'Processes & PM2', 
      icon: <Terminal className="h-4 w-4" />, 
      component: <ProcessesTab systemData={systemData} isLoading={isLoading} fetchSystemData={fetchSystemData} /> 
    },
    { 
      key: 'network', 
      label: 'Network & Ports', 
      icon: <Network className="h-4 w-4" />, 
      component: <NetworkTab systemData={systemData} isLoading={isLoading} /> 
    },
    { 
      key: 'users', 
      label: 'Active Users', 
      icon: <Users className="h-4 w-4" />, 
      component: <UsersTab systemData={systemData} isLoading={isLoading} /> 
    },
    { 
      key: 'storage', 
      label: 'Storage', 
      icon: <HardDrive className="h-4 w-4" />, 
      component: <StorageTab systemData={systemData} isLoading={isLoading} /> 
    },
  ];

  const getCurrentTab = () => {
    return tabs.find(tab => tab.key === activeTab);
  };

  // 🐛 Debug Panel (Remove in production)
  const DebugPanel = () => (
    <Card className="mb-4 border-2 border-blue-200">
      <CardBody className="p-4">
        <h3 className="font-bold text-blue-600 mb-2">🐛 Debug Information</h3>
        <div className="text-xs space-y-1">
          <div>✅ Authenticated: {isAuthenticated ? 'Yes' : 'No'}</div>
          <div>📊 System Data: {systemData ? 'Loaded' : 'Not Loaded'}</div>
          <div>🔄 Loading: {isLoading ? 'Yes' : 'No'}</div>
          <div>📅 Last Update: {lastUpdate?.toLocaleTimeString() || 'Never'}</div>
          <div>🎯 Active Tab: {activeTab}</div>
          {systemData && (
            <div className="mt-2">
              <div>🖥️ CPU Usage: {systemData.system?.cpu?.usage?.toFixed(1)}%</div>
              <div>💾 Memory Usage: {systemData.system?.memory?.percentage?.toFixed(1)}%</div>
              <div>🔗 Network Status: {systemData.network?.status}</div>
              <div>👥 Active Users: {systemData.users?.count}</div>
              <div>⚡ Processes: {systemData.processes?.count}</div>
              <div>🔌 Open Ports: {systemData.ports?.count}</div>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );

  return (
    <div className="flex flex-col p-4 gap-4 w-full min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* 🔒 Security Header */}
      <div className="bg-gradient-to-r from-red-600 to-red-800 p-6 rounded-lg shadow-lg text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8" />
            <div>
              <h1 className="text-2xl font-bold">🔐 System Control Center</h1>
              <p className="text-red-100 text-sm">
                Authenticated as: {user?.firstName} • Last Update: {lastUpdate?.toLocaleTimeString() || 'Never'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Chip 
              color="success" 
              variant="flat" 
              startContent={<Activity className="h-3 w-3" />}
            >
              Live Monitoring
            </Chip>
            <Button
              size="sm"
              variant="flat"
              onClick={() => setIsAuthenticated(false)}
              startContent={<Power className="h-4 w-4" />}
              className="bg-white/10 hover:bg-white/20 text-white"
            >
              Logout
            </Button>
          </div>
        </div>
      </div>

      {/* 🐛 Debug Panel - Remove in production */}
      <DebugPanel />

      {/* 🎛️ Control Panel */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-sm">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              color="primary"
              size="sm"
              onClick={fetchSystemData}
              isLoading={isLoading}
              startContent={<RefreshCw className="h-4 w-4" />}
            >
              Refresh Data
            </Button>
            
            <Button
              color={autoRefresh ? "success" : "default"}
              size="sm"
              variant={autoRefresh ? "solid" : "bordered"}
              onClick={() => setAutoRefresh(!autoRefresh)}
              startContent={<Activity className="h-4 w-4" />}
            >
              Auto Refresh: {autoRefresh ? 'ON' : 'OFF'}
            </Button>
          </div>
          
          {/* Data Status Indicator */}
          <div className="flex items-center gap-2">
            <Chip 
              size="sm"
              color={systemData ? "success" : "danger"}
              variant="dot"
            >
              {systemData ? `Data Loaded (${Object.keys(systemData || {}).length} modules)` : "No Data"}
            </Chip>
          </div>
        </div>
      </div>

      {/* 📱 Tab Navigation */}
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            variant={activeTab === tab.key ? "solid" : "bordered"}
            color="primary"
            size="sm"
            onClick={() => setActiveTab(tab.key)}
            startContent={tab.icon}
            className="whitespace-nowrap"
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* 📊 Tab Content */}
      <div className="flex-1">
        {systemData ? (
          getCurrentTab()?.component
        ) : (
          <Card>
            <CardBody className="p-8 text-center">
              <RefreshCw className="h-16 w-16 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                No System Data Available
              </h3>
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                Click the "Refresh Data" button to load system information
              </p>
              <Button color="primary" onClick={fetchSystemData} isLoading={isLoading}>
                Load System Data
              </Button>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
