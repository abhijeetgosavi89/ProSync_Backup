// components/NetworkTab.jsx
"use client";
import React, { useState } from "react";
import { 
  Card, 
  CardBody, 
  Table, 
  TableHeader, 
  TableColumn, 
  TableBody, 
  TableRow, 
  TableCell, 
  Chip, 
  Input,
  Button
} from "@heroui/react";
import { 
  Network, 
  Wifi, 
  Globe, 
  Shield, 
  Search, 
  Activity, 
  Router,
  Signal,
  Database,
  Lock
} from "lucide-react";

export default function NetworkTab({ systemData, isLoading }) {
  const [portFilter, setPortFilter] = useState("");
  const [interfaceFilter, setInterfaceFilter] = useState("");

  // Filter open ports
  const filteredPorts = systemData?.ports?.open?.filter(port =>
    port.port.includes(portFilter) ||
    port.service.toLowerCase().includes(portFilter.toLowerCase()) ||
    port.protocol.toLowerCase().includes(portFilter.toLowerCase())
  ) || [];

  // Filter network interfaces
  const filteredInterfaces = systemData?.network?.interfaces?.filter(iface =>
    iface.name.toLowerCase().includes(interfaceFilter.toLowerCase()) ||
    iface.address.includes(interfaceFilter)
  ) || [];

  const getPortRiskLevel = (port) => {
    const highRiskPorts = ['21', '23', '80', '135', '139', '445', '1433', '3389'];
    const mediumRiskPorts = ['22', '25', '53', '110', '143', '993', '995'];
    
    if (highRiskPorts.includes(port)) return { color: 'danger', level: 'High' };
    if (mediumRiskPorts.includes(port)) return { color: 'warning', level: 'Medium' };
    return { color: 'success', level: 'Low' };
  };

  const getProtocolColor = (protocol) => {
    return protocol.toLowerCase() === 'tcp' ? 'primary' : 'secondary';
  };

  const getInterfaceStatus = (iface) => {
    if (!iface.address || iface.address === '0.0.0.0') return { color: 'danger', status: 'DOWN' };
    if (iface.internal) return { color: 'warning', status: 'INTERNAL' };
    return { color: 'success', status: 'UP' };
  };

  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (isLoading && !systemData) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading network data...</p>
        </div>
      </div>
    );
  }

  if (!systemData || !systemData.network) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Network className="h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
          No Network Data Available
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Network information will appear here once system data is loaded
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Network Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900">
          <CardBody className="p-4 text-center">
            <Wifi className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-blue-600">
              {systemData.network?.interfaces?.length || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Interfaces</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900">
          <CardBody className="p-4 text-center">
            <Shield className="h-8 w-8 text-green-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-green-600">
              {systemData.ports?.count || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Open Ports</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900">
          <CardBody className="p-4 text-center">
            <Activity className="h-8 w-8 text-purple-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-purple-600">
              {formatBytes(systemData.network?.rx || 0)}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Data Received</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900">
          <CardBody className="p-4 text-center">
            <Signal className="h-8 w-8 text-orange-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-orange-600">
              {formatBytes(systemData.network?.tx || 0)}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Data Sent</div>
          </CardBody>
        </Card>
      </div>

      {/* Network Interfaces and Open Ports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Network Interfaces */}
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <Router className="h-5 w-5" />
                Network Interfaces
              </h3>
              <Input
                size="sm"
                placeholder="Filter interfaces..."
                value={interfaceFilter}
                onChange={(e) => setInterfaceFilter(e.target.value)}
                startContent={<Search className="h-4 w-4 text-gray-400" />}
                className="max-w-xs"
              />
            </div>
            
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {filteredInterfaces.map((iface, index) => {
                const status = getInterfaceStatus(iface);
                return (
                  <div key={index} className="p-4 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-medium flex items-center gap-2">
                        <Wifi className="h-4 w-4" />
                        {iface.name}
                      </h4>
                      <Chip 
                        size="sm" 
                        color={status.color}
                        variant="flat"
                        startContent={<Activity className="h-3 w-3" />}
                      >
                        {status.status}
                      </Chip>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">IP Address:</span>
                        <span className="font-mono">{iface.address || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Netmask:</span>
                        <span className="font-mono">{iface.netmask || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">MAC Address:</span>
                        <span className="font-mono text-xs">{iface.mac || 'N/A'}</span>
                      </div>
                      {iface.cidr && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">CIDR:</span>
                          <span className="font-mono">{iface.cidr}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Type:</span>
                        <span>{iface.internal ? 'Loopback' : 'External'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            
            {filteredInterfaces.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <Router className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No network interfaces found</p>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Open Ports */}
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Open Ports
              </h3>
              <Input
                size="sm"
                placeholder="Filter ports..."
                value={portFilter}
                onChange={(e) => setPortFilter(e.target.value)}
                startContent={<Search className="h-4 w-4 text-gray-400" />}
                className="max-w-xs"
              />
            </div>
            
            <div className="max-h-96 overflow-y-auto">
              <Table aria-label="Open Ports" removeWrapper>
                <TableHeader>
                  <TableColumn>PORT</TableColumn>
                  <TableColumn>PROTOCOL</TableColumn>
                  <TableColumn>SERVICE</TableColumn>
                  <TableColumn>RISK</TableColumn>
                </TableHeader>
                <TableBody>
                  {filteredPorts.map((port, index) => {
                    const risk = getPortRiskLevel(port.port);
                    return (
                      <TableRow key={index}>
                        <TableCell className="font-mono font-bold">
                          {port.port}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            size="sm" 
                            color={getProtocolColor(port.protocol)}
                            variant="flat"
                          >
                            {port.protocol.toUpperCase()}
                          </Chip>
                        </TableCell>
                        <TableCell className="capitalize">
                          {port.service}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            size="sm" 
                            color={risk.color}
                            variant="dot"
                          >
                            {risk.level}
                          </Chip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            
            {filteredPorts.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <Lock className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No open ports found</p>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Network Statistics */}
      <Card>
        <CardBody className="p-4">
          <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Database className="h-5 w-5" />
            Network Statistics
          </h3>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <Activity className="h-8 w-8 text-blue-600 mx-auto mb-2" />
              <div className="text-xl font-bold text-blue-600">
                {systemData.network?.stats?.packetsReceived || 0}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400">Packets Received</div>
            </div>
            
            <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
              <Signal className="h-8 w-8 text-green-600 mx-auto mb-2" />
              <div className="text-xl font-bold text-green-600">
                {systemData.network?.stats?.packetsSent || 0}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400">Packets Sent</div>
            </div>
            
            <div className="text-center p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
              <Globe className="h-8 w-8 text-purple-600 mx-auto mb-2" />
              <div className="text-xl font-bold text-purple-600">
                {formatBytes(systemData.network?.stats?.bytesReceived || 0)}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400">Bytes Received</div>
            </div>
            
            <div className="text-center p-4 bg-orange-50 dark:bg-orange-900/20 rounded-lg">
              <Router className="h-8 w-8 text-orange-600 mx-auto mb-2" />
              <div className="text-xl font-bold text-orange-600">
                {formatBytes(systemData.network?.stats?.bytesSent || 0)}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400">Bytes Sent</div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Connection Status */}
      <Card>
        <CardBody className="p-4">
          <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Connection Status
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600 dark:text-gray-400">Overall Status</span>
                <Chip 
                  color={systemData.network?.status === 'online' ? 'success' : 'danger'}
                  variant="flat"
                >
                  {systemData.network?.status?.toUpperCase() || 'UNKNOWN'}
                </Chip>
              </div>
              <div className="text-xs text-gray-500">
                Network connectivity and interface status
              </div>
            </div>
            
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600 dark:text-gray-400">Active Interfaces</span>
                <span className="font-bold text-lg">
                  {systemData.network?.interfaces?.filter(i => !i.internal && i.address !== '0.0.0.0').length || 0}
                </span>
              </div>
              <div className="text-xs text-gray-500">
                External network interfaces currently active
              </div>
            </div>
            
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600 dark:text-gray-400">Listening Services</span>
                <span className="font-bold text-lg">
                  {systemData.ports?.open?.filter(p => p.state === 'LISTEN').length || 0}
                </span>
              </div>
              <div className="text-xs text-gray-500">
                Services actively listening for connections
              </div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
