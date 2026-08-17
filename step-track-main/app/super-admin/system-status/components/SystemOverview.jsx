// components/SystemOverview.jsx
"use client";
import React from "react";
import { Card, CardBody, Progress, Chip, Divider } from "@heroui/react";
import { 
  Cpu, 
  MemoryStick, 
  HardDrive, 
  Network, 
  Server, 
  Users, 
  Shield, 
  Activity,
  Clock,
  Database
} from "lucide-react";

export default function SystemOverview({ systemData, isLoading }) {
  // Helper functions for safe data access and calculations
  const safeGet = (obj, path, defaultValue = 0) => {
    const keys = path.split('.');
    let current = obj;
    for (const key of keys) {
      if (current?.[key] === undefined || current?.[key] === null) {
        return defaultValue;
      }
      current = current[key];
    }
    return current;
  };

  const formatUptime = (seconds) => {
    if (!seconds) return 'Unknown';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) {
      return `${days}d ${hours % 24}h ${minutes}m`;
    }
    return `${hours}h ${minutes}m`;
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getStatusColor = (percentage) => {
    if (percentage > 90) return 'danger';
    if (percentage > 80) return 'warning';
    if (percentage > 60) return 'primary';
    return 'success';
  };

  if (isLoading && !systemData) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading system data...</p>
        </div>
      </div>
    );
  }

  if (!systemData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Server className="h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
          No System Data Available
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          Click refresh to load current system metrics
        </p>
        <div className="text-xs text-gray-500">
          Make sure your backend API is running and accessible
        </div>
      </div>
    );
  }

  // Extract data with safe defaults
  const cpuUsage = safeGet(systemData, 'system.cpu.usage', 0);
  const cpuCores = safeGet(systemData, 'system.cpu.cores', 0);
  const cpuModel = safeGet(systemData, 'system.cpu.model', 'Unknown CPU');
  
  const memoryPercentage = safeGet(systemData, 'system.memory.percentage', 0);
  const memoryUsed = safeGet(systemData, 'system.memory.used', 0);
  const memoryTotal = safeGet(systemData, 'system.memory.total', 0);
  
  const diskPercentage = safeGet(systemData, 'system.disk.percentage', 0);
  const diskUsed = safeGet(systemData, 'system.disk.used', '0B');
  const diskTotal = safeGet(systemData, 'system.disk.total', '0B');
  
  const networkStatus = safeGet(systemData, 'network.status', 'offline');
  const networkRx = safeGet(systemData, 'network.rx', 0);
  const networkTx = safeGet(systemData, 'network.tx', 0);
  
  const hostname = safeGet(systemData, 'system.info.hostname', 'Unknown');
  const platform = safeGet(systemData, 'system.info.platform', 'Unknown');
  const arch = safeGet(systemData, 'system.info.arch', 'Unknown');
  const uptime = safeGet(systemData, 'system.info.uptime', 0);
  const loadavg = safeGet(systemData, 'system.info.loadavg', []);
  
  const processCount = safeGet(systemData, 'processes.count', 0);
  const userCount = safeGet(systemData, 'users.count', 0);
  const portCount = safeGet(systemData, 'ports.count', 0);
  const interfaceCount = safeGet(systemData, 'network.interfaces', []).length;
  

  return (
    <div className="space-y-6">
      {/* System Health Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CPU Usage */}
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 hover:shadow-lg transition-shadow">
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-2">
              <Cpu className="h-8 w-8 text-blue-600" />
              <Chip 
                size="sm" 
                color={getStatusColor(cpuUsage)}
                variant="flat"
              >
                {cpuUsage ? cpuUsage.toFixed(1) : '0.0'}%
              </Chip>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">CPU Usage</h3>
            <Progress 
              value={cpuUsage} 
              color={getStatusColor(cpuUsage)}
              className="mt-2"
              size="sm"
            />
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
              {cpuCores} cores • {cpuModel.substring(0, 20)}{cpuModel.length > 20 ? '...' : ''}
            </p>
          </CardBody>
        </Card>

        {/* Memory Usage */}
        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 hover:shadow-lg transition-shadow">
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-2">
              <MemoryStick className="h-8 w-8 text-green-600" />
              <Chip 
                size="sm" 
                color={getStatusColor(memoryPercentage)}
                variant="flat"
              >
                {memoryPercentage ? memoryPercentage.toFixed(1) : '0.0'}%
              </Chip>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Memory</h3>
            <Progress 
              value={memoryPercentage} 
              color={getStatusColor(memoryPercentage)}
              className="mt-2"
              size="sm"
            />
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
              {formatBytes(memoryUsed)} / {formatBytes(memoryTotal)}
            </p>
          </CardBody>
        </Card>

        {/* Disk Usage */}
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 hover:shadow-lg transition-shadow">
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-2">
              <HardDrive className="h-8 w-8 text-purple-600" />
              <Chip 
                size="sm" 
                color={getStatusColor(diskPercentage)}
                variant="flat"
              >
                {diskPercentage ? diskPercentage.toFixed(1) : '0.0'}%
              </Chip>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Disk Usage</h3>
            <Progress 
              value={diskPercentage} 
              color={getStatusColor(diskPercentage)}
              className="mt-2"
              size="sm"
            />
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
              {diskUsed} / {diskTotal}
            </p>
          </CardBody>
        </Card>

        {/* Network Status */}
        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900 hover:shadow-lg transition-shadow">
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-2">
              <Network className="h-8 w-8 text-orange-600" />
              <Chip 
                size="sm" 
                color={networkStatus === 'online' ? "success" : "danger"}
                variant="flat"
              >
                {networkStatus.toUpperCase()}
              </Chip>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Network</h3>
            <div className="mt-2 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">RX:</span>
                <span className="font-mono">{formatBytes(networkRx)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">TX:</span>
                <span className="font-mono">{formatBytes(networkTx)}</span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* System Information and Statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Information */}
        <Card className="hover:shadow-md transition-shadow">
          <CardBody className="p-6">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Database className="h-5 w-5" />
              System Information
            </h3>
            
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700">
                  <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                    <Server className="h-4 w-4" />
                    Hostname
                  </span>
                  <span className="font-medium font-mono text-sm">{hostname}</span>
                </div>
                
                <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700">
                  <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                    <Activity className="h-4 w-4" />
                    Platform
                  </span>
                  <span className="font-medium">{platform} ({arch})</span>
                </div>
                
                <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700">
                  <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Uptime
                  </span>
                  <span className="font-medium">{formatUptime(uptime)}</span>
                </div>
                
                <div className="flex justify-between items-center py-2">
                  <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                    <Activity className="h-4 w-4" />
                    Load Average
                  </span>
                  <span className="font-medium font-mono text-sm">
                    {Array.isArray(loadavg) && loadavg.length > 0 
                      ? loadavg.map(load => load?.toFixed(2) || '0.00').join(', ')
                      : '0.00, 0.00, 0.00'
                    }
                  </span>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Quick Statistics */}
        <Card className="hover:shadow-md transition-shadow">
          <CardBody className="p-6">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Shield className="h-5 w-5" />
              System Statistics
            </h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors">
                <div className="text-2xl font-bold text-blue-600 mb-1">{processCount}</div>
                <div className="text-xs text-gray-600 dark:text-gray-400">Active Processes</div>
              </div>
              
              <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors">
                <div className="text-2xl font-bold text-green-600 mb-1">{userCount}</div>
                <div className="text-xs text-gray-600 dark:text-gray-400">Active Users</div>
              </div>
              
              <div className="text-center p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/30 transition-colors">
                <div className="text-2xl font-bold text-purple-600 mb-1">{portCount}</div>
                <div className="text-xs text-gray-600 dark:text-gray-400">Open Ports</div>
              </div>
              
              <div className="text-center p-4 bg-orange-50 dark:bg-orange-900/20 rounded-lg hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors">
                <div className="text-2xl font-bold text-orange-600 mb-1">{interfaceCount}</div>
                <div className="text-xs text-gray-600 dark:text-gray-400">Network Interfaces</div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* System Health Status */}
      <Card className="hover:shadow-md transition-shadow">
        <CardBody className="p-6">
          <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Health Status
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* CPU Health */}
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">CPU Health</span>
                <Chip size="sm" color={getStatusColor(cpuUsage)} variant="dot">
                  {cpuUsage > 90 ? 'Critical' : cpuUsage > 80 ? 'High' : cpuUsage > 60 ? 'Moderate' : 'Good'}
                </Chip>
              </div>
              <div className="text-xs text-gray-500">
                Current usage: {cpuUsage?.toFixed(1) || '0.0'}% across {cpuCores} cores
              </div>
            </div>
            
            {/* Memory Health */}
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Memory Health</span>
                <Chip size="sm" color={getStatusColor(memoryPercentage)} variant="dot">
                  {memoryPercentage > 90 ? 'Critical' : memoryPercentage > 80 ? 'High' : memoryPercentage > 60 ? 'Moderate' : 'Good'}
                </Chip>
              </div>
              <div className="text-xs text-gray-500">
                {formatBytes(memoryTotal - memoryUsed)} available of {formatBytes(memoryTotal)}
              </div>
            </div>
            
            {/* Storage Health */}
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">Storage Health</span>
                <Chip size="sm" color={getStatusColor(diskPercentage)} variant="dot">
                  {diskPercentage > 90 ? 'Critical' : diskPercentage > 80 ? 'High' : diskPercentage > 60 ? 'Moderate' : 'Good'}
                </Chip>
              </div>
              <div className="text-xs text-gray-500">
                Primary disk: {diskUsed} used of {diskTotal}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
