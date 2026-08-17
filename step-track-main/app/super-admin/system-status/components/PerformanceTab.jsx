// components/PerformanceTab.jsx
"use client";
import React from "react";
import { Card, CardBody } from "@heroui/react";
import { Cpu, MemoryStick, Activity, TrendingUp } from "lucide-react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line, Doughnut, Bar } from 'react-chartjs-2';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

export default function PerformanceTab({ systemData, isLoading }) {
  // Chart options
  const lineChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { 
        position: 'top',
        labels: { color: 'currentColor', font: { size: 12 } }
      },
      tooltip: {
        backgroundColor: 'rgba(31, 41, 55, 0.9)',
        titleColor: '#fff',
        bodyColor: '#fff',
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: { color: 'currentColor' },
        grid: { color: 'rgba(156, 163, 175, 0.2)' }
      },
      x: {
        ticks: { color: 'currentColor' },
        grid: { color: 'rgba(156, 163, 175, 0.2)' }
      }
    }
  };

  const doughnutChartOptions = {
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

  const barChartOptions = {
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
        ticks: { color: 'currentColor', maxRotation: 45 },
        grid: { color: 'rgba(156, 163, 175, 0.2)' }
      }
    }
  };

  // Chart data preparations
  const getCPUUsageChart = () => {
    if (!systemData?.performance?.cpuHistory) return null;

    const history = systemData.performance.cpuHistory;
    return {
      labels: history.map((_, index) => `${index * 5}s ago`).reverse(),
      datasets: [{
        label: 'CPU Usage %',
        data: history.map(h => h.usage).reverse(),
        borderColor: 'rgb(59, 130, 246)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: true,
        pointRadius: 3,
        pointHoverRadius: 5,
      }]
    };
  };

  const getMemoryUsageChart = () => {
    if (!systemData?.system?.memory) return null;

    const memory = systemData.system.memory;
    const usedGB = (memory.used / (1024 ** 3)).toFixed(2);
    const freeGB = (memory.free / (1024 ** 3)).toFixed(2);

    return {
      labels: ['Used Memory', 'Free Memory'],
      datasets: [{
        data: [parseFloat(usedGB), parseFloat(freeGB)],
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

  const getProcessChart = () => {
    if (!systemData?.processes?.list) return null;

    const topProcesses = systemData.processes.list
      .sort((a, b) => b.cpu - a.cpu)
      .slice(0, 8);

    return {
      labels: topProcesses.map(p => p.name.substring(0, 15) + (p.name.length > 15 ? '...' : '')),
      datasets: [{
        label: 'CPU Usage %',
        data: topProcesses.map(p => p.cpu),
        backgroundColor: [
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(139, 92, 246, 0.8)',
          'rgba(236, 72, 153, 0.8)',
          'rgba(34, 197, 94, 0.8)',
          'rgba(249, 115, 22, 0.8)'
        ],
        borderColor: [
          'rgba(59, 130, 246, 1)',
          'rgba(16, 185, 129, 1)',
          'rgba(245, 158, 11, 1)',
          'rgba(239, 68, 68, 1)',
          'rgba(139, 92, 246, 1)',
          'rgba(236, 72, 153, 1)',
          'rgba(34, 197, 94, 1)',
          'rgba(249, 115, 22, 1)'
        ],
        borderWidth: 1
      }]
    };
  };

  const getLoadAverageChart = () => {
    if (!systemData?.system?.info?.loadavg) return null;

    const loadavg = systemData.system.info.loadavg;
    return {
      labels: ['1 min', '5 min', '15 min'],
      datasets: [{
        label: 'Load Average',
        data: loadavg,
        borderColor: 'rgb(16, 185, 129)',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        tension: 0.4,
        fill: true,
      }]
    };
  };

  if (isLoading && !systemData) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading performance data...</p>
        </div>
      </div>
    );
  }

  if (!systemData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <TrendingUp className="h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
          No Performance Data Available
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Performance metrics will appear here once system data is loaded
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Performance Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900">
          <CardBody className="p-4 text-center">
            <Cpu className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-blue-600">
              {systemData.system?.cpu?.usage?.toFixed(1)}%
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">CPU Usage</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900">
          <CardBody className="p-4 text-center">
            <MemoryStick className="h-8 w-8 text-green-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-green-600">
              {systemData.system?.memory?.percentage?.toFixed(1)}%
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Memory Usage</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900">
          <CardBody className="p-4 text-center">
            <Activity className="h-8 w-8 text-purple-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-purple-600">
              {systemData.system?.info?.loadavg?.[0]?.toFixed(2)}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Load Average</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900">
          <CardBody className="p-4 text-center">
            <TrendingUp className="h-8 w-8 text-orange-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-orange-600">
              {systemData.processes?.count || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Active Processes</div>
          </CardBody>
        </Card>
      </div>

      {/* Performance Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CPU Usage History */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Cpu className="h-5 w-5" />
              CPU Usage History
            </h3>
            <div style={{ height: '300px' }}>
              {getCPUUsageChart() ? (
                <Line data={getCPUUsageChart()} options={lineChartOptions} />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  No CPU history data available
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Memory Distribution */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <MemoryStick className="h-5 w-5" />
              Memory Distribution
            </h3>
            <div style={{ height: '300px' }}>
              {getMemoryUsageChart() ? (
                <Doughnut data={getMemoryUsageChart()} options={doughnutChartOptions} />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  No memory data available
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Load Average Trend */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Load Average
            </h3>
            <div style={{ height: '300px' }}>
              {getLoadAverageChart() ? (
                <Line data={getLoadAverageChart()} options={lineChartOptions} />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  No load average data available
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* System Information */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
              System Information
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Platform:</span>
                <span className="font-medium">{systemData.system?.info?.platform} ({systemData.system?.info?.arch})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">CPU Cores:</span>
                <span className="font-medium">{systemData.system?.cpu?.cores}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Total Memory:</span>
                <span className="font-medium">{(systemData.system?.memory?.total / (1024**3))?.toFixed(2)} GB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Free Memory:</span>
                <span className="font-medium">{(systemData.system?.memory?.free / (1024**3))?.toFixed(2)} GB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Uptime:</span>
                <span className="font-medium">
                  {Math.floor(systemData.system?.info?.uptime / 3600)}h {Math.floor((systemData.system?.info?.uptime % 3600) / 60)}m
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Hostname:</span>
                <span className="font-medium">{systemData.system?.info?.hostname}</span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Top CPU Consuming Processes */}
      <Card>
        <CardBody className="p-4">
          <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Top CPU Consuming Processes
          </h3>
          <div style={{ height: '400px' }}>
            {getProcessChart() ? (
              <Bar data={getProcessChart()} options={barChartOptions} />
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                No process data available
              </div>
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
