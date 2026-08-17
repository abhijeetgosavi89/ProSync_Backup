// components/UsersTab.jsx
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
  Button,
  Avatar
} from "@heroui/react";
import { 
  Users, 
  User, 
  Globe, 
  Activity, 
  Clock, 
  Terminal, 
  Search, 
  Shield,
  Monitor,
  Wifi
} from "lucide-react";

export default function UsersTab({ systemData, isLoading }) {
  const [userFilter, setUserFilter] = useState("");

  // Filter active users
  const filteredUsers = systemData?.users?.active?.filter(user =>
    user.name.toLowerCase().includes(userFilter.toLowerCase()) ||
    user.tty.toLowerCase().includes(userFilter.toLowerCase()) ||
    user.from.toLowerCase().includes(userFilter.toLowerCase()) ||
    user.what.toLowerCase().includes(userFilter.toLowerCase())
  ) || [];

  const getUserStatusColor = (user) => {
    const idleTime = user.idle;
    if (!idleTime || idleTime === '0:00' || idleTime === '.') return 'success';
    
    // Parse idle time (assumes format like "1:30" or "2days")
    if (idleTime.includes('day')) return 'danger';
    if (idleTime.includes(':')) {
      const [hours, minutes] = idleTime.split(':').map(Number);
      if (hours > 2) return 'danger';
      if (hours > 0 || minutes > 30) return 'warning';
    }
    return 'success';
  };

  const getConnectionTypeIcon = (tty) => {
    if (tty.includes('pts')) return <Terminal className="h-4 w-4" />;
    if (tty.includes('console')) return <Monitor className="h-4 w-4" />;
    if (tty.includes('tty')) return <Monitor className="h-4 w-4" />;
    return <Terminal className="h-4 w-4" />;
  };

  const getConnectionType = (tty, from) => {
    if (from === 'local' || from === ':0' || !from) return 'Local';
    if (tty.includes('pts')) return 'SSH/Remote';
    if (tty.includes('console')) return 'Console';
    return 'Terminal';
  };

  const formatLoginTime = (loginTime) => {
    // Try to parse and format the login time
    try {
      if (loginTime.includes(':')) {
        return loginTime; // Already formatted
      }
      return new Date(loginTime).toLocaleString();
    } catch {
      return loginTime;
    }
  };

  const getIdleStatus = (idle) => {
    if (!idle || idle === '0:00' || idle === '.') return 'Active';
    if (idle.includes('day')) return 'Long Idle';
    return `Idle ${idle}`;
  };

  if (isLoading && !systemData) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading user data...</p>
        </div>
      </div>
    );
  }

  if (!systemData || !systemData.users) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Users className="h-16 w-16 text-gray-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
          No User Data Available
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Active user information will appear here once system data is loaded
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* User Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900">
          <CardBody className="p-4 text-center">
            <Users className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-blue-600">
              {systemData.users?.count || 0}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Active Users</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900">
          <CardBody className="p-4 text-center">
            <Activity className="h-8 w-8 text-green-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-green-600">
              {filteredUsers.filter(user => getUserStatusColor(user) === 'success').length}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Currently Active</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900">
          <CardBody className="p-4 text-center">
            <Globe className="h-8 w-8 text-purple-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-purple-600">
              {filteredUsers.filter(user => user.from !== 'local' && user.from !== ':0' && user.from).length}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">Remote Sessions</div>
          </CardBody>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900">
          <CardBody className="p-4 text-center">
            <Terminal className="h-8 w-8 text-orange-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-orange-600">
              {filteredUsers.filter(user => user.tty.includes('pts')).length}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">SSH Sessions</div>
          </CardBody>
        </Card>
      </div>

      {/* Active Users Table */}
      <Card>
        <CardBody className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Active System Users
            </h3>
            <Input
              size="sm"
              placeholder="Search users..."
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              startContent={<Search className="h-4 w-4 text-gray-400" />}
              className="max-w-xs"
            />
          </div>
          
          {filteredUsers.length > 0 ? (
            <Table aria-label="Active Users">
              <TableHeader>
                <TableColumn>USER</TableColumn>
                <TableColumn>CONNECTION</TableColumn>
                <TableColumn>LOGIN TIME</TableColumn>
                <TableColumn>LOCATION</TableColumn>
                <TableColumn>IDLE TIME</TableColumn>
                <TableColumn>ACTIVITY</TableColumn>
                <TableColumn>STATUS</TableColumn>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user, index) => (
                  <TableRow key={index}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        <Avatar 
                          size="sm" 
                          name={user.name.substring(0, 2).toUpperCase()}
                          className="bg-blue-500 text-white"
                        />
                        <div>
                          <div className="font-medium">{user.name}</div>
                          <div className="text-xs text-gray-500">UID: {user.uid || 'N/A'}</div>
                        </div>
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getConnectionTypeIcon(user.tty)}
                        <div>
                          <div className="font-mono text-sm">{user.tty}</div>
                          <div className="text-xs text-gray-500">
                            {getConnectionType(user.tty, user.from)}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-gray-400" />
                        <span className="text-sm font-mono">
                          {formatLoginTime(user.loginTime)}
                        </span>
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      {user.from && user.from !== 'local' && user.from !== ':0' ? (
                        <div className="flex items-center gap-2">
                          <Globe className="h-4 w-4 text-blue-500" />
                          <span className="text-sm font-mono">{user.from}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Monitor className="h-4 w-4 text-green-500" />
                          <span className="text-sm">Local</span>
                        </div>
                      )}
                    </TableCell>
                    
                    <TableCell>
                      <Chip 
                        size="sm" 
                        color={getUserStatusColor(user)}
                        variant="flat"
                      >
                        {getIdleStatus(user.idle)}
                      </Chip>
                    </TableCell>
                    
                    <TableCell>
                      <div className="max-w-xs truncate text-sm" title={user.what}>
                        {user.what || 'shell'}
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      <Chip 
                        size="sm" 
                        color={getUserStatusColor(user)}
                        variant="dot"
                        startContent={<Activity className="h-3 w-3" />}
                      >
                        {getUserStatusColor(user) === 'success' ? 'Active' : 
                         getUserStatusColor(user) === 'warning' ? 'Idle' : 'Inactive'}
                      </Chip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <User className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No active users found</p>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Session Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Session Types */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Terminal className="h-5 w-5" />
              Session Types
            </h3>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <div className="flex items-center gap-3">
                  <Terminal className="h-5 w-5 text-blue-600" />
                  <div>
                    <div className="font-medium">SSH Sessions</div>
                    <div className="text-xs text-gray-500">Remote terminal access</div>
                  </div>
                </div>
                <div className="text-xl font-bold text-blue-600">
                  {filteredUsers.filter(user => user.tty.includes('pts')).length}
                </div>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                <div className="flex items-center gap-3">
                  <Monitor className="h-5 w-5 text-green-600" />
                  <div>
                    <div className="font-medium">Console Sessions</div>
                    <div className="text-xs text-gray-500">Direct system access</div>
                  </div>
                </div>
                <div className="text-xl font-bold text-green-600">
                  {filteredUsers.filter(user => user.tty.includes('console') || user.tty.includes('tty')).length}
                </div>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                <div className="flex items-center gap-3">
                  <Globe className="h-5 w-5 text-purple-600" />
                  <div>
                    <div className="font-medium">Remote Sessions</div>
                    <div className="text-xs text-gray-500">Non-local connections</div>
                  </div>
                </div>
                <div className="text-xl font-bold text-purple-600">
                  {filteredUsers.filter(user => user.from !== 'local' && user.from !== ':0' && user.from).length}
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* User Activity */}
        <Card>
          <CardBody className="p-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Activity className="h-5 w-5" />
              User Activity Status
            </h3>
            
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                  <div className="text-xl font-bold text-green-600">
                    {filteredUsers.filter(user => getUserStatusColor(user) === 'success').length}
                  </div>
                  <div className="text-xs text-green-600">Active</div>
                </div>
                
                <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
                  <div className="text-xl font-bold text-yellow-600">
                    {filteredUsers.filter(user => getUserStatusColor(user) === 'warning').length}
                  </div>
                  <div className="text-xs text-yellow-600">Idle</div>
                </div>
                
                <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
                  <div className="text-xl font-bold text-red-600">
                    {filteredUsers.filter(user => getUserStatusColor(user) === 'danger').length}
                  </div>
                  <div className="text-xs text-red-600">Inactive</div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Recent Login Activity</h4>
                {filteredUsers.slice(0, 3).map((user, index) => (
                  <div key={index} className="flex items-center justify-between text-sm p-2 bg-gray-50 dark:bg-gray-800 rounded">
                    <div className="flex items-center gap-2">
                      <Avatar size="sm" name={user.name.substring(0, 1)} className="w-6 h-6 text-xs" />
                      <span>{user.name}</span>
                    </div>
                    <div className="text-xs text-gray-500">
                      {formatLoginTime(user.loginTime)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
