// components/StorageTab.jsx
"use client";
import React, { useState } from "react";
import { 
  Card, 
  CardBody, 
  Progress, 
  Chip, 
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button
} from "@heroui/react";
import { 
  HardDrive, 
  Database, 
  FolderOpen, 
  Activity, 
  TrendingUp, 
  AlertTriangle,
  CheckCircle,
  Zap,
  BarChart3,
  Disc,
  Server,
  Archive
} from "lucide-react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

export default function StorageTab({ systemData, isLoading }) {
  const [selectedDisk, setSelectedDisk] = useState(null);

  // Chart options
  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { 
        position: 'bottom',
        labels: { color: 'currentColor', font: { size: 11 }, padding: 15 }
      },
      tooltip: {
        backgroundColor: 'rgba(31, 41, 55, 0.9)',
        titleColor: '#fff',
        bodyColor: '#fff',
      }
    }
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(31, 41, 55, 0.9)',
        titleColor: '#fff',
        bodyColor: '#fff',
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { color: 'currentColor' },
        grid: { color: 'rgba(156, 163, 175, 0.2)' }
      },
      x: {
        ticks: { color: 'currentColor' },
        grid: { color: 'rgba(156, 163, 175, 0.2)' }
      }
    }
  };

  // Utility functions
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const parseSize = (sizeStr) => {
    if (!sizeStr) return 0;
    const units = { 'B': 1, 'K': 1024, 'M': 1024**2, 'G': 1024**3, 'T': 1024**4 };
    const match = sizeStr.match(/^([\d.]+)([BKMGT]?)$/);
    if (!match) return 0;
    return parseFloat(match[1]) * (units[match[2]] || 1);
  };

  const getUsageColor = (percentage) => {
    if (percentage > 90) return 'danger';
    if (percentage > 80) return 'warning';
    if (percentage > 60) return 'primary';
    return 'success';
  };

  const getHealthStatus = (usage) => {
    if (usage > 95) return { status: 'Critical', color: 'danger', icon: AlertTriangle };
    if (usage > 85) return { status: 'Warning', color: 'warning', icon: AlertTriangle };
    if (usage > 70) return { status: 'Good', color: 'primary', icon: CheckCircle };
    return { status: 'Excellent', color: 'success', icon: CheckCircle };
  };

  // Chart data preparations
  const getDiskUsageChart = () => {
    if (!systemData?.system?.disk) return null;

    const disk = systemData.system.disk;
    const usedSize = parseSize(disk.used);
    const totalSize = parseSize(disk.total);
    const freeSize = totalSize - usedSize;

    return {
      labels: ['Used Space', 'Free Space'],
      datasets: [{
        data: [usedSize, freeSize],
        backgroundColor: [
          'rgba(239, 68, 68, 0.8)',
          'rgba(34, 197, 94, 0.8)'
        ],
        borderColor: [
          'rgba(239, 68, 68, 1)',
          'rgba(34, 197, 94, 1)'
        ],
        borderWidth: 2
      }]
    };
  };

  const getIOChart = () => {
    if (!systemData?.storage?.ioStats) return null;

    return {
      labels: systemData.storage.ioStats.map(io => io.device),
      datasets: [
        {
          label: 'Read Speed (MB/s)',
          data: systemData.storage.ioStats.map(io => parseFloat(io.readSpeed) || 0),
          backgroundColor: 'rgba(59, 130, 246, 0.8)',
          borderColor: 'rgba(59, 130, 246, 1)',
          borderWidth: 1
        },
        {
          label: 'Write Speed (MB/s)',
          data: systemData.storage.ioStats.map(io => parseFloat(io.writeSpeed) || 0),
          backgroundColor: 'rgba(16, 185, 129, 0.8)',
          borderColor: 'rgba(16, 185, 129, 1)',
          borderWidth: 1
        }
      ]
    };
  };

  if (isLoading && !systemData) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading storage data...</p>
        </div>
      </div>
    );
  }

  if (!systemData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <HardDrive className="h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
          No Storage Data Available
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Storage information will appear here once system data is loaded
        </p>
      </div>
    );
  }

  // Calculate storage overview
  const mainDisk = systemData.system?.disk;
  const allDisks = systemData.storage?.disks || [];
  const ioStats = systemData.storage?.ioStats || [];

  return (
    <div className="space-y-6">
      {/* Storage Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900">
          <CardBody className="p-4 text-center">
            <HardDrive className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-blue-600">
              {allDisks.length || 1}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Storage Devices</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900">
          <CardBody className="p-4 text-center">
            <Database className="h-8 w-8 text-green-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-green-600">
              {mainDisk?.total || 'N/A'}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Total Capacity</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900">
          <CardBody className="p-4 text-center">
            <FolderOpen className="h-8 w-8 text-purple-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-purple-600">
              {mainDisk?.used || 'N/A'}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Used Space</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900">
          <CardBody className="p-4 text-center">
            <Archive className="h-8 w-8 text-orange-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-orange-600">
              {mainDisk?.available || 'N/A'}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Available Space</div>
          </CardBody>
        </Card>
      </div>

      {/* Main Storage Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Primary Disk Usage */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Disc className="h-5 w-5" />
              Primary Disk Usage
            </h3>
            
            {mainDisk ? (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-1">
                    {mainDisk.percentage?.toFixed(1)}%
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Used</div>
                </div>
                
                <Progress 
                  value={mainDisk.percentage || 0}
                  color={getUsageColor(mainDisk.percentage || 0)}
                  size="lg"
                  className="mb-4"
                />
                
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div className="text-center p-2 bg-red-50 dark:bg-red-900/20 rounded">
                    <div className="font-semibold text-red-600">{mainDisk.used}</div>
                    <div className="text-xs text-gray-500">Used</div>
                  </div>
                  <div className="text-center p-2 bg-green-50 dark:bg-green-900/20 rounded">
                    <div className="font-semibold text-green-600">{mainDisk.available}</div>
                    <div className="text-xs text-gray-500">Free</div>
                  </div>
                  <div className="text-center p-2 bg-blue-50 dark:bg-blue-900/20 rounded">
                    <div className="font-semibold text-blue-600">{mainDisk.total}</div>
                    <div className="text-xs text-gray-500">Total</div>
                  </div>
                </div>

                {/* Health Status */}
                <div className="mt-4 p-3 rounded-lg border">
                  {(() => {
                    const health = getHealthStatus(mainDisk.percentage || 0);
                    const HealthIcon = health.icon;
                    return (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <HealthIcon className="h-5 w-5" />
                          <span className="font-medium">Storage Health</span>
                        </div>
                        <Chip color={health.color} variant="flat">
                          {health.status}
                        </Chip>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <HardDrive className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No disk usage data available</p>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Storage Distribution Chart */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Storage Distribution
            </h3>
            <div style={{ height: '300px' }}>
              {getDiskUsageChart() ? (
                <Doughnut data={getDiskUsageChart()} options={doughnutOptions} />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  No storage data available for chart
                </div>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* All Storage Devices */}
      {allDisks.length > 0 && (
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Server className="h-5 w-5" />
              All Storage Devices
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {allDisks.map((disk, index) => {
                const health = getHealthStatus(disk.use || 0);
                const HealthIcon = health.icon;
                
                return (
                  <Card key={index} className="border hover:shadow-md transition-shadow">
                    <CardBody className="p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <HardDrive className="h-5 w-5 text-gray-600" />
                          <span className="font-medium">{disk.mount || `Disk ${index + 1}`}</span>
                        </div>
                        <Chip size="sm" color={getUsageColor(disk.use || 0)} variant="flat">
                          {disk.use?.toFixed(1)}%
                        </Chip>
                      </div>
                      
                      <Progress 
                        value={disk.use || 0}
                        color={getUsageColor(disk.use || 0)}
                        className="mb-3"
                      />
                      
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Size:</span>
                          <span className="font-medium">{disk.size}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Used:</span>
                          <span className="font-medium">{disk.used}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Free:</span>
                          <span className="font-medium">{disk.available}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Type:</span>
                          <span className="font-mono text-xs">{disk.type}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t">
                          <span className="text-gray-600 dark:text-gray-400">Health:</span>
                          <Chip size="sm" color={health.color} variant="dot">
                            {health.status}
                          </Chip>
                        </div>
                      </div>
                    </CardBody>
                  </Card>
                );
              })}
            </div>
          </CardBody>
        </Card>
      )}

      {/* I/O Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* I/O Statistics Chart */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Activity className="h-5 w-5" />
              I/O Performance
            </h3>
            <div style={{ height: '300px' }}>
              {getIOChart() && ioStats.length > 0 ? (
                <Bar data={getIOChart()} options={barOptions} />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  <div className="text-center">
                    <Zap className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No I/O performance data available</p>
                  </div>
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* I/O Details Table */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              I/O Statistics Details
            </h3>
            
            {ioStats.length > 0 ? (
              <Table aria-label="I/O Statistics" removeWrapper>
                <TableHeader>
                  <TableColumn>DEVICE</TableColumn>
                  <TableColumn>READS</TableColumn>
                  <TableColumn>WRITES</TableColumn>
                  <TableColumn>READ/s</TableColumn>
                  <TableColumn>WRITE/s</TableColumn>
                </TableHeader>
                <TableBody>
                  {ioStats.map((io, index) => (
                    <TableRow key={index}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <HardDrive className="h-4 w-4" />
                          {io.device}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {io.readsCompleted?.toLocaleString() || '0'}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {io.writesCompleted?.toLocaleString() || '0'}
                      </TableCell>
                      <TableCell>
                        <Chip size="sm" color="primary" variant="flat">
                          {io.readSpeed || '0'} MB/s
                        </Chip>
                      </TableCell>
                      <TableCell>
                        <Chip size="sm" color="success" variant="flat">
                          {io.writeSpeed || '0'} MB/s
                        </Chip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Database className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No I/O statistics available</p>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Storage Recommendations */}
      <Card>
        <CardBody className="p-4">
          <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <CheckCircle className="h-5 w-5" />
            Storage Recommendations
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(() => {
              const recommendations = [];
              
              if (mainDisk?.percentage > 90) {
                recommendations.push({
                  type: 'critical',
                  icon: AlertTriangle,
                  color: 'danger',
                  title: 'Critical Storage Warning',
                  message: 'Storage is critically low. Immediate action required.',
                  action: 'Clean up files or add storage'
                });
              } else if (mainDisk?.percentage > 80) {
                recommendations.push({
                  type: 'warning',
                  icon: AlertTriangle,
                  color: 'warning',
                  title: 'Storage Warning',
                  message: 'Storage usage is high. Consider cleanup.',
                  action: 'Monitor usage and clean up'
                });
              } else {
                recommendations.push({
                  type: 'good',
                  icon: CheckCircle,
                  color: 'success',
                  title: 'Storage Health Good',
                  message: 'Storage levels are within normal range.',
                  action: 'Continue monitoring'
                });
              }

              // Add performance recommendations
              const avgReadSpeed = ioStats.reduce((acc, io) => acc + (parseFloat(io.readSpeed) || 0), 0) / (ioStats.length || 1);
              const avgWriteSpeed = ioStats.reduce((acc, io) => acc + (parseFloat(io.writeSpeed) || 0), 0) / (ioStats.length || 1);

              if (avgReadSpeed < 50 && avgWriteSpeed < 50 && ioStats.length > 0) {
                recommendations.push({
                  type: 'performance',
                  icon: Zap,
                  color: 'primary',
                  title: 'Performance Optimization',
                  message: 'I/O performance could be improved.',
                  action: 'Consider SSD upgrade or optimization'
                });
              }

              if (allDisks.length > 3) {
                recommendations.push({
                  type: 'management',
                  icon: Database,
                  color: 'secondary',
                  title: 'Storage Management',
                  message: 'Multiple storage devices detected.',
                  action: 'Consider RAID or storage consolidation'
                });
              }

              return recommendations.map((rec, index) => {
                const RecIcon = rec.icon;
                return (
                  <div key={index} className={`p-4 border rounded-lg ${
                    rec.type === 'critical' ? 'border-red-200 bg-red-50 dark:bg-red-900/10' :
                    rec.type === 'warning' ? 'border-yellow-200 bg-yellow-50 dark:bg-yellow-900/10' :
                    rec.type === 'good' ? 'border-green-200 bg-green-50 dark:bg-green-900/10' :
                    'border-blue-200 bg-blue-50 dark:bg-blue-900/10'
                  }`}>
                    <div className="flex items-start gap-3">
                      <RecIcon className={`h-5 w-5 mt-0.5 ${
                        rec.color === 'danger' ? 'text-red-600' :
                        rec.color === 'warning' ? 'text-yellow-600' :
                        rec.color === 'success' ? 'text-green-600' :
                        'text-blue-600'
                      }`} />
                      <div className="flex-1">
                        <h4 className="font-medium text-sm mb-1">{rec.title}</h4>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">{rec.message}</p>
                        <p className="text-xs font-medium">{rec.action}</p>
                      </div>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
